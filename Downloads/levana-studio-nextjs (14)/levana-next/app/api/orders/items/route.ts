import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getRequestUser, MAX_QTY_PER_ITEM } from "@/lib/server/orderSecurity";
import { rateLimited, clientIp } from "@/lib/server/rateLimit";
import { reserveStock, returnLines } from "@/lib/server/stock";

// POST /api/orders/items   (Authorization: Bearer <customer access token>)
// { orderId, items: [{ menuId, quantity, name?, variant? }], channelDetail?, note? }
//
// Saves the lines of a freshly created order (plus its payment + shipping rows) on the
// server. Customers then don't need insert rights on order_items / payments / shippings,
// so database policies can't block checkout. Prices always come from the `menus` table.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LINES = 30;

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .trim()
    .slice(0, max);

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // without the service-role key the browser saves the lines itself (old behaviour)
  if (!url || !serviceKey) return NextResponse.json({ error: "service-key-missing" }, { status: 503 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  if (rateLimited(`order-items:${clientIp(req)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi sebentar." }, { status: 429 });
  }

  const user = await getRequestUser(db, req);
  if (!user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = String(body.orderId || "").trim();
  if (!UUID.test(orderId)) return NextResponse.json({ error: "Pesanan tidak valid." }, { status: 400 });

  const rawItems: unknown[] = Array.isArray(body.items) ? body.items.slice(0, MAX_LINES) : [];
  const lines = rawItems
    .map((r) => {
      const it = (r || {}) as Record<string, unknown>;
      return {
        menuId: String(it.menuId || "").trim(),
        quantity: Number(it.quantity),
        name: clean(it.name, 120),
        variant: clean(it.variant, 60),
      };
    })
    .filter((l) => UUID.test(l.menuId));
  if (!lines.length) return NextResponse.json({ error: "Keranjang kosong atau produk tidak dikenali." }, { status: 400 });
  if (lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QTY_PER_ITEM)) {
    return NextResponse.json({ error: "Jumlah produk tidak valid." }, { status: 400 });
  }

  // the order must belong to this customer and still be unpaid
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order || order.user_id !== user.id) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  if (String(order.status || "").toLowerCase() !== "pending") {
    return NextResponse.json({ error: "Pesanan ini sudah diproses." }, { status: 409 });
  }
  const { count } = await db.from("order_items").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  if ((count || 0) > 0) return NextResponse.json({ ok: true, already: true });

  // current catalogue prices
  const ids = [...new Set(lines.map((l) => l.menuId))];
  const { data: menus } = await db.from("menus").select("id, name, price").in("id", ids);
  const menuById = new Map((menus || []).map((m) => [String(m.id), m as { id: string; name?: string; price?: number }]));
  if (ids.some((id) => !(Number(menuById.get(id)?.price) > 0))) {
    return NextResponse.json({ error: "Ada produk yang sudah tidak tersedia. Hapus dari keranjang lalu coba lagi." }, { status: 422 });
  }

  // take the stock now, so nobody can buy more than what is left
  const reserved = await reserveStock(db, lines.map((l) => ({ menuId: l.menuId, quantity: l.quantity })));
  if (!reserved.ok) {
    // the order row exists but has no lines — close it so it doesn't wait for payment
    await db
      .from("orders")
      .update({ status: "Dibatalkan", payment_status: "Dibatalkan", status_subtext: "Stok tidak mencukupi saat checkout" })
      .eq("id", orderId);
    return NextResponse.json({ error: reserved.error, stock: true }, { status: 409 });
  }

  const rows = lines.map((l) => {
    const price = Number(menuById.get(l.menuId)!.price);
    return { order_id: orderId, id: l.menuId, price, quantity: l.quantity, name: l.name || String(menuById.get(l.menuId)!.name || "Mini Pashmina"), variant: l.variant };
  });
  // schemas differ between projects (menu_id vs product_id, optional columns)
  const shapes: Array<(r: (typeof rows)[number]) => Record<string, unknown>> = [
    (r) => ({ order_id: r.order_id, price: r.price, quantity: r.quantity, menu_id: r.id, product_name: r.name, variant_name: r.variant, subtotal: r.price * r.quantity }),
    (r) => ({ order_id: r.order_id, price: r.price, quantity: r.quantity, product_id: r.id, product_name: r.name, variant_name: r.variant, subtotal: r.price * r.quantity }),
    (r) => ({ order_id: r.order_id, price: r.price, quantity: r.quantity, menu_id: r.id }),
    (r) => ({ order_id: r.order_id, price: r.price, quantity: r.quantity, product_id: r.id }),
  ];
  let lastError = "unknown";
  let saved = false;
  for (const shape of shapes) {
    const { error } = await db.from("order_items").insert(rows.map(shape));
    if (!error) {
      saved = true;
      break;
    }
    lastError = error.message;
    if (!/column|schema cache/i.test(error.message)) break;
  }
  if (!saved) {
    await returnLines(db, lines.map((l) => ({ menuId: l.menuId, quantity: l.quantity })));
    console.error("[Levana] /api/orders/items insert failed:", lastError);
    return NextResponse.json({ error: `Isi pesanan gagal disimpan (${lastError}).` }, { status: 500 });
  }

  // payment + shipping rows (best effort, same as before; skipped if they already exist)
  const now = Date.now().toString().slice(-4);
  const code = String(order.order_code || "").replace(/^#/, "");
  const { count: payCount } = await db.from("payments").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  if (!payCount) {
    const { error } = await db.from("payments").insert({
      trx_code: `TRX-${code.split("-").pop() || "LS"}-${now}`,
      order_id: orderId,
      order_code: order.order_code,
      customer_name: order.customer_name,
      customer_meta: `${order.customer_email || ""} • ${order.customer_phone || ""}`,
      payment_method: order.payment_method,
      channel_detail: clean(body.channelDetail, 160),
      amount: Number(order.total_amount || 0),
      admin_fee: 0,
      net_amount: Number(order.total_amount || 0),
      payment_status: "Menunggu Pembayaran",
      note: clean(body.note, 200),
    });
    if (error) console.error("[Levana] payments insert:", error.message);
  }
  const { count: shipCount } = await db.from("shippings").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  if (!shipCount) {
    const { error } = await db.from("shippings").insert({
      order_id: orderId,
      courier: order.courier_name || order.courier,
      service: order.service_type,
      shipping_status: "Menunggu Pembayaran",
    });
    if (error) console.error("[Levana] shippings insert:", error.message);
  }

  return NextResponse.json({ ok: true });
}
