// Product photo upload for the admin.
// 1. Resize in the browser (max 1600px, WebP ~82%) — a 4 MB phone photo becomes ~150–250 KB.
// 2. Upload to Supabase Storage (bucket `product-images`) and return the public URL,
//    so the `menus` row only stores a short link instead of the whole photo.
// If the bucket does not exist yet, the (already small) photo is returned as a data URL
// so saving still works — see README "Foto produk" to create the bucket.

import { supabase } from "@/lib/supabase";

export const PRODUCT_IMAGE_BUCKET = "product-images";
const MAX_SIDE = 1600;
const QUALITY = 0.82;

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(file: Blob): Promise<Blob> {
  const bmp = await loadBitmap(file);
  const w0 = "naturalWidth" in bmp ? bmp.naturalWidth : bmp.width;
  const h0 = "naturalHeight" in bmp ? bmp.naturalHeight : bmp.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const w = Math.round(w0 * scale);
  const h = Math.round(h0 * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  const webp = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", QUALITY));
  if (webp && webp.type === "image/webp") return webp;
  const jpg = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", QUALITY));
  return jpg || file;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Reject anything that is not a normal photo (SVG/HTML can carry scripts) or is too big. */
export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return "Format foto harus JPG, PNG, atau WEBP.";
  if (file.size > MAX_IMAGE_BYTES) return "Ukuran foto maksimal 5 MB.";
  return null;
}

/** Resize + upload one photo. Returns a public URL (or a small data URL if Storage is unavailable). */
export async function uploadProductImage(file: File): Promise<string> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);
  const small = await compressImage(file);
  const ext = small.type === "image/webp" ? "webp" : "jpg";
  const path = `menus/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).upload(path, small, {
    contentType: small.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    console.warn(`[Levana] Upload ke Storage gagal (${error.message}). Foto disimpan versi kecil di database. Buat bucket "${PRODUCT_IMAGE_BUCKET}" — lihat README.`);
    return blobToDataUrl(small);
  }
  return supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
