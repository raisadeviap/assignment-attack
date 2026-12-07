import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// GET /api/catalog/image/<productId>/<n>?w=800
// Serves photo n of a product whose photos are stored inline as base64 (old admin uploads):
// decoded once, resized to WebP with sharp, kept in memory, and cached by the browser forever
// (the catalogue adds ?v=<hash> to the URL, so a changed photo gets a new URL).

type Img = { body: Buffer; type: string };
const cache = new Map<string, Img>();
const MAX_CACHE = 80;
const rowInflight = new Map<string, Promise<string[]>>();

async function photosOf(id: string): Promise<string[]> {
  const pending = rowInflight.get(id);
  if (pending) return pending;
  const job = (async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    for (const table of ["menus", "products"]) {
      const { data, error } = await db.from(table).select("images, image_url").eq("id", id).maybeSingle();
      if (error || !data) continue;
      let imgs: unknown = data.images;
      if (typeof imgs === "string") {
        try {
          imgs = JSON.parse(imgs);
        } catch {
          imgs = [imgs];
        }
      }
      const list = Array.isArray(imgs) ? imgs.map(String).filter(Boolean) : [];
      if (!list.length && data.image_url) list.push(String(data.image_url));
      return list;
    }
    return [];
  })();
  rowInflight.set(id, job);
  try {
    return await job;
  } finally {
    rowInflight.delete(id);
  }
}

async function resize(buf: Buffer, width: number): Promise<Img> {
  try {
    const sharp = (await import("sharp")).default;
    const body = await sharp(buf).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    return { body, type: "image/webp" };
  } catch {
    return { body: buf, type: "image/jpeg" }; // sharp unavailable: send the original
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; index: string }> }) {
  const { id, index } = await ctx.params;
  const n = Math.max(0, Number(index) || 0);
  const w = Math.min(1600, Math.max(200, Number(req.nextUrl.searchParams.get("w")) || 1200));
  const key = `${id}:${n}:${w}:${req.nextUrl.searchParams.get("v") || ""}`;

  let img = cache.get(key);
  if (!img) {
    const src = (await photosOf(id))[n];
    if (!src) return new NextResponse("Not found", { status: 404 });
    if (!src.startsWith("data:")) return NextResponse.redirect(new URL(src, req.url), 308);
    const m = src.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
    if (!m) return new NextResponse("Bad image", { status: 422 });
    const raw = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]));
    img = await resize(raw, w);
    cache.set(key, img);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
  }
  return new NextResponse(new Uint8Array(img.body), {
    headers: { "Content-Type": img.type, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
