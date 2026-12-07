"use client";
// Public website catalogue — reads the products managed in "Kelola Produk"
// (Supabase table `menus`, falling back to `products`), exactly like the
// original Shop page did, and keeps them in sync via Supabase realtime.

import { PRODUCT_SPEC } from "@/lib/public/productSpec";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type Tone = "WARM" | "COOL" | "NEUTRAL";

export type CatalogProduct = {
  id: string;
  name: string; // product name as entered by the admin
  color: string; // shade / colour name shown on cards
  colorHex: string;
  tone: Tone;
  category: string;
  material: string;
  sizeText: string;
  description: string;
  shortDesc: string;
  badge: string | null;
  price: number;
  comparePrice: number | null;
  stock: number;
  imageUrl: string;
  gallery: string[];
  createdAt: string | null;
};

export const FALLBACK_IMAGE = "/images/product-burgundy.png";

export function parseGalleryImages(row: Record<string, unknown>, fallbackUrl = FALLBACK_IMAGE): string[] {
  const collected: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === "string" && v.trim() && !collected.includes(v.trim())) collected.push(v.trim());
  };
  push(row.image_url);
  if (Array.isArray(row.images)) row.images.forEach(push);
  else if (typeof row.images === "string" && row.images.trim()) {
    try {
      const parsed = JSON.parse(row.images);
      if (Array.isArray(parsed)) parsed.forEach(push);
    } catch {
      // not a JSON array — ignore
    }
  }
  return collected.length ? collected : [fallbackUrl];
}

// colour keyword → tone & a sensible swatch colour when the admin didn't set one
const COLOR_HINTS: { re: RegExp; tone: Tone; hex: string }[] = [
  { re: /burgundy|maroon|marun|wine|merah|cherry|berry|crimson|plum/i, tone: "WARM", hex: "#7a0f12" },
  { re: /mawar|rose|pink|dusty|blush|peach|terakota|rust|bata/i, tone: "WARM", hex: "#d49a9a" },
  { re: /sage|hijau|green|olive|mint|abu|grey|gray|navy|biru|blue/i, tone: "COOL", hex: "#8fa48a" },
  { re: /espresso|cokelat|coklat|brown|mocca|mocha|kopi|hitam|black|krem|cream|nude|beige|taupe/i, tone: "NEUTRAL", hex: "#3b2a22" },
];

const toneFromText = (text: string): Tone => COLOR_HINTS.find((h) => h.re.test(text))?.tone || "WARM";
const hexFromText = (text: string) => COLOR_HINTS.find((h) => h.re.test(text))?.hex || "#7a1212";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

export function mapRowToProduct(row: Record<string, unknown>): CatalogProduct {
  const name = str(row.name || row.title) || "Mini Pashmina";
  const shade = str(row.shade_label || row.tone_label || row.color_name || row.variant_name);
  const color = shade ? shade.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w+/g, (w) => w.toLowerCase()) : name.replace(/^mini pashmina\s*[—–-]?\s*/i, "") || name;
  const gallery = parseGalleryImages(row);
  const price = Number(row.price ?? 0);
  const compare = Number(row.compare_at_price ?? row.compare_price ?? 0);
  const description = str(row.description);
  const toneRaw = str(row.tone || row.undertone).toUpperCase();
  return {
    id: str(row.id),
    name,
    color,
    colorHex: str(row.shade_color || row.color_hex) || hexFromText(`${shade} ${name}`),
    tone: (["WARM", "COOL", "NEUTRAL"].includes(toneRaw) ? toneRaw : toneFromText(`${shade} ${name}`)) as Tone,
    category: str(row.category) || "Mini Pashmina",
    // one product line with one official spec (see lib/public/productSpec.ts)
    material: PRODUCT_SPEC.materialShort,
    sizeText: PRODUCT_SPEC.size,
    description,
    shortDesc: description.length > 140 ? `${description.slice(0, 137).trimEnd()}…` : description,
    badge: str(row.badge || row.tag || row.label) || null,
    price,
    comparePrice: compare > price ? compare : null,
    stock: Number(row.stock ?? 0),
    imageUrl: gallery[0] || FALLBACK_IMAGE,
    gallery,
    createdAt: row.created_at ? String(row.created_at) : null,
  };
}

const isActiveRow = (row: Record<string, unknown>) => {
  if (typeof row.is_active === "boolean") return row.is_active;
  const st = String(row.status || "active").toLowerCase();
  return st !== "nonaktif" && st !== "inactive" && st !== "draft";
};

