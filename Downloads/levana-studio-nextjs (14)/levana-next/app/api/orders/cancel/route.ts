import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/komercePayment";
import { cancelOrderAndRestock } from "@/lib/server/stock";

// POST /api/orders/cancel   { orderId, reason }   (Authorization: Bearer <customer access token>)
// A customer may cancel only their own order, and only while it is still unpaid.

const PAID = /lunas|paid|dibayar|settle|success/i;
const CANCELLED = /batal|cancel/i;
const UNPAID_STATUS = /^(pending|unpaid|waiting_payment|menunggu.*)$/i;

export async function POST(req: Request) {
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ error: "Supabase belum dikonfigurasi" }, { status: 500 });

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!auth?.user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = String(body.orderId || "").trim();
  const reason = String(body.reason || "").trim().slice(0, 500);
  if (!orderId || !reason) return NextResponse.json({ error: "Pilih alasan pembatalan." }, { status: 400 });

  const { data: order } = await db
    .from("orders")
    .select("id, order_code, user_id, status, payment_status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.user_id !== auth.user.id) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  if (CANCELLED.test(String(order.status))) return NextResponse.json({ error: "Pesanan ini sudah dibatalkan." }, { status: 409 });
  if (PAID.test(String(order.payment_status || "")) || !UNPAID_STATUS.test(String(order.status || ""))) {
    return NextResponse.json(
      { error: "Pesanan yang sudah dibayar tidak bisa dibatalkan dari akun. Hubungi admin Levana untuk bantuan." },
      { status: 409 },
    );
  }

  const cancelCode = `CNL-${Date.now().toString().slice(-6)}`;
  const full = {
    status: "Dibatalkan",
    payment_status: "Dibatalkan",
    status_subtext: "Dibatalkan oleh customer sebelum pembayaran",
    cancel_reason: reason,
    cancel_code: cancelCode,
    refund_status: "Tidak perlu refund",
  };
  // older schemas lack the cancellation columns → fall back to the basic ones
  const res = await cancelOrderAndRestock(db, order.id, full, {
    status: full.status,
    payment_status: full.payment_status,
    status_subtext: `${full.status_subtext}: ${reason}`,
  });
  if (!res.ok) return NextResponse.json({ error: `Gagal membatalkan: ${res.error}` }, { status: 500 });

  await db.from("payments").update({ payment_status: "Dibatalkan" }).eq("order_id", order.id);
  await db.from("shippings").update({ shipping_status: "Dibatalkan" }).eq("order_id", order.id);
  return NextResponse.json({ ok: true, cancelCode });
}
