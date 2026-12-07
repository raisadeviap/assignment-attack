// Move product photos that are stored inside the database (base64 in menus.images / image_url)
// to Supabase Storage, and keep only the public URL in the row.
//
//   npm run migrate:images -- --dry-run   # show what would change, change nothing
//   npm run migrate:images                # do it
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
// Safe to run more than once: rows that only contain URLs are skipped.

import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const DRY = process.argv.includes("--dry-run");
const BUCKET = "product-images";
const TABLES = ["menus", "products"];

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
}
loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus ada di .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

let sharp = null;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.log("ℹ sharp tidak tersedia: foto diunggah tanpa dikecilkan.");
}

async function ensureBucket() {
  const { data } = await db.storage.getBucket(BUCKET);
  if (data) return;
  if (DRY) return console.log(`• (dry-run) bucket "${BUCKET}" akan dibuat (public)`);
  const { error } = await db.storage.createBucket(BUCKET, { public: true });
  if (error) throw new Error(`Gagal membuat bucket: ${error.message}`);
  console.log(`✔ Bucket "${BUCKET}" dibuat (public)`);
}

function listOf(row) {
  let imgs = row.images;
  if (typeof imgs === "string") {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = imgs ? [imgs] : [];
    }
  }
  return Array.isArray(imgs) ? imgs.map(String).filter(Boolean) : [];
}

async function toStorage(dataUrl, table, id, i) {
  const m = dataUrl.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
  if (!m) return dataUrl;
  let buf = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]));
  let type = m[1] || "image/jpeg";
  let ext = (type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  if (sharp) {
    try {
      buf = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      type = "image/webp";
      ext = "webp";
    } catch (err) {
      console.log(`  ⚠ ${table}/${id} foto ${i}: tidak bisa dikecilkan (${err.message}), diunggah apa adanya`);
    }
  }
  const path = `${table}/${id}/${i}-${Date.now()}.${ext}`;
  if (DRY) return `(dry-run) ${BUCKET}/${path} · ${(buf.length / 1024).toFixed(0)} KB`;
  const { error } = await db.storage.from(BUCKET).upload(path, buf, { contentType: type, cacheControl: "31536000", upsert: true });
  if (error) throw new Error(`upload ${path}: ${error.message}`);
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

await ensureBucket();
let moved = 0;
let savedBytes = 0;
for (const table of TABLES) {
  const { data: ids, error } = await db.from(table).select("id");
  if (error) {
    console.log(`• Lewati tabel ${table}: ${error.message}`);
    continue;
  }
  console.log(`\n▸ ${table}: ${ids.length} baris`);
  for (const { id } of ids) {
    // one row at a time: rows with inline photos can be large
    const { data: row } = await db.from(table).select("id, images, image_url").eq("id", id).maybeSingle();
    if (!row) continue;
    const list = listOf(row);
    const hasInline = list.some((s) => s.startsWith("data:")) || String(row.image_url || "").startsWith("data:");
    if (!hasInline) continue;
    const before = JSON.stringify(row).length;
    const urls = [];
    for (let i = 0; i < list.length; i++) urls.push(list[i].startsWith("data:") ? await toStorage(list[i], table, id, i) : list[i]);
    let cover = row.image_url || "";
    if (String(cover).startsWith("data:")) cover = list.indexOf(cover) >= 0 ? urls[list.indexOf(cover)] : await toStorage(cover, table, id, "cover");
    if (!urls.length && cover) urls.push(cover);
    console.log(`  ${id}: ${list.length} foto, ${(before / 1e6).toFixed(1)} MB di database → ${urls.map((u) => u.slice(-60)).join(", ")}`);
    savedBytes += before;
    moved++;
    if (!DRY) {
      const { error: upErr } = await db.from(table).update({ images: urls, image_url: urls[0] || cover }).eq("id", id);
      if (upErr) console.log(`  ✖ gagal update ${id}: ${upErr.message}`);
    }
  }
}
console.log(`\n${DRY ? "(dry-run) " : ""}Selesai: ${moved} produk, ±${(savedBytes / 1e6).toFixed(1)} MB foto dipindah dari database ke Storage.`);