/** Products via the server route (works for guests even if RLS hides `menus` from anonymous users). */
async function fetchFromApi(id?: string): Promise<Record<string, unknown>[] | null> {
  try {
    const res = await fetch(id ? `/api/catalog?id=${encodeURIComponent(id)}` : "/api/catalog", { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { rows?: Record<string, unknown>[] };
    return Array.isArray(body.rows) ? body.rows : null;
  } catch {
    return null;
  }
}

/** Same source order as the original pages: `menus` first, then `products`. */
export async function fetchCatalogRows(): Promise<Record<string, unknown>[]> {
  const viaApi = await fetchFromApi();
  if (viaApi && viaApi.length) return viaApi;

  const menusRes = await supabase.from("menus").select("*");
  if (!menusRes.error && Array.isArray(menusRes.data) && menusRes.data.length > 0) {
    return menusRes.data as Record<string, unknown>[];
  }
  const productsRes = await supabase.from("products").select("*");
  if (!productsRes.error && Array.isArray(productsRes.data) && productsRes.data.length > 0) {
    return productsRes.data as Record<string, unknown>[];
  }
  console.warn(
    "[Levana] Katalog kosong. Cek: (1) ada produk aktif di tabel `menus`, (2) SUPABASE_SERVICE_ROLE_KEY di .env.local, " +
      "atau (3) RLS tabel `menus` mengizinkan SELECT untuk role anon.",
    menusRes.error?.message || "",
  );
  return [];
}

function safeMap(rows: Record<string, unknown>[]): CatalogProduct[] {
  const out: CatalogProduct[] = [];
  for (const row of rows) {
    try {
      out.push(mapRowToProduct(row));
    } catch (err) {
      console.warn("[Levana] Baris produk dilewati (format tidak dikenali):", row?.id, err);
    }
  }
  return out;
}

// ── Shared client cache: one catalogue for every page (no refetch on each navigation) ──
const CATALOG_TTL = 60_000;
let catalogCache: { at: number; list: CatalogProduct[] } | null = null;
let catalogInflight: Promise<CatalogProduct[]> | null = null;

async function loadCatalog(fresh = false): Promise<CatalogProduct[]> {
  if (fresh) {
    const res = await fetch("/api/catalog?fresh=1", { cache: "no-store" }).catch(() => null);
    const body = res && res.ok ? ((await res.json()) as { rows?: Record<string, unknown>[] }) : null;
    if (body?.rows?.length) {
      const active = body.rows.filter(isActiveRow);
      return safeMap(active.length ? active : body.rows);
    }
  }
  const rows = await fetchCatalogRows();
  const active = rows.filter(isActiveRow);
  return safeMap(active.length ? active : rows);
}

export async function fetchCatalog(opts: { fresh?: boolean } = {}): Promise<CatalogProduct[]> {
  if (!opts.fresh && catalogCache && Date.now() - catalogCache.at < CATALOG_TTL) return catalogCache.list;
  if (!opts.fresh && catalogInflight) return catalogInflight;
  const job = loadCatalog(opts.fresh).then((list) => {
    catalogCache = { at: Date.now(), list };
    return list;
  });
  catalogInflight = job;
  try {
    return await job;
  } finally {
    if (catalogInflight === job) catalogInflight = null;
  }
}

/** Last known catalogue (instant render on page change), or null. */
export function cachedCatalog(): CatalogProduct[] | null {
  return catalogCache?.list ?? null;
}

export async function fetchProductById(id: string): Promise<CatalogProduct | null> {
  const hit = catalogCache?.list.find((p) => p.id === id);
  if (hit) return hit;
  const viaApi = await fetchFromApi(id);
  if (viaApi && viaApi.length) return safeMap(viaApi)[0] || null;
  const byMenus = await supabase.from("menus").select("*").eq("id", id).maybeSingle();
  if (!byMenus.error && byMenus.data) return safeMap([byMenus.data as Record<string, unknown>])[0] || null;
  const byProducts = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (!byProducts.error && byProducts.data) return safeMap([byProducts.data as Record<string, unknown>])[0] || null;
  return null;
}

/** Live catalogue: reloads whenever an admin edits `menus` / `products`. */
// One realtime channel for the whole app; every mounted useCatalog() is notified.
const catalogListeners = new Set<(list: CatalogProduct[]) => void>();
let catalogChannel: ReturnType<typeof supabase.channel> | null = null;
let channelTimer: ReturnType<typeof setTimeout> | null = null;

function ensureCatalogChannel() {
  if (catalogChannel) return;
  const refresh = () => {
    if (channelTimer) clearTimeout(channelTimer);
    channelTimer = setTimeout(async () => {
      const list = await fetchCatalog({ fresh: true });
      catalogListeners.forEach((fn) => fn(list));
    }, 400);
  };
  catalogChannel = supabase
    .channel("public-catalog")
    .on("postgres_changes", { event: "*", schema: "public", table: "menus" }, refresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "products" }, refresh)
    .subscribe();
}

export function useCatalog() {
  const [products, setProducts] = useState<CatalogProduct[]>(() => cachedCatalog() ?? []);
  const [loading, setLoading] = useState(() => cachedCatalog() === null);

  useEffect(() => {
    let active = true;
    const apply = (list: CatalogProduct[]) => {
      if (!active) return;
      setProducts(list);
      setLoading(false);
    };
    fetchCatalog().then(apply);
    catalogListeners.add(apply);
    ensureCatalogChannel();
    return () => {
      active = false;
      catalogListeners.delete(apply);
    };
  }, []);

  return { products, loading };
}

/** Product photo at a given width (only affects photos served by /api/catalog/image). */
export function imageAt(url: string, width: number): string {
  if (!url || !url.startsWith("/api/catalog/image/")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}w=${width}`;
}

export const rupiah = (n: number) => `Rp ${Math.round(Number(n) || 0).toLocaleString("id-ID")}`;
