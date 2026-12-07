import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getRequestUser } from "@/lib/server/orderSecurity";
import { rateLimited, clientIp } from "@/lib/server/rateLimit";

// POST /api/orders/customer   (Authorization: Bearer <customer access token>)
// { fullName, phone, address, city }
//
// Finds or creates the `customers` row of the logged-in customer during checkout.
// Done on the server so database policies on `customers` can't block checkout, and so a
// customer can never touch someone else's row: the row id is always the auth user id.

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .trim()
    .slice(0, max);

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "service-key-missing" }, { status: 503 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  if (rateLimited(`order-customer:${clientIp(req)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi sebentar." }, { status: 429 });
  }
  const user = await getRequestUser(db, req);
  if (!user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const fullName = clean(body.fullName, 100) || (user.email || "Customer").split("@")[0];
  const phone = clean(body.phone, 20).replace(/[^\d+]/g, "") || "-";
  const address = clean(body.address, 600);
  const city = clean(body.city, 200);
  const email = user.email || null; // from the login, never from the request

  const { data: existing } = await db.from("customers").select("id").eq("id", user.id).maybeSingle();
  if (existing?.id) {
    const { error } = await db.from("customers").update({ full_name: fullName, phone, address, city }).eq("id", user.id);
    if (error) console.error("[Levana] customers update:", error.message);
    return NextResponse.json({ customerId: user.id });
  }

  // older code created rows with a random id — reuse that row (matched on the
  // login e-mail, which comes from Supabase Auth) instead of making a duplicate
  if (email) {
    const { data: byEmail } = await db.from("customers").select("id").eq("email", email).limit(1).maybeSingle();
    if (byEmail?.id) {
      const { error } = await db.from("customers").update({ full_name: fullName, phone, address, city }).eq("id", byEmail.id);
      if (error) console.error("[Levana] customers update:", error.message);
      return NextResponse.json({ customerId: String(byEmail.id) });
    }
  }

  const customerCode = `CUST-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
  let lastError = "Tidak dapat membuat data customer.";
  // projects use different spellings in the status check constraint
  for (const status of ["Aktif", "Active", "aktif", "active"]) {
    const { error } = await db.from("customers").insert({
      id: user.id,
      customer_code: customerCode,
      full_name: fullName,
      email,
      phone,
      city,
      address,
      total_spent: 0,
      success_orders_count: 0,
      status,
      is_verified: true,
    });
    if (!error) return NextResponse.json({ customerId: user.id });
    lastError = error.message;
    if (!/status_check/i.test(error.message)) break;
  }
  console.error("[Levana] customers insert:", lastError);
  return NextResponse.json({ error: `Gagal menyiapkan data customer: ${lastError}` }, { status: 500 });
}
