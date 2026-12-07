import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, signPayment, verifyOrderTotal } from "@/lib/server/orderSecurity";
import {
  demoModeEnabled,
  getAdminSupabase,
  getKomerceConfig,
  normalizeCreateResponse,
  normalizeQrislyGenerate,
  qrisIdValue,
  toOrderCode,
} from "@/lib/komercePayment";

// Dipanggil oleh checkout: POST /api/payment/create
// Body: { orderId, grossAmount, customerName, customerEmail, customerPhone,
//         paymentMethod: "qris" | "va", bankCode }

const ALLOWED_BANKS = ["BCA", "MANDIRI", "BNI", "BRI", "PERMATA"];

/** Indonesian mobile number → "08…" or "" when it is not a valid number (e.g. "-"). */
function normalizePhone(raw: unknown): string {
  let d = String(raw || "").replace(/[^\d]/g, "");
  if (d.startsWith("62")) d = `0${d.slice(2)}`;
  return /^08\d{8,12}$/.test(d) ? d : "";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body.orderId || "").trim().slice(0, 40); // contoh: LS-2026-K7Q2XM
    let grossAmount = Math.round(Number(body.grossAmount || 0));
    let customerName = String(body.customerName || "").trim();
    let customerEmail = String(body.customerEmail || "").trim();
    let customerPhone = normalizePhone(body.customerPhone);
    const method = String(body.paymentMethod || "qris").trim();
    const bankCode = String(body.bankCode || "BCA").trim().toUpperCase();

    if (!/^#?[A-Z]{2,5}-[A-Z0-9-]{3,24}$/i.test(orderId)) {
      return NextResponse.json({ error: "Nomor pesanan tidak valid" }, { status: 400 });
    }
    if (method !== "qris" && method !== "va") {
      return NextResponse.json(
        { error: "Metode pembayaran ini belum didukung" },
        { status: 400 }
      );
    }
    if (method === "va" && !ALLOWED_BANKS.includes(bankCode)) {
      return NextResponse.json(
        { error: "Bank Virtual Account tidak valid" },
        { status: 400 }
      );
    }

    // Jangan percaya nominal dari browser: ambil total asli dari tabel orders.
    const supabase = getAdminSupabase();
    if (supabase) {
      // Only the signed-in owner of the order may create its payment code.
      const user = await getRequestUser(supabase, req);
      if (!user) {
        return NextResponse.json({ error: "Silakan login ulang untuk melanjutkan pembayaran." }, { status: 401 });
      }
      const { data: order, error: orderError } = await supabase
        .from("orders")
        .select("id, order_code, status, payment_status, subtotal, shipping_cost, total_amount, user_id, customer_name, customer_email, customer_phone")
        .eq("order_code", toOrderCode(orderId))
        .maybeSingle();
      if (orderError) {
        return NextResponse.json(
          { error: "Gagal memverifikasi pesanan" },
          { status: 500 }
        );
      }
      if (!order) {
        return NextResponse.json(
          { error: "Pesanan tidak ditemukan" },
          { status: 404 }
        );
      }
      if (order.user_id !== user.id) {
        return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
      }
      if (String(order.status || "").toLowerCase() !== "pending" || /lunas|paid|dibayar|settle|batal|cancel/i.test(String(order.payment_status || ""))) {
        return NextResponse.json({ error: "Pesanan ini tidak sedang menunggu pembayaran." }, { status: 409 });
      }
      // Never trust totals written by the browser: recompute from database prices.
      const verified = await verifyOrderTotal(supabase, order, {
        destinationId: typeof body.destinationId === "string" || typeof body.destinationId === "number" ? String(body.destinationId) : undefined,
        courierCode: typeof body.courierCode === "string" ? body.courierCode : undefined,
        service: typeof body.service === "string" ? body.service : undefined,
      });
      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: 422 });
      }
      grossAmount = verified.total;

      // Customer details come from the order itself (e.g. when a QR is re-created
      // from the payment page after it expired), not from the browser.
      customerName = String(order.customer_name || customerName || "").trim();
      customerEmail = String(order.customer_email || customerEmail || "").trim();
      const fromBody = customerPhone;
      customerPhone = normalizePhone(order.customer_phone) || fromBody;
      if (!customerPhone && order.user_id) {
        const { data: profile } = await supabase.from("profiles").select("phone, email, name").eq("id", order.user_id).maybeSingle();
        customerPhone = normalizePhone(profile?.phone);
        customerEmail = customerEmail || String(profile?.email || "");
        customerName = customerName || String(profile?.name || "");
      }
      // remember a phone number typed on the payment page for older orders saved without one
      if (customerPhone && !normalizePhone(order.customer_phone)) {
        await supabase.from("orders").update({ customer_phone: customerPhone }).eq("order_code", order.order_code);
      }
      if (grossAmount <= 0) {
        return NextResponse.json(
          { error: "Total pesanan tidak valid" },
          { status: 400 }
        );
      }
    }

    customerName = customerName || "Member Levana";
    customerEmail = customerEmail || "member@levanastudio.id";

    const fallbackUrl = `/customer/orders?order=${encodeURIComponent(orderId)}`;
    const cfg = getKomerceConfig();
    const useQrisly = method === "qris" && cfg.qrisProvider === "qrisly";

    // QRISLY: QRIS dinamis dari QRIS toko sendiri (perlu qris_id hasil upload).
    // Satu kali generate dikenai biaya Rp100, jadi jangan dipanggil berulang.
    if (useQrisly && cfg.qrislyKey && cfg.qrislyQrisId) {
      const qres = await fetch(`${cfg.baseUrl}/api/v1/qrisly/generate-qris`, {
        method: "POST",
        headers: {
          "X-API-Key": cfg.qrislyKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          qris_id: qrisIdValue(cfg.qrislyQrisId),
          amount: grossAmount,
          output_type: "string",
          unique_amount: true,
        }),
        cache: "no-store",
      });
      const qtext = await qres.text();
      let qjson: unknown = {};
      try {
        qjson = qtext ? JSON.parse(qtext) : {};
      } catch {
        qjson = {};
      }
      const q = normalizeQrislyGenerate(qjson);
      if (!qres.ok || !q.historyId || !q.qrString) {
        const msg = (qjson as { message?: string })?.message;
        return NextResponse.json({
          mode: "fallback",
          orderId,
          grossAmount,
          demo: demoModeEnabled(),
          gatewayStatus: qres.status,
          gatewayMessage: msg || "QRISLY belum mengembalikan QR pembayaran",
          paymentUrl: fallbackUrl,
        });
      }
      return NextResponse.json({
        mode: "komerce",
        demo: demoModeEnabled(),
        provider: "qrisly",
        method: "qris",
        orderId,
        grossAmount: q.finalAmount || grossAmount, // sudah termasuk kode unik
        paymentId: q.historyId,
        statusToken: signPayment("qrisly", String(q.historyId), toOrderCode(orderId)),
        qrString: q.qrString,
        vaNumber: "",
        bankCode: "",
        expiresAt: q.expiresAt,
        paymentPageUrl: "",
        createdAt: Date.now(),
      });
    }

    // Tanpa API key: mode simulasi (user diarahkan ke halaman pesanan).
    if (!cfg.apiKey) {
      return NextResponse.json({
        mode: "simulation",
        orderId,
        grossAmount,
        demo: demoModeEnabled(),
        paymentUrl: fallbackUrl,
      });
    }

    if (!customerPhone) {
      return NextResponse.json(
        { error: "Nomor WhatsApp belum ada di pesanan ini. Isi nomornya untuk membuat kode pembayaran.", needPhone: true },
        { status: 422 }
      );
    }

    const payload: Record<string, unknown> = {
      order_id: orderId,
      payment_type: method === "qris" ? "qris" : "bank_transfer",
      amount: grossAmount,
      customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
      },
      items: [{ name: `Pesanan ${orderId}`, quantity: 1, price: grossAmount }],
    };
    if (method === "va") {
      payload.channel_code = bankCode;
      payload.expiry_duration = 86400; // 24 jam (minimal 3600 detik)
    }

    // Callback hanya bisa dipakai bila aplikasi punya alamat publik (bukan localhost).
    if (
      cfg.callbackKey &&
      cfg.appUrl.startsWith("https://") &&
      !cfg.appUrl.includes("localhost")
    ) {
      payload.callback_url = `${cfg.appUrl}/api/payment/webhook`;
      // Dokumentasi menulis nama field ini dengan dua huruf besar-kecil berbeda.
      payload.callback_api_key = cfg.callbackKey;
      payload.callback_API_KEY = cfg.callbackKey;
    }

    const res = await fetch(`${cfg.baseUrl}/api/v1/user/payment/create`, {
      method: "POST",
      headers: {
        "x-api-key": cfg.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const rawText = await res.text();
    let parsed: unknown = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = {};
    }

    const info = normalizeCreateResponse(parsed);
    const hasInstruction = Boolean(
      info.paymentId && (info.qrString || info.vaNumber || info.paymentPageUrl)
    );

    if (!res.ok || !hasInstruction) {
      const meta = (parsed as { meta?: { message?: string } })?.meta;
      return NextResponse.json({
        mode: "fallback",
        orderId,
        grossAmount,
        demo: demoModeEnabled(),
        gatewayStatus: res.status,
        gatewayMessage:
          meta?.message ||
          "Payment gateway belum mengembalikan instruksi pembayaran",
        paymentUrl: fallbackUrl,
      });
    }

    return NextResponse.json({
      mode: "komerce",
      demo: demoModeEnabled(),
      provider: "payment",
      method,
      orderId,
      grossAmount,
      paymentId: info.paymentId,
      statusToken: signPayment("payment", String(info.paymentId), toOrderCode(orderId)),
      qrString: info.qrString,
      vaNumber: info.vaNumber,
      bankCode: info.bankCode || (method === "va" ? bankCode : ""),
      expiresAt: info.expiresAt,
      paymentPageUrl: info.paymentPageUrl,
      createdAt: Date.now(),
    });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses payment gateway" },
      { status: 500 }
    );
  }
}
