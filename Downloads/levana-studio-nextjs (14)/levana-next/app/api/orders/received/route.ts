import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/komercePayment";
import { getRequestUser } from "@/lib/server/orderSecurity";

// POST /api/orders/received  { orderId }   (Authorization: Bearer <customer access token>)
// A customer confirms that THEIR shipped order has arrived. Done on the server so customers
// never need write access to the orders table (see supabase/security.sql).

const SHIPPED = /^(shipped|dikirim|in_transit)$/i;

export async function POST(req: Request) {
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ error: "Supabase belum dikonfigurasi" }, { status: 500 });
  const user = await getRequestUser(db, req);
  if (!user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = String(body.orderId || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return NextResponse.json({ error: "Pesanan tidak valid." }, { status: 400 });

  const { data: order } = await db.from("orders").select("id, user_id, status").eq("id", orderId).maybeSingle();
  if (!order || order.user_id !== user.id) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  if (!SHIPPED.test(String(order.status || ""))) {
    return NextResponse.json({ error: "Pesanan baru bisa dikonfirmasi setelah dikirim kurir." }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { error } = await db
    .from("orders")
    .update({ status: "delivered", status_subtext: "Pesanan telah diterima oleh pembeli" })
    .eq("id", order.id);
  if (error) return NextResponse.json({ error: "Gagal menyimpan konfirmasi." }, { status: 500 });
  await db.from("shippings").update({ shipping_status: "Diterima", delivered_date: now, updated_at: now }).eq("order_id", order.id);
  return NextResponse.json({ ok: true });
}
