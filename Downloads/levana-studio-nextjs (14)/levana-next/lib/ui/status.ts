// Order / payment status → one Indonesian label + one design-system tone.
// Use everywhere a status is shown so the same state always looks the same.

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const MAP: [RegExp, string, Tone][] = [
  [/cancel|batal|refund|expired|failed|gagal/, "Dibatalkan", "danger"],
  [/complete|selesai|done/, "Selesai", "success"],
  [/deliver|diterima|terima/, "Diterima", "success"],
  [/ship|kirim|dikirim|transit/, "Dikirim", "info"],
  [/process|proses|packed|kemas|dikemas/, "Dikemas", "info"],
  [/settle|lunas|paid|dibayar|success/, "Dibayar", "success"],
  [/pending|unpaid|waiting|menunggu|belum/, "Menunggu pembayaran", "warning"],
  [/active|aktif/, "Aktif", "success"],
  [/inactive|nonaktif|suspend|blocked/, "Nonaktif", "neutral"],
];

export function orderStatus(raw: unknown): { label: string; tone: Tone } {
  const s = String(raw || "").toLowerCase().trim();
  if (!s) return { label: "—", tone: "neutral" };
  for (const [re, label, tone] of MAP) if (re.test(s)) return { label, tone };
  return { label: String(raw), tone: "neutral" };
}

export const TONE_BADGE: Record<Tone, string> = {
  neutral: "badge-neutral",
  brand: "badge-brand",
  success: "badge-success",
  warning: "badge-warning",
  danger: "badge-danger",
  info: "badge-info",
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-ink-3",
  brand: "bg-brand",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

export function statusLabel(raw: unknown): string {
  return orderStatus(raw).label;
}
