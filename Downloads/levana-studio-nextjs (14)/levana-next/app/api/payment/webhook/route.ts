import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  extractOrderNumber,
  extractStatus,
  getAdminSupabase,
  getKomerceConfig,
  markOrderPaid,
  markPaymentExpired,
} from "@/lib/komercePayment";

// POST /api/payment/webhook  (dipanggil server Komerce)
// Tanda tangan: HMAC-SHA256 dari body mentah, kunci = KOMERCE_CALLBACK_API_KEY,
// dikirim di header X-Callback-Api-Key.
// Catatan: callback tidak bisa menjangkau localhost. Pakai alamat publik
// (deploy atau tunnel). Di lokal, halaman bayar memakai pengecekan status.

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export async function POST(req: NextRequest) {
  const cfg = getKomerceConfig();
  if (!cfg.callbackKey) {
    return NextResponse.json(
      { error: "KOMERCE_CALLBACK_API_KEY belum diisi" },
      { status: 500 }
    );
  }

  const raw = await req.text();
  const signature = (req.headers.get("x-callback-api-key") || "").trim();
  const hex = crypto
    .createHmac("sha256", cfg.callbackKey)
    .update(raw)
    .digest("hex");
  const b64 = crypto
    .createHmac("sha256", cfg.callbackKey)
    .update(raw)
    .digest("base64");

  if (!signature || !(safeEqual(signature, hex) || safeEqual(signature, b64))) {
    return NextResponse.json({ error: "Signature tidak valid" }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Body tidak valid" }, { status: 400 });
  }

  const orderNumber = extractOrderNumber(body);
  const status = extractStatus(body);
  const supabase = getAdminSupabase();

  if (supabase && orderNumber) {
    if (status === "PAID") await markOrderPaid(supabase, orderNumber);
    if (status === "EXPIRED") await markPaymentExpired(supabase, orderNumber);
  }
  return NextResponse.json({ ok: true });
}
