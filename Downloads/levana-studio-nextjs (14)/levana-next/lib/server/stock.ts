import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Stock lives in `menus.stock`. It is taken when an order is created (so two customers
// can't buy the last piece) and given back when that order is cancelled or expires.
// Supabase-js has no atomic "stock = stock - n", so every change is a compare-and-set:
// update ... where id = X and stock = <value we read>, retried a few times on conflict.

export type StockLine = { menuId: string; quantity: number };

const RETRIES = 6;

async function changeStock(db: SupabaseClient, menuId: string, delta: number): Promise<{ ok: true } | { ok: false; reason: "missing" | "short" | "conflict" | "untracked"; available?: number; name?: string }> {
  for (let i = 0; i < RETRIES; i++) {
    const { data: row } = await db.from("menus").select("id, name, stock").eq("id", menuId).maybeSingle();
    if (!row) return { ok: false, reason: "missing" };
    if (row.stock === null || row.stock === undefined) return { ok: false, reason: "untracked" };
    const current = Number(row.stock);
    const next = current + delta;
    if (next < 0) return { ok: false, reason: "short", available: Math.max(0, current), name: String(row.name || "Produk") };
    const { data: updated, error } = await db.from("menus").update({ stock: next }).eq("id", menuId).eq("stock", current).select("id");
    if (error) {
      console.error("[Levana] stock update:", error.message);
      return { ok: false, reason: "conflict" };
    }
    if (updated && updated.length > 0) return { ok: true };
    // someone else changed the stock in between → read again
  }
  return { ok: false, reason: "conflict" };
}

/** Sum quantities per product (the same product can appear on two lines). */
export function groupLines(lines: StockLine[]): StockLine[] {
  const by = new Map<string, number>();
  for (const l of lines) by.set(l.menuId, (by.get(l.menuId) || 0) + l.quantity);
  return [...by.entries()].map(([menuId, quantity]) => ({ menuId, quantity }));
}

/** Take stock for every line, or nothing at all. */
export async function reserveStock(db: SupabaseClient, lines: StockLine[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const done: StockLine[] = [];
  for (const line of groupLines(lines)) {
    const r = await changeStock(db, line.menuId, -line.quantity);
    if (r.ok || r.reason === "untracked") {
      if (r.ok) done.push(line);
      continue;
    }
    // undo what was already taken
    for (const d of done) await changeStock(db, d.menuId, d.quantity);
    if (r.reason === "short") {
      return {
        ok: false,
        error: r.available
          ? `Stok ${r.name} tinggal ${r.available}. Kurangi jumlahnya di keranjang lalu coba lagi.`
          : `Stok ${r.name} sudah habis. Hapus dari keranjang lalu coba lagi.`,
      };
    }
    if (r.reason === "missing") return { ok: false, error: "Ada produk yang sudah tidak tersedia. Hapus dari keranjang lalu coba lagi." };
    return { ok: false, error: "Stok sedang diperbarui. Coba lagi sebentar." };
  }
  return { ok: true };
}

/** Put stock back for lines that were reserved but could not be saved. */
export async function returnLines(db: SupabaseClient, lines: StockLine[]): Promise<void> {
  for (const l of groupLines(lines)) await changeStock(db, l.menuId, l.quantity);
}

/** Give back the stock of an order's lines (call only once per order — see cancelOrderAndRestock). */
export async function releaseStock(db: SupabaseClient, orderId: string): Promise<void> {
  const { data: rows } = await db.from("order_items").select("*").eq("order_id", orderId);
  const lines = (rows || [])
    .map((r: Record<string, unknown>) => ({ menuId: String(r.menu_id || r.product_id || ""), quantity: Number(r.quantity || 0) }))
    .filter((l) => l.menuId && l.quantity > 0);
  for (const l of groupLines(lines)) {
    const r = await changeStock(db, l.menuId, l.quantity);
    if (!r.ok && r.reason !== "untracked") console.error("[Levana] could not restock", l.menuId, r.reason);
  }
}

const CANCELLED = /batal|cancel/i;

/**
 * Cancel an order and return its stock exactly once. The status update only matches rows
 * that are not cancelled yet, so a second call (double click, two admins, webhook retry)
 * changes nothing and does not restock twice.
 */
export async function cancelOrderAndRestock(
  db: SupabaseClient,
  orderId: string,
  update: Record<string, unknown>,
  fallbackUpdate?: Record<string, unknown>,
): Promise<{ ok: true; changed: boolean } | { ok: false; error: string }> {
  const { data: order } = await db.from("orders").select("id, status").eq("id", orderId).maybeSingle();
  if (!order) return { ok: false, error: "Pesanan tidak ditemukan." };
  if (CANCELLED.test(String(order.status || ""))) return { ok: true, changed: false };

  let res = await db.from("orders").update(update).eq("id", orderId).eq("status", order.status).select("id");
  if (res.error && fallbackUpdate && /column/i.test(res.error.message)) {
    res = await db.from("orders").update(fallbackUpdate).eq("id", orderId).eq("status", order.status).select("id");
  }
  if (res.error) return { ok: false, error: res.error.message };
  if (!res.data || res.data.length === 0) return { ok: true, changed: false };

  await releaseStock(db, orderId);
  return { ok: true, changed: true };
}
