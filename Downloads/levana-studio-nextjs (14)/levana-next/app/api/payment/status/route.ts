import { NextRequest, NextResponse } from "next/server";
import {
  extractQrislyStatus,
  extractStatus,
  getAdminSupabase,
  getKomerceConfig,
  markOrderPaid,
  markPaymentExpired,
  toOrderCode,
} from "@/lib/komercePayment";
import { verifyPayment } from "@/lib/server/orderSecurity";

// GET /api/payment/status?payment_id=...&order_id=LS-2026-1234&provider=payment|qrisly
// Batas Payment API: 1 permintaan per 3 detik per payment_id.
export async function GET(req: NextRequest) {
  const paymentId = (req.nextUrl.searchParams.get("payment_id") || "").trim().slice(0, 120);
  const orderId = (req.nextUrl.searchParams.get("order_id") || "").trim().slice(0, 40);
  const token = (req.nextUrl.searchParams.get("token") || "").trim().slice(0, 200);
  const provider =
    req.nextUrl.searchParams.get("provider") === "qrisly" ? "qrisly" : "payment";
  if (!paymentId || !orderId) {
    return NextResponse.json({ error: "payment_id dan order_id wajib diisi" }, { status: 400 });
  }
  // The payment id must be the one the server issued for THIS order (signed at creation),
  // otherwise someone could "pay" their order with another order's paid payment id.
  if (!verifyPayment(token, provider, paymentId, toOrderCode(orderId))) {
    return NextResponse.json({ error: "Token pembayaran tidak valid", status: "PENDING" }, { status: 403 });
  }

  const cfg = getKomerceConfig();
  const key = provider === "qrisly" ? cfg.qrislyKey : cfg.apiKey;
  if (!key) {
    return NextResponse.json(
      { error: "API key payment gateway belum diisi" },
      { status: 500 }
    );
  }

  const path =
    provider === "qrisly"
      ? `/api/v1/qrisly/payment-status/${encodeURIComponent(paymentId)}`
      : `/api/v1/user/payment/status/${encodeURIComponent(paymentId)}`;

  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      headers: { "x-api-key": key, Accept: "application/json" },
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: "Gagal mengecek status pembayaran", status: "PENDING" },
        { status: res.status === 429 ? 429 : 502 }
      );
    }

    const status =
      provider === "qrisly" ? extractQrislyStatus(json) : extractStatus(json);
    const supabase = getAdminSupabase();
    if (supabase && orderId) {
      if (status === "PAID") await markOrderPaid(supabase, orderId);
      if (status === "EXPIRED") await markPaymentExpired(supabase, orderId);
    }
    return NextResponse.json({ status });
  } catch {
    return NextResponse.json(
      { error: "Tidak bisa terhubung ke payment gateway", status: "PENDING" },
      { status: 502 }
    );
  }
}
