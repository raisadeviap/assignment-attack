// Server-side guards for orders & payments.
// - who is calling (Supabase access token → user)
// - a signed token that ties a gateway payment id to one order
// - the order total recomputed from database prices (never trust browser totals)
import "server-only";
import crypto from "crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { ALLOWED_COURIERS, quoteShipping, weightFor } from "@/lib/server/shipping";

export const SERVICE_FEE = 1000;
export const VOUCHER_RATE = 0.1;
export const VALID_VOUCHERS = ["HELLOMINI", "LEVANA10"];
/** cheapest realistic courier fare; anything lower on a re-created payment is rejected */
export const MIN_SHIPPING = 6000;
export const MAX_QTY_PER_ITEM = 50;

export async function getRequestUser(db: SupabaseClient, req: Request): Promise<User | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token.length > 4096) return null;
  const { data, error } = await db.auth.getUser(token);
  return error ? null : data.user ?? null;
}

function tokenSecret(): string | null {
  return process.env.PAYMENT_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.KOMERCE_PAYMENT_API_KEY || null;
}

/** HMAC over provider + gateway payment id + order code. */
export function signPayment(provider: string, paymentId: string, orderCode: string): string | null {
  const secret = tokenSecret();
  if (!secret) return null;
  return crypto.createHmac("sha256", secret).update(`${provider}|${paymentId}|${orderCode}`).digest("base64url");
}

export function verifyPayment(token: string, provider: string, paymentId: string, orderCode: string): boolean {
  const expected = signPayment(provider, paymentId, orderCode);
  if (!expected || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

type OrderRow = {
  id: string;
  order_code: string;
  subtotal?: number | null;
  shipping_cost?: number | null;
  total_amount?: number | null;
};

export type ShippingChoice = { destinationId?: string; courierCode?: string; service?: string };

/**
 * Recomputes what the customer must pay from the database:
 *   Σ(menu price × qty) − optional 10 % voucher + verified shipping + service fee.
 * If the stored total does not match, the order is corrected in the database.
 */
export async function verifyOrderTotal(
  db: SupabaseClient,
  order: OrderRow,
  shipping: ShippingChoice,
): Promise<{ ok: true; total: number } | { ok: false; error: string }> {
  // select("*") so both `menu_id` and `product_id` schemas work
  const { data: rows, error: itemsError } = await db.from("order_items").select("*").eq("order_id", order.id);
  if (itemsError) console.error("[Levana] verifyOrderTotal: cannot read order_items:", itemsError.message);
  if (itemsError || !rows || rows.length === 0) {
    return { ok: false, error: "Isi pesanan tidak ditemukan. Silakan buat pesanan baru dari keranjang." };
  }
  const items = rows.map((r: Record<string, unknown>) => ({
    menu_id: String(r.menu_id || r.product_id || ""),
    quantity: Number(r.quantity),
  }));

  const ids = [...new Set(items.map((i) => i.menu_id))];
  if (ids.some((id) => !id)) return { ok: false, error: "Ada produk yang tidak dikenali di pesanan ini. Silakan buat pesanan baru." };
  const { data: menus, error: menusError } = await db.from("menus").select("id, price").in("id", ids);
  if (menusError) console.error("[Levana] verifyOrderTotal: cannot read menus:", menusError.message);
  const priceOf = new Map((menus || []).map((m) => [String(m.id), Number(m.price)]));

  let subtotal = 0;
  let totalQty = 0;
  for (const it of items) {
    const qty = Number(it.quantity);
    const price = priceOf.get(String(it.menu_id));
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) return { ok: false, error: "Jumlah produk tidak valid." };
    if (!price || price <= 0) return { ok: false, error: "Produk di pesanan ini sudah tidak tersedia." };
    subtotal += price * qty;
    totalQty += qty;
  }

  // shipping: re-quote the exact courier service when we know the destination
  let shippingCost = Math.round(Number(order.shipping_cost || 0));
  if (shipping.destinationId && shipping.courierCode && shipping.service) {
    const code = shipping.courierCode.toLowerCase();
    if (!(ALLOWED_COURIERS as readonly string[]).includes(code)) return { ok: false, error: "Kurir tidak valid." };
    const q = await quoteShipping(shipping.destinationId, weightFor(totalQty), code);
    if (!q.ok) return { ok: false, error: q.error };
    const rate = q.data.find((r) => r.code === code && r.service.toUpperCase() === shipping.service!.toUpperCase());
    if (!rate) return { ok: false, error: "Layanan kurir tidak tersedia untuk alamat ini." };
    shippingCost = Math.round(rate.cost);
  } else if (shippingCost < MIN_SHIPPING) {
    return { ok: false, error: "Ongkos kirim pesanan ini tidak valid. Silakan buat pesanan baru." };
  }

  const base = subtotal + shippingCost + SERVICE_FEE;
  const withVoucher = base - Math.round(subtotal * VOUCHER_RATE);
  const stored = Math.round(Number(order.total_amount || 0));
  const total = Math.abs(stored - withVoucher) <= 1 ? withVoucher : base;

  if (Math.abs(stored - total) > 1 || Math.round(Number(order.shipping_cost || 0)) !== shippingCost || Math.round(Number(order.subtotal || 0)) !== subtotal) {
    await db.from("orders").update({ subtotal, shipping_cost: shippingCost, total_amount: total }).eq("id", order.id);
  }
  return { ok: true, total };
}
