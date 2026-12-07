import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getRequestUser } from "@/lib/server/orderSecurity";
import { cancelOrderAndRestock } from "@/lib/server/stock";
import { rateLimited, clientIp } from "@/lib/server/rateLimit";

// POST /api/orders/expire   (Authorization: Bearer <access token>)
// Closes unpaid orders whose payment window has passed and gives their stock back.
// Admins sweep every order; a customer only their own. The time check is done here on
// the server, so calling it early changes nothing.

const PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 jam

const UNPAID_STATUS = /^(pending|unpaid|waiting_payment|menunggu.*)$/i;
const PAID = /lunas|paid|dibayar|settle|success/i;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "service-key-missing" }, { status: 503 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  if (rateLimited(`order-expire:${clientIp(req)}`, 10, 60_000)) return NextResponse.json({ expired: 0 });
  const user = await getRequestUser(db, req);
  if (!user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const { data: admin } = await db.from("admins").select("status").eq("auth_user_id", user.id).maybeSingle();
  const isAdmin = !!admin && (!admin.status || /aktif|active/i.test(String(admin.status)));

  const cutoff = new Date(Date.now() - PAYMENT_WINDOW_MS).toISOString();
  let query = db.from("orders").select("id, status, payment_status, created_at").lt("created_at", cutoff).limit(200);
  if (!isAdmin) query = query.eq("user_id", user.id);
  const { data: rows, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let expired = 0;
  for (const o of rows || []) {
    if (!UNPAID_STATUS.test(String(o.status || "")) || PAID.test(String(o.payment_status || ""))) continue;
    // double-check the age here too (never rely on the query filter alone)
    const created = new Date(String(o.created_at || "")).getTime();
    if (!Number.isFinite(created) || Date.now() - created < PAYMENT_WINDOW_MS) continue;
    const res = await cancelOrderAndRestock(db, o.id, {
      status: "Dibatalkan",
      payment_status: "Gagal / Expired",
      status_subtext: "Pembayaran tidak diselesaikan dalam 24 jam",
    });
    if (res.ok && res.changed) {
      expired++;
      await db.from("payments").update({ payment_status: "Gagal / Expired" }).eq("order_id", o.id);
      await db.from("shippings").update({ shipping_status: "Dibatalkan" }).eq("order_id", o.id);
    }
  }
  return NextResponse.json({ expired });
}
