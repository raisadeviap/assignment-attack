// Helpers shared by the customer cart, checkout and pay pages.
// `cart_items` rows only hold menu_id + quantity, so product details are filled in
// from `menus`, and the database row is treated as the source of truth for quantity
// (the localStorage list is only a mirror / guest fallback).
import { supabase } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function enrichDbCartRows(rows: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  const ids = [...new Set(rows.map((r) => String(r.menu_id || "")).filter((id) => UUID.test(id)))];
  if (!ids.length) return rows;
  const { data } = await supabase.from("menus").select("*").in("id", ids);
  const byId = new Map((data || []).map((m) => [String(m.id), m as Record<string, unknown>]));
  return rows.map((r) => {
    const m = byId.get(String(r.menu_id || ""));
    if (!m) return r;
    const imgs = Array.isArray(m.images) ? (m.images as unknown[]) : [];
    return {
      name: m.name,
      compare_at_price: m.compare_at_price ?? undefined,
      imageUrl: imgs.length ? String(imgs[0]) : m.image_url || undefined,
      variant: m.shade_label ? String(m.shade_label).toUpperCase() : undefined,
      ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== null)),
      // always charge the current catalogue price
      price: m.price ?? r.price,
      stock: m.stock === null || m.stock === undefined ? undefined : Number(m.stock),
    };
  });
}

/** Merge key: one line per menu row (each menu row is one shade); fall back to id + variant. */
export function cartMergeKey(menuId: string | null, id: string, variant: string): string {
  return menuId ? menuId : `${id}::${variant.toUpperCase()}`;
}

/** Wishlist rows only store product_id — fill in the real product details from `menus`. */
export async function enrichWishlistRows(rows: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  const ids = [...new Set(rows.map((r) => String(r.product_id || r.menu_id || "")).filter((id) => UUID.test(id)))];
  if (!ids.length) return rows;
  const { data } = await supabase.from("menus").select("*").in("id", ids);
  const byId = new Map((data || []).map((m) => [String(m.id), m as Record<string, unknown>]));
  return rows.map((r) => {
    const m = byId.get(String(r.product_id || r.menu_id || ""));
    if (!m) return r;
    const imgs = Array.isArray(m.images) ? (m.images as unknown[]) : [];
    const stock = m.stock === undefined || m.stock === null ? undefined : Number(m.stock);
    return {
      ...r,
      product_id: m.id,
      product_name: r.product_name || m.name,
      variant: r.variant || m.shade_label,
      description: r.description || m.description,
      price: r.price || m.price,
      image_url: r.image_url || (imgs.length ? String(imgs[0]) : m.image_url),
      category_tag: r.category_tag || m.category,
      stock_available: stock === undefined ? r.stock_available : stock > 0,
    };
  });
}
