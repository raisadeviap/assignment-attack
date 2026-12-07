// Server-side shipping quotes (RajaOngkir / Komerce), shared by /api/rajaongkir and
// the payment route that re-checks the shipping cost of an order.
import "server-only";

export type Rate = { name: string; code: string; service: string; description: string; cost: number; etd: string };

const BASE_URL = process.env.RAJAONGKIR_BASE_URL || "https://rajaongkir.komerce.id/api/v1";

export const ALLOWED_COURIERS = ["jne", "sicepat", "jnt"] as const;
export const ITEM_WEIGHT_GRAMS = 150;
export const weightFor = (totalItems: number) => Math.max(ITEM_WEIGHT_GRAMS, totalItems * ITEM_WEIGHT_GRAMS);

export const DEMO_RATES: Rate[] = [
  { name: "JNE", code: "jne", service: "REG", description: "Layanan Reguler", cost: 12000, etd: "2-3" },
  { name: "SiCepat", code: "sicepat", service: "BEST", description: "Besok Sampai Tujuan", cost: 18000, etd: "1" },
  { name: "J&T Express", code: "jnt", service: "EZ", description: "Layanan Reguler J&T", cost: 13000, etd: "2-3" },
];

/** Only known courier codes, joined with ":" — never pass user text straight to the API. */
export function sanitizeCouriers(raw: unknown): string {
  const list = String(raw || "")
    .toLowerCase()
    .split(":")
    .map((c) => c.trim())
    .filter((c): c is (typeof ALLOWED_COURIERS)[number] => (ALLOWED_COURIERS as readonly string[]).includes(c));
  return (list.length ? [...new Set(list)] : [...ALLOWED_COURIERS]).join(":");
}

export function isDemoShipping(destination: string): boolean {
  return !process.env.RAJAONGKIR_API_KEY || !process.env.RAJAONGKIR_ORIGIN_ID || destination.startsWith("demo-");
}

export async function quoteShipping(destination: string, weight: number, courier = ALLOWED_COURIERS.join(":")):
  Promise<{ ok: true; mode: "demo" | "live"; data: Rate[] } | { ok: false; error: string }> {
  const dest = String(destination || "").trim();
  if (!/^[\w-]{1,32}$/.test(dest)) return { ok: false, error: "Tujuan pengiriman tidak valid" };
  const w = Math.min(30000, Math.max(1, Math.round(Number(weight) || 0)));
  if (isDemoShipping(dest)) return { ok: true, mode: "demo", data: DEMO_RATES };

  const form = new URLSearchParams({
    origin: String(process.env.RAJAONGKIR_ORIGIN_ID),
    destination: dest,
    weight: String(w),
    courier: sanitizeCouriers(courier),
    price: "lowest",
  });
  try {
    const res = await fetch(`${BASE_URL}/calculate/domestic-cost`, {
      method: "POST",
      headers: { key: String(process.env.RAJAONGKIR_API_KEY), "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: "Gagal menghitung ongkir" };
    const list: Record<string, unknown>[] = Array.isArray(json?.data) ? json.data : [];
    const isCargo = (r: Record<string, unknown>) =>
      /trucking|kargo|cargo/i.test(String(r.description ?? "")) || /^(JTR|GOKIL|CARGO)/i.test(String(r.service ?? ""));
    const data = list.filter((r) => !isCargo(r)).map((r) => {
      const etd = String(r.etd ?? "").replace(/\s*(days?|hari)\s*$/i, "").trim();
      return {
        name: String(r.name ?? r.code ?? ""),
        code: String(r.code ?? "").toLowerCase(),
        service: String(r.service ?? ""),
        description: String(r.description ?? ""),
        cost: Number(r.cost ?? 0),
        etd: etd === "" || etd === "0" ? "1" : etd,
      };
    });
    return { ok: true, mode: "live", data };
  } catch {
    return { ok: false, error: "Tidak bisa terhubung ke RajaOngkir" };
  }
}
