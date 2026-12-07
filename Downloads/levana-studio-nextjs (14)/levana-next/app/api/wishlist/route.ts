import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getRequestUser } from "@/lib/server/orderSecurity";
import { rateLimited, clientIp } from "@/lib/server/rateLimit";

// POST /api/wishlist   (Authorization: Bearer <customer access token>)
// { productId, action: "add" | "remove" }
//
// Saves the heart button on the server: no dependency on a unique constraint (the old
// upsert needed one) or on table policies, and works whether the table uses
// `product_id` or `menu_id`.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "service-key-missing" }, { status: 503 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  if (rateLimited(`wishlist:${clientIp(req)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi sebentar." }, { status: 429 });
  }
  const user = await getRequestUser(db, req);
  if (!user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const productId = String(body.productId || "").trim();
  const action = body.action === "remove" ? "remove" : "add";
  if (!UUID.test(productId)) return NextResponse.json({ error: "Produk tidak valid." }, { status: 400 });

  // which column does this project use?
  for (const col of ["product_id", "menu_id"] as const) {
    const { data: existing, error: readErr } = await db.from("wishlists").select("id").eq("user_id", user.id).eq(col, productId);
    if (readErr) {
      if (/column/i.test(readErr.message)) continue;
      console.error("[Levana] wishlist read:", readErr.message);
      return NextResponse.json({ error: "Wishlist gagal dibaca." }, { status: 500 });
    }
    if (action === "remove") {
      if (existing?.length) await db.from("wishlists").delete().eq("user_id", user.id).eq(col, productId);
      return NextResponse.json({ ok: true, saved: false });
    }
    if (existing?.length) return NextResponse.json({ ok: true, saved: true });

    const { data: product } = await db.from("menus").select("id").eq("id", productId).maybeSingle();
    if (!product) return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    const { error } = await db.from("wishlists").insert({ user_id: user.id, [col]: productId });
    if (error) {
      console.error("[Levana] wishlist insert:", error.message);
      return NextResponse.json({ error: `Wishlist gagal disimpan: ${error.message}` }, { status: 500 });
    }
    return NextResponse.json({ ok: true, saved: true });
  }
  return NextResponse.json({ error: "Tabel wishlist tidak punya kolom product_id / menu_id." }, { status: 500 });
}
