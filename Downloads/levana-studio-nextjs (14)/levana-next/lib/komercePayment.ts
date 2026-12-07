import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Helper khusus server untuk Komerce Payment API (Virtual Account & QRIS).
// Dokumentasi: https://www.rajaongkir.com/docs/payment-api/getting-started/available-endpoints

type Rec = Record<string, unknown>;

export function getAdminSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function getKomerceConfig() {
  return {
    // Payment API (VA & QRIS)
    apiKey:
      process.env.KOMERCE_PAYMENT_API_KEY || process.env.KOMERCE_API_KEY || "",
    baseUrl: (
      process.env.KOMERCE_PAYMENT_BASE_URL ||
      process.env.KOMERCE_BASE_URL ||
      "https://api-sandbox.collaborator.komerce.id/user"
    ).replace(/\/$/, ""),
    callbackKey:
      process.env.KOMERCE_CALLBACK_API_KEY ||
      process.env.KOMERCE_CALLBACK_SECRET ||
      "",
    appUrl: (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, ""),
    // QRISLY memakai API key TERSENDIRI (lihat daftar API Key di dashboard)
    qrislyKey: process.env.QRISLY_API_KEY || "",
    qrislyQrisId: process.env.QRISLY_QRIS_ID || "",
    // Gateway untuk metode "QRIS" di checkout: "payment" (default) atau "qrisly"
    qrisProvider:
      (process.env.QRIS_PROVIDER || "payment").toLowerCase() === "qrisly"
        ? ("qrisly" as const)
        : ("payment" as const),
  };
}

/**
 * Demo payments (no real money) — PAYMENT_DEMO_MODE=true and either:
 *  • no gateway key configured, or
 *  • the gateway points to the SANDBOX (QRISLY sandbox has no "simulate payment" feature).
 * Never available when the gateway points to production.
 */
export function demoModeEnabled(): boolean {
  if (process.env.PAYMENT_DEMO_MODE !== "true") return false;
  const cfg = getKomerceConfig();
  const hasGateway = Boolean(cfg.apiKey || (cfg.qrislyKey && cfg.qrislyQrisId));
  return !hasGateway || cfg.baseUrl.includes("sandbox");
}

const asRec = (v: unknown): Rec =>
  v && typeof v === "object" ? (v as Rec) : {};

function pickString(obj: Rec, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
}

// Nama field dibuat toleran karena contoh respons lengkap tidak tersedia di
// dokumentasi publik. Cek `raw` dari hasil sandbox lalu sesuaikan bila perlu.
export function normalizeCreateResponse(json: unknown) {
  const root = asRec(json);
  const data = asRec(root.data ?? root);
  const vaObj = asRec(data.va_info ?? data.virtual_account ?? data.va);
  return {
    paymentId: pickString(data, ["payment_id", "id", "transaction_id"]),
    qrString: pickString(data, ["qr_string", "qris_string", "qr_code", "qr"]),
    vaNumber:
      pickString(data, [
        "va_number",
        "virtual_account_number",
        "account_number",
      ]) || pickString(vaObj, ["va_number", "number", "account_number"]),
    bankCode: pickString(data, ["bank_code", "channel_code", "bank"]),
    expiresAt: pickString(data, [
      "expired_at",
      "expires_at",
      "expiry_time",
      "expire_at",
    ]),
    paymentPageUrl: pickString(data, [
      "payment_url",
      "redirect_url",
      "checkout_url",
      "invoice_url",
      "url",
    ]),
    raw: data,
  };
}

export type GatewayStatus = "PAID" | "EXPIRED" | "PENDING";

export function normalizeStatus(raw: string): GatewayStatus {
  const s = raw.trim().toUpperCase();
  if (["PAID", "SETTLEMENT", "SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(s))
    return "PAID";
  if (["EXPIRED", "EXPIRE", "FAILED", "CANCELLED", "CANCELED"].includes(s))
    return "EXPIRED";
  return "PENDING";
}

export function extractStatus(json: unknown): GatewayStatus {
  const data = asRec(asRec(json).data ?? json);
  return normalizeStatus(
    pickString(data, ["status", "payment_status", "transaction_status"])
  );
}

export function extractOrderNumber(json: unknown): string {
  const root = asRec(json);
  const data = asRec(root.data);
  return (
    pickString(root, ["order_id", "orderId"]) ||
    pickString(data, ["order_id", "orderId"])
  );
}

// Pesanan di database memakai order_code berawalan "#" (contoh: #LS-2026-1234).
export const toOrderCode = (orderNumber: string) =>
  orderNumber.startsWith("#") ? orderNumber : `#${orderNumber}`;

export async function markOrderPaid(
  supabase: SupabaseClient,
  orderNumber: string
) {
  const orderCode = toOrderCode(orderNumber);
  await supabase
    .from("payments")
    .update({ payment_status: "Lunas" })
    .eq("order_code", orderCode);
  await supabase
    .from("orders")
    .update({ payment_status: "Lunas" })
    .eq("order_code", orderCode);
  // Ubah status pesanan hanya jika masih menunggu, supaya callback ulang tidak
  // memundurkan pesanan yang sudah dikemas atau dikirim admin.
  await supabase
    .from("orders")
    .update({
      status: "processing",
      status_subtext: "Pembayaran terverifikasi, pesanan sedang dikemas",
    })
    .eq("order_code", orderCode)
    .eq("status", "pending");
}

export async function markPaymentExpired(
  supabase: SupabaseClient,
  orderNumber: string
) {
  await supabase
    .from("payments")
    .update({ payment_status: "Kedaluwarsa" })
    .eq("order_code", toOrderCode(orderNumber))
    .eq("payment_status", "Menunggu Pembayaran");
}

// ---------- QRISLY ----------
// Waktu dari QRISLY berformat "2026-03-03 14:52:52" tanpa zona (WIB).
export function parseGatewayTime(value: string): string {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) {
    return `${v.replace(" ", "T")}+07:00`;
  }
  return v;
}

export function normalizeQrislyGenerate(json: unknown) {
  const data = asRec(asRec(json).data);
  return {
    historyId: pickString(data, ["history_id"]),
    qrString: pickString(data, ["qris_string", "qr_string"]),
    finalAmount: Number(data.final_amount ?? 0),
    expiresAt: parseGatewayTime(pickString(data, ["expiry_time"])),
  };
}

// unpaid | paid | expired | cancelled
export function extractQrislyStatus(json: unknown): GatewayStatus {
  const data = asRec(asRec(json).data);
  const s = pickString(data, ["payment_status", "status"]).toLowerCase();
  if (s === "paid") return "PAID";
  if (s === "expired" || s === "cancelled") return "EXPIRED";
  return "PENDING";
}

// "qris_id" dari upload bisa berupa angka atau UUID: kirim persis seperti aslinya.
export function qrisIdValue(id: string): number | string {
  return /^\d+$/.test(id) ? Number(id) : id;
}
