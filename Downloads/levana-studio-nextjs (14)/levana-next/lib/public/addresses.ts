// Saved shipping addresses ("Alamat Saya" in the customer dashboard, reused at checkout).
//
// Stored in the customer's own Supabase Auth profile (user_metadata.addresses), so they
// follow the account to every device and need no extra table / policy. A copy is kept in
// localStorage (the old storage) and old entries from there are migrated once.
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { DestinationOption } from "@/components/ShippingEstimator";

export type SavedAddress = {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  /** street, house number, RT/RW, landmark */
  fullAddress: string;
  /** RajaOngkir destination (needed for the shipping price at checkout) */
  destination: DestinationOption | null;
  village: string;
  district: string;
  city: string;
  province: string;
  postalCode: string;
  courierNote: string;
  isPrimary: boolean;
};

export const MAX_ADDRESSES = 5;
const localKey = (uid: string) => `levana_addresses_${uid}`;
const titleCase = (s?: string) => (s || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const str = (v: unknown, max = 300) => String(v ?? "").slice(0, max);

function normalize(raw: unknown): SavedAddress | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const d = r.destination && typeof r.destination === "object" ? (r.destination as DestinationOption) : null;
  const destination = d && d.id !== undefined && d.id !== null && String(d.id) ? d : null;
  return {
    id: str(r.id, 40) || `addr-${Date.now()}`,
    label: str(r.label, 40) || "Alamat",
    recipient: str(r.recipient, 100),
    phone: str(r.phone, 20),
    fullAddress: str(r.fullAddress, 400),
    destination,
    village: str(r.village || destination?.subdistrict_name, 80),
    district: str(r.district || destination?.district_name, 80),
    city: str(r.city || destination?.city_name, 80),
    province: str(r.province || destination?.province_name, 80),
    postalCode: str(r.postalCode || destination?.zip_code, 5).replace(/\D/g, ""),
    courierNote: str(r.courierNote, 200),
    isPrimary: r.isPrimary === true,
  };
}

function normalizeList(list: unknown): SavedAddress[] {
  if (!Array.isArray(list)) return [];
  const out = list.map(normalize).filter((a): a is SavedAddress => !!a).slice(0, MAX_ADDRESSES);
  if (out.length && !out.some((a) => a.isPrimary)) out[0].isPrimary = true;
  return out;
}

/** Read the saved addresses of the logged-in user (migrates the old localStorage list). */
export async function loadAddresses(user: User): Promise<SavedAddress[]> {
  const fromAccount = normalizeList(user.user_metadata?.addresses);
  if (fromAccount.length) return fromAccount;
  let fromLocal: SavedAddress[] = [];
  try {
    fromLocal = normalizeList(JSON.parse(window.localStorage.getItem(localKey(user.id)) || "[]"));
  } catch {
    fromLocal = [];
  }
  if (fromLocal.length) await saveAddresses(user.id, fromLocal);
  return fromLocal;
}

export async function saveAddresses(userId: string, list: SavedAddress[]): Promise<string | null> {
  const clean = normalizeList(list);
  try {
    window.localStorage.setItem(localKey(userId), JSON.stringify(clean));
  } catch {
    /* ignore */
  }
  const { error } = await supabase.auth.updateUser({ data: { addresses: clean } });
  return error ? error.message : null;
}

/** "Kel. Senayan, Kec. Kebayoran Baru, Jakarta Selatan, DKI Jakarta 12190" */
export function areaLine(a: Pick<SavedAddress, "village" | "district" | "city" | "province" | "postalCode">): string {
  const parts: string[] = [];
  if (a.village && a.village.toLowerCase() !== a.district.toLowerCase()) parts.push(`Kel. ${titleCase(a.village)}`);
  if (a.district) parts.push(`Kec. ${titleCase(a.district)}`);
  if (a.city) parts.push(titleCase(a.city));
  if (a.province) parts.push(titleCase(a.province));
  return `${parts.join(", ")}${a.postalCode ? ` ${a.postalCode}` : ""}`.trim();
}
