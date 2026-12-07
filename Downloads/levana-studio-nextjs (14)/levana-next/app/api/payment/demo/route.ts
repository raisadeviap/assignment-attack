import { NextResponse } from "next/server";
import { demoModeEnabled, getAdminSupabase, markOrderPaid, toOrderCode } from "@/lib/komercePayment";

// POST /api/payment/demo  { orderId: "LS-2026-1234" }  (Authorization: Bearer <customer token>)
// Marks an order as paid WITHOUT a real payment — for demos / capstone presentations only.
// Works only when PAYMENT_DEMO_MODE=true and the gateway is not configured or is the SANDBOX.

export async function POST(req: Request) {
  if (!demoModeEnabled()) return NextResponse.json({ error: "Mode demo pembayaran tidak aktif." }, { status: 403 });
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ error: "Supabase belum dikonfigurasi" }, { status: 500 });

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!auth?.user) return NextResponse.json({ error: "Silakan login ulang." }, { status: 401 });

  const { orderId } = await req.json().catch(() => ({ orderId: "" }));
  const code = toOrderCode(String(orderId || ""));
  const { data: order } = await db.from("orders").select("user_id, status").eq("order_code", code).maybeSingle();
  if (!order || order.user_id !== auth.user.id) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  if (String(order.status).toLowerCase() !== "pending") return NextResponse.json({ error: "Pesanan tidak menunggu pembayaran." }, { status: 409 });

  await markOrderPaid(db, String(orderId));
  return NextResponse.json({ status: "PAID" });
}
