"use client";
import { uploadProductImage, validateImageFile } from "@/lib/productImageUpload";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminLayout from "@/components/admin/AdminLayout";
import { useActiveAdmin, normalizeRoleValue } from "@/components/admin/Sidebar";
import { supabase } from "@/lib/supabase";
import {
  FileText,
  ImagePlus,
  Boxes,
  Truck,
  Plus,
  Trash2,
  Save,
  Send,
  Star,
} from "lucide-react";

type VariantDraft = {
  id: string;
  variantName: string;
  colorHex: string;
  sku: string;
  price: number;
  stock: number;
  status: string;
};

const SESSION_STORAGE_KEY = "levana_admin_session";

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function getJakartaNowIso(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}.${ms}+07:00`;
}

function FormProdukContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editingId = searchParams.get("id");
  const isEditing = Boolean(editingId);

  const activeAdmin = useActiveAdmin();
  const [storedRole, setStoredRole] = useState<"owner" | "staff" | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { role?: string };
        setStoredRole(normalizeRoleValue(parsed.role));
      }
    } catch {
      setStoredRole(null);
    }
  }, []);

  const effectiveRole: "owner" | "staff" =
    storedRole ?? activeAdmin.role ?? "staff";
  const isOwner = effectiveRole === "owner";

  const [formResetKey, setFormResetKey] = useState(0);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(
    Boolean(editingId)
  );
  const [existingPrice, setExistingPrice] = useState<number>(119000);

  // 1. Informasi Utama Produk
  const [productName, setProductName] = useState("");
  const [colorNameInput, setColorNameInput] = useState("");
  const [materialSpec, setMaterialSpec] = useState("");
  const [shopBadge, setShopBadge] = useState("TERBARU");
  const [toneGroup, setToneGroup] = useState("WARM TONE");
  const [editorialDesc, setEditorialDesc] = useState("");

  // 2. Galeri Foto Produk
  const [photos, setPhotos] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // 3. Varian, SKU & Stok Fisik
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [varNameInput, setVarNameInput] = useState("");
  const [varColorInput, setVarColorInput] = useState("#800a0a");
  const [varSkuInput, setVarSkuInput] = useState("");
  const [varPriceInput, setVarPriceInput] = useState("119000");
  const [varStockInput, setVarStockInput] = useState("25");

  // 4. Logistik & Perawatan Kain
  const [weightGram, setWeightGram] = useState("120");
  const [boxLength, setBoxLength] = useState("20");
  const [boxWidth, setBoxWidth] = useState("15");
  const [boxHeight, setBoxHeight] = useState("2");
  const [careGuide, setCareGuide] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadExistingProduct() {
      if (!editingId) {
        setLoadingInitial(false);
        return;
      }

      setLoadingInitial(true);
      setErrorMsg(null);

      const { data, error } = await supabase
        .from("menus")
        .select("*")
        .eq("id", editingId)
        .single();

      if (!active) return;

      if (error || !data) {
        setErrorMsg("Produk tidak ditemukan di database.");
        setLoadingInitial(false);
        return;
      }

      const rowStock = Number(data.stock ?? data.stok ?? 0);
      const rowPrice = Number(data.price ?? 119000);
      const rowShade = data.shade_label || data.variant || "";
      const rowColor = data.shade_color || "#800a0a";
      const rowSku = data.sku || "";

      const rawName = String(data.name || "");
      const cleanName =
        rowShade && rawName.endsWith(` - ${rowShade}`)
          ? rawName.slice(0, rawName.length - ` - ${rowShade}`.length)
          : rawName;

      setExistingPrice(rowPrice);
      setProductName(cleanName);
      setColorNameInput(rowShade);
      setMaterialSpec(
        data.material_spec && data.material_spec !== "-"
          ? String(data.material_spec)
          : ""
      );
      setShopBadge(String(data.badge_text || "TERBARU"));
      setToneGroup(String(data.tone_category || "WARM TONE"));
      setEditorialDesc(String(data.description || ""));

      const existingPhotos: string[] = Array.isArray(data.images)
        ? data.images.filter((img: unknown) => typeof img === "string" && img)
        : data.image_url
        ? [String(data.image_url)]
        : [];
      setPhotos(existingPhotos.slice(0, 5));

      setVarColorInput(rowColor);
      setVarPriceInput(String(rowPrice || 119000));
      setVarStockInput(String(rowStock));

      if (rowShade || rowSku) {
        setVariants([
          {
            id: String(data.id),
            variantName: rowShade || "Varian Utama",
            colorHex: rowColor,
            sku: rowSku,
            price: rowPrice,
            stock: rowStock,
            status: rowStock > 0 ? "Siap Jual" : "Habis",
          },
        ]);
      } else {
        setVariants([]);
      }

      setWeightGram(String(Number(data.weight_gram ?? 120)));
      if (typeof data.box_dimensions === "string") {
        const [p, l, t] = data.box_dimensions.split("x");
        if (p !== undefined) setBoxLength(p);
        if (l !== undefined) setBoxWidth(l);
        if (t !== undefined) setBoxHeight(t);
      }
      setCareGuide(String(data.care_guide || ""));
      setLoadingInitial(false);
    }

    loadExistingProduct();
    return () => {
      active = false;
    };
  }, [editingId]);

  const resetAllForm = () => {
    setProductName("");
    setColorNameInput("");
    setMaterialSpec("");
    setShopBadge("TERBARU");
    setToneGroup("WARM TONE");
    setEditorialDesc("");
    setPhotos([]);
    setVariants([]);
    setVarNameInput("");
    setVarColorInput("#800a0a");
    setVarSkuInput("");
    setVarPriceInput("119000");
    setVarStockInput("25");
    setWeightGram("120");
    setBoxLength("20");
    setBoxWidth("15");
    setBoxHeight("2");
    setCareGuide("");
    setErrorMsg(null);
    setFormResetKey((k) => k + 1);
  };

  const [uploadingPhotos, setUploadingPhotos] = useState(0);

  // Photos are resized in the browser and uploaded to Supabase Storage;
  // the product row only keeps the URL (see lib/productImageUpload.ts).
  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList) return;
    const remainingSlots = Math.max(0, 5 - photos.length - uploadingPhotos);
    const all = Array.from(fileList);
    const rejected = all.find((file) => validateImageFile(file));
    if (rejected) setErrorMsg(`${rejected.name}: ${validateImageFile(rejected)}`);
    const filesToRead = all.filter((file) => !validateImageFile(file)).slice(0, remainingSlots);

    filesToRead.forEach(async (file) => {
      setUploadingPhotos((n) => n + 1);
      try {
        const url = await uploadProductImage(file);
        setPhotos((prev) => (prev.length < 5 ? [...prev, url] : prev));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Gagal memproses foto.");
      } finally {
        setUploadingPhotos((n) => n - 1);
      }
    });
  };

  const handleSetPrimaryPhoto = (index: number) => {
    if (index <= 0 || index >= photos.length) return;
    setPhotos((prev) => {
      const chosen = prev[index];
      const others = prev.filter((_, i) => i !== index);
      return [chosen, ...others];
    });
  };

  const handleAddVariantRow = () => {
    const label = varNameInput.trim() || colorNameInput.trim();
    if (!label || !varSkuInput.trim()) return;
    const priceNum = isOwner
      ? Number(varPriceInput || 119000)
      : existingPrice || 119000;
    const stockNum = Number(varStockInput || 0);

    setVariants((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${prev.length + 1}`,
        variantName: label,
        colorHex: varColorInput,
        sku: varSkuInput.trim().toUpperCase(),
        price: Number.isNaN(priceNum) ? 119000 : priceNum,
        stock: Number.isNaN(stockNum) ? 0 : stockNum,
        status: stockNum > 0 ? "Siap Jual" : "Habis",
      },
    ]);

    setVarNameInput("");
    setVarSkuInput("");
    if (isOwner) setVarPriceInput("119000");
    setVarStockInput("25");
  };

  const handleRemoveVariant = (id: string) => {
    setVariants((prev) => prev.filter((v) => v.id !== id));
  };

  const handleSaveOrPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) {
      setErrorMsg("Judul produk wajib diisi.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const createdAtWib = getJakartaNowIso();
      const baseColorLabel = colorNameInput.trim();
      const sharedPayload = {
        material_spec: materialSpec.trim() || "Modal Viscose (100% viscose) by AirTechnology",
        description: editorialDesc.trim(),
        images: photos,
        image_url: photos[0] || "",
        weight_gram: Number(weightGram || 0),
        box_dimensions: `${boxLength || 0}x${boxWidth || 0}x${boxHeight || 0}`,
        care_guide: careGuide.trim(),
      };

      const withShopFields = (base: Record<string, unknown>) => ({
        ...base,
        badge_text: shopBadge,
        tone_category: toneGroup,
      });

      if (isEditing && editingId) {
        const primaryVariant = variants[0];
        const activeShade =
          primaryVariant?.variantName || baseColorLabel || "";
        const activeColor = primaryVariant?.colorHex || varColorInput;
        const activeSku =
          primaryVariant?.sku || `LVN-${Date.now().toString().slice(-4)}`;
        const activePrice = isOwner
          ? primaryVariant?.price ??
            Number(varPriceInput || existingPrice || 119000)
          : existingPrice;
        const activeStock = primaryVariant?.stock ?? Number(varStockInput || 0);

        const updatedName = activeShade
          ? `${productName.trim()} - ${activeShade}`
          : productName.trim();

        const baseUpdate = {
          ...sharedPayload,
          name: updatedName,
          shade_label: activeShade,
          shade_color: activeColor,
          sku: activeSku,
          price: activePrice,
          stock: activeStock,
        };

        let { error: updateError } = await supabase
          .from("menus")
          .update(withShopFields(baseUpdate))
          .eq("id", editingId);

        if (updateError) {
          const fallbackRes = await supabase
            .from("menus")
            .update(baseUpdate)
            .eq("id", editingId);
          updateError = fallbackRes.error;
        }

        if (updateError) {
          setErrorMsg(updateError.message);
          setSubmitting(false);
          return;
        }

        if (variants.length > 1) {
          const extraRows = variants.slice(1).map((v) =>
            withShopFields({
              ...sharedPayload,
              name: `${productName.trim()} - ${v.variantName}`,
              shade_label: v.variantName,
              shade_color: v.colorHex,
              sku: v.sku,
              price: isOwner ? v.price : existingPrice,
              stock: v.stock,
              is_active: true,
              created_at: createdAtWib,
            })
          );

          const { error: insertExtraError } = await supabase
            .from("menus")
            .insert(extraRows);

          if (insertExtraError) {
            setErrorMsg(insertExtraError.message);
            setSubmitting(false);
            return;
          }
        }

        setSubmitting(false);
        router.push("/admin/kelola-produk");
        router.refresh();
        return;
      }

      const defaultPrice = isOwner ? Number(varPriceInput || 119000) : 119000;

      const rowsToInsert =
        variants.length > 0
          ? variants.map((v) =>
              withShopFields({
                ...sharedPayload,
                name: `${productName.trim()} - ${v.variantName}`,
                shade_label: v.variantName || baseColorLabel,
                shade_color: v.colorHex,
                sku: v.sku,
                price: isOwner ? v.price : defaultPrice,
                stock: v.stock,
                is_active: true,
                created_at: createdAtWib,
              })
            )
          : [
              withShopFields({
                ...sharedPayload,
                name: baseColorLabel
                  ? `${productName.trim()} - ${baseColorLabel}`
                  : productName.trim(),
                shade_label: baseColorLabel,
                shade_color: varColorInput,
                sku: `LVN-${Date.now().toString().slice(-4)}`,
                price: defaultPrice,
                stock: Number(varStockInput || 0),
                is_active: true,
                created_at: createdAtWib,
              }),
            ];

      let { error } = await supabase.from("menus").insert(rowsToInsert);

      if (error) {
        const plainRows = rowsToInsert.map((r) => {
          const { badge_text: _b, tone_category: _t, ...rest } = r;
          return rest;
        });
        const retry = await supabase.from("menus").insert(plainRows);
        error = retry.error;
      }

      if (error) {
        setErrorMsg(error.message);
        setSubmitting(false);
        return;
      }

      resetAllForm();
      setSubmitting(false);
      router.push("/admin/kelola-produk");
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan saat menyimpan data ke Supabase.");
      setSubmitting(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="mx-auto max-w-5xl py-12 text-center text-xs text-ink-2">
        Memuat data produk...
      </div>
    );
  }

  return (
    <form
      key={formResetKey}
      onSubmit={handleSaveOrPublish}
      className="mx-auto max-w-5xl space-y-5 pb-10"
    >
      <div>
        <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
          PRODUK /{" "}
          <span className="text-brand">
            {isEditing ? "EDIT PRODUK" : "TAMBAH PRODUK BARU"}
          </span>
        </p>
        <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
          {isEditing ? "Edit Produk" : "Tambah Produk Baru"}
        </h1>
        <p className="mt-1 text-xs text-ink-2">
          {isOwner
            ? isEditing
              ? "Ubah detail & harga produk yang diperlukan lalu klik Simpan Perubahan."
              : "Lengkapi detail katalog, galeri foto editorial, variasi SKU & stok inventaris, serta parameter pengiriman."
            : "Tambahkan produk baru dan atur stok fisik. Perubahan harga produk hanya dapat dilakukan oleh Owner."}
        </p>
      </div>

      {/* 1. Informasi Utama Produk */}
      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-brand" />
            <h2 className="text-base font-medium text-ink">
              Informasi Utama Produk
            </h2>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-ink">
              JUDUL PRODUK <span className="text-brand">*</span>
            </label>
            <span className="text-2xs font-medium text-ink-3">
              {productName.length} / 100 KARAKTER
            </span>
          </div>
          <input
            type="text"
            required
            maxLength={100}
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder="Contoh: Mini Pashmina Sage Lembut"
            className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1.5 w-full px-3.5 text-ink"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="product-desc" className="font-semibold text-ink">
              DESKRIPSI PRODUK
            </label>
            <span className="text-2xs font-medium text-ink-3">
              {editorialDesc.length} / 600 KARAKTER
            </span>
          </div>
          <textarea
            id="product-desc"
            rows={6}
            maxLength={600}
            value={editorialDesc}
            onChange={(e) => setEditorialDesc(e.target.value)}
            placeholder="Ceritakan warna, bahan, dan kapan produk ini paling pas dipakai. Teks ini tampil di halaman produk."
            className="input mt-1.5 min-h-36 resize-y text-sm"
          />
        </div>
      </section>

      {/* 2. Galeri Foto Produk */}
      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-brand" />
            <h2 className="text-base font-medium text-ink">
              Galeri Foto Produk
            </h2>
          </div>
          <span className="rounded-md bg-subtle px-2.5 py-1 text-xs font-semibold text-brand">
            {uploadingPhotos > 0 ? `Mengunggah ${uploadingPhotos} foto…` : `${photos.length} / 5 Foto Terpasang`}
          </span>
        </div>

        <p className="text-xs text-ink-2">
          Unggah hingga 5 foto editorial beresolusi tinggi (Format PNG, JPG,
          WEBP; maks 5MB per file).
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? "border-brand bg-brand-soft"
              : "border-line bg-surface hover:border-brand"
          }`}
        >
          <ImagePlus className="h-6 w-6 text-brand" />
          <p className="mt-2 text-xs font-semibold text-ink">
            Tarik &amp; lepas file foto editorial ke sini
          </p>
          <p className="mt-0.5 text-xs text-ink-2">
            atau{" "}
            <span className="font-semibold text-brand underline">
              jelajahi penyimpanan komputer
            </span>
          </p>
          <p className="mt-1 text-2xs text-ink-3">
            Rasio gambar yang disarankan 3:4 dengan pencahayaan soft studio
            lookbook
          </p>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
        </label>

        {photos.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {photos.map((src, idx) => (
              <div
                key={idx}
                className="group relative overflow-hidden rounded-xl border border-line bg-surface"
              >
                <div className="relative aspect-[3/4] w-full">
                  <img
                    src={src}
                    alt={`Foto ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute top-2 left-2 rounded bg-brand px-2 py-0.5 text-2xs font-semibold text-white">
                      Sampul Utama
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-2 right-2 rounded-md bg-surface/90 p-1 text-danger shadow hover:bg-surface"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSetPrimaryPhoto(idx)}
                    className="flex w-full items-center justify-center gap-1 border-t border-line bg-surface py-1.5 text-2xs font-semibold text-ink-2 hover:bg-subtle hover:text-brand"
                  >
                    <Star className="h-3 w-3" />
                    <span>Jadikan Utama</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Varian, SKU & Stok Fisik */}
      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-brand" />
            <h2 className="text-base font-medium text-ink">
              Varian, SKU &amp; Stok Fisik
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="color"
            value={varColorInput}
            onChange={(e) => setVarColorInput(e.target.value)}
            title="Pilih warna varian"
            className="h-9 w-full rounded-lg border border-line bg-surface p-1 sm:col-span-1"
          />
          <input
            type="text"
            value={varNameInput}
            onChange={(e) => setVarNameInput(e.target.value)}
            placeholder="Nama varian / warna (cth: Burgundy Velvet)"
            className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3 sm:col-span-4"
          />
          <input
            type="text"
            value={varSkuInput}
            onChange={(e) => setVarSkuInput(e.target.value)}
            placeholder="Kode SKU (cth: LS-MPS-BRG-01)"
            className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3 num sm:col-span-3"
          />
          {isOwner && (
            <input
              type="number"
              min={0}
              value={varPriceInput}
              onChange={(e) => setVarPriceInput(e.target.value)}
              placeholder="Harga (Rp)"
              className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3 sm:col-span-2"
            />
          )}
          <div
            className={`flex gap-1.5 ${
              isOwner ? "sm:col-span-2" : "sm:col-span-4"
            }`}
          >
            <input
              type="number"
              min={0}
              value={varStockInput}
              onChange={(e) => setVarStockInput(e.target.value)}
              placeholder="Stok"
              className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full px-2.5"
            />
            <button
              type="button"
              onClick={handleAddVariantRow}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand px-2.5 py-2 text-xs font-semibold text-brand hover:bg-brand-soft"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                <th className="py-2.5 pr-3">VARIAN / WARNA</th>
                <th className="px-3 py-2.5">KODE SKU</th>
                {isOwner && <th className="px-3 py-2.5">HARGA JUAL</th>}
                <th className="px-3 py-2.5">STOK FISIK</th>
                <th className="px-3 py-2.5">STATUS</th>
                <th className="py-2.5 pl-3 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody>
              {variants.length === 0 ? (
                <tr>
                  <td
                    colSpan={isOwner ? 6 : 5}
                    className="py-6 text-center text-xs text-ink-3"
                  >
                    Belum ada varian ditambahkan. Isi baris di atas lalu klik{" "}
                    <strong>+ Tambah</strong>.
                  </td>
                </tr>
              ) : (
                variants.map((v) => (
                  <tr key={v.id} className="border-b border-line">
                    <td className="py-3 pr-3 font-semibold text-ink">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: v.colorHex }}
                        />
                        <span>{v.variantName}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 num text-xs text-ink-2">
                      {v.sku}
                    </td>
                    {isOwner && (
                      <td className="px-3 py-3 font-semibold text-ink">
                        {formatRupiah(v.price)}
                      </td>
                    )}
                    <td className="px-3 py-3 font-semibold text-ink">
                      {v.stock} pcs
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded bg-success-soft px-2 py-0.5 text-2xs font-semibold text-success">
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(v.id)}
                        className="rounded p-1 text-ink-2 hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Logistik & Perawatan Kain */}
      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-brand" />
            <h2 className="text-base font-medium text-ink">
              Logistik &amp; Perawatan Kain
            </h2>
          </div>
          <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
            KALKULASI EKSPEDISI
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink">
              BERAT SATUAN KEMASAN <span className="text-brand">*</span>
            </label>
            <div className="mt-1.5 flex items-center rounded-lg border border-line bg-surface px-3 py-2">
              <input
                type="number"
                min={0}
                value={weightGram}
                onChange={(e) => setWeightGram(e.target.value)}
                className="w-full bg-transparent text-xs text-ink outline-none"
              />
              <span className="text-xs text-ink-3">gram</span>
            </div>
            <p className="mt-1 text-2xs text-ink-3">
              Digunakan untuk kalkulasi berat pengiriman ekspedisi.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              DIMENSI BOX PAKET (P × L × T)
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-2.5 py-2">
                <input
                  type="number"
                  min={0}
                  value={boxLength}
                  onChange={(e) => setBoxLength(e.target.value)}
                  className="w-full bg-transparent text-xs text-ink outline-none"
                />
                <span className="text-2xs text-ink-3">cm</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-2.5 py-2">
                <input
                  type="number"
                  min={0}
                  value={boxWidth}
                  onChange={(e) => setBoxWidth(e.target.value)}
                  className="w-full bg-transparent text-xs text-ink outline-none"
                />
                <span className="text-2xs text-ink-3">cm</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-2.5 py-2">
                <input
                  type="number"
                  min={0}
                  value={boxHeight}
                  onChange={(e) => setBoxHeight(e.target.value)}
                  className="w-full bg-transparent text-xs text-ink outline-none"
                />
                <span className="text-2xs text-ink-3">cm</span>
              </div>
            </div>
            <p className="mt-1 text-2xs text-ink-3">
              Ukuran kemasan box / envelope produk
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink">
            PANDUAN PERAWATAN (TERCETAK DI TAG &amp; HALAMAN PRODUK)
          </label>
          <textarea
            rows={3}
            value={careGuide}
            onChange={(e) => setCareGuide(e.target.value)}
            placeholder="Contoh: Cuci lembut dengan tangan menggunakan detergen cair ringan..."
            className="py-2.5 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1.5 w-full p-3.5 text-ink"
          />
        </div>
      </section>

      {errorMsg && (
        <p className="rounded-lg bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-line pt-4">
        <button
          type="button"
          onClick={() => {
            resetAllForm();
            router.push("/admin/kelola-produk");
          }}
          className="text-xs font-medium text-ink-2 underline hover:text-ink"
        >
          Batal &amp; Kembali ke Daftar Produk
        </button>

        <button
          type="submit"
          disabled={submitting || uploadingPhotos > 0}
          className="btn-primary"
        >
          {isEditing ? (
            <Save className="h-3.5 w-3.5" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span>
            {submitting
              ? isEditing
                ? "Menyimpan..."
                : "Menerbitkan..."
              : isEditing
              ? "Simpan Perubahan"
              : "Terbitkan Produk"}
          </span>
        </button>
      </div>
    </form>
  );
}

export default function TambahProdukBaruPage() {
  return (
    <AdminLayout>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl py-12 text-center text-xs text-ink-2">
            Memuat halaman produk...
          </div>
        }
      >
        <FormProdukContent />
      </Suspense>
    </AdminLayout>
  );
}