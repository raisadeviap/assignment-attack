import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

// Public product catalogue for the website (Beranda, Belanja, Detail Produk, Style AI).
//   GET /api/catalog            -> all active products
//   GET /api/catalog?id=<id>    -> one active product
//   GET /api/catalog?fresh=1    -> skip the short server cache (used after realtime updates)
//
// • Runs on the server with SUPABASE_SERVICE_ROLE_KEY, so guests see products even when
//   RLS on `menus` only allows logged-in users. The key never reaches the browser.
// • Photos stored inside the row as base64 (old admin uploads) are NOT sent in the JSON.
//   They are replaced by /api/catalog/image/<id>/<n> links, which serve a resized, cached
//   image. This keeps the catalogue response a few KB instead of tens of MB.

const CACHE_MS = 30_000;
let cache: { at: number; body: unknown } | null = null;

function isActive(row: Record<string, unknown>): boolean {
  if (typeof row.is_active === "boolean") return row.is_active;
  const st = String(row.status || "active").toLowerCase();
  return st !== "nonaktif" && st !== "inactive" && st !== "draft";
}

function imageList(row: Record<string, unknown>): string[] {
  let imgs: unknown = row.images;
  if (typeof imgs === "string") {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = imgs ? [imgs] : [];
    }
  }
  const list = Array.isArray(imgs) ? imgs.map(String).filter(Boolean) : [];
  if (!list.length && row.image_url) list.push(String(row.image_url));
  return list;
}

/** Replace inline base64 photos by short URLs to the image endpoint. */
function slimRow(row: Record<string, unknown>): Record<string, unknown> {
  const list = imageList(row);
  const id = encodeURIComponent(String(row.id));
  const urls = list.map((src, i) => {
    if (!src.startsWith("data:")) return src;
    const v = createHash("sha1").update(src.slice(0, 2048)).update(String(src.length)).digest("hex").slice(0, 10);
    return `/api/catalog/image/${id}/${i}?v=${v}`;
  });
  const out: Record<string, unknown> = { ...row, images: urls, image_url: urls[0] || "" };
  return out;
}

export async function GET(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi (.env.local)" }, { status: 500 });
  }
  const id = req.nextUrl.searchParams.get("id");
  const fresh = req.nextUrl.searchParams.has("fresh");

  if (!id && !fresh && cache && Date.now() - cache.at < CACHE_MS) {
    return NextResponse.json(cache.body, { headers: { "Cache-Control": "no-store", "X-Catalog-Cache": "hit" } });
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const table of ["menus", "products"]) {
    const query = id ? db.from(table).select("*").eq("id", id) : db.from(table).select("*");
    const { data, error } = await query;
    if (error) {
      if (table === "products") return NextResponse.json({ error: error.message, rows: [] }, { status: 502 });
      continue;
    }
    const rows = (data || []).filter((r) => isActive(r as Record<string, unknown>)).map((r) => slimRow(r as Record<string, unknown>));
    if (rows.length || table === "products") {
      const body = { rows, source: table };
      if (!id) cache = { at: Date.now(), body };
      return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    }
  }
  return NextResponse.json({ rows: [] });
}
