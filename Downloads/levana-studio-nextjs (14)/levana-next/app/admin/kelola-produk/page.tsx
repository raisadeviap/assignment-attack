"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import AdminLayout from "@/components/admin/AdminLayout";
import { useActiveAdmin, normalizeRoleValue } from "@/components/admin/Sidebar";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "@/lib/escapeLike";
import {
  Plus,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
  ShoppingBag,
  Warehouse,
  BellRing,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  PackagePlus,
  Truck,
  Sparkles,
  Copy,
  Check,
  X,
} from "lucide-react";

type ProductItem = {
  id: string;
  rowNo: string;
  name: string;
  specText: string;
  shadeLabel: string;
  shadeColor: string;
  imageUrl: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  weightGram: number;
  boxDimensions: string;
  careGuide: string;
  isActive: boolean;
  createdAt: string;
};

const SESSION_STORAGE_KEY = "levana_admin_session";

const COURIER_PREFIX_MAP: Record<string, string> = {
  "JNE REG": "JNE",
  "J&T EXPRESS": "JT",
  SICEPAT: "SCP",
  ANTERAJA: "ANT",
  POS: "POS",
};

function generateTrackingCode(courier: string, sku?: string): string {
  const prefix = COURIER_PREFIX_MAP[courier.toUpperCase()] || "LVN";
  const cleanSku = (sku || "PRD")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(-4)
    .toUpperCase();
  const randomDigits = String(Math.floor(10000000 + Math.random() * 90000000));
  return `${prefix}-${cleanSku || "LVN"}-${randomDigits}`;
}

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

function formatIndonesiaDateTime(isoValue?: string | null): string {
  const source = isoValue ? new Date(isoValue) : new Date();
  if (Number.isNaN(source.getTime())) return "-";

  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(source);

  return `${formatted.replace(".", ":")} WIB`;
}

export default function KelolaProdukPage(): React.JSX.Element {
  const router = useRouter();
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

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("stok_terendah");
  const [activeTab, setActiveTab] = useState<
    "Semua" | "Aktif" | "Nonaktif" | "Stok Menipis"
  >("Semua");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [previewItem, setPreviewItem] = useState<ProductItem | null>(null);

  const [stockModalItem, setStockModalItem] = useState<ProductItem | null>(
    null
  );
  const [stockInput, setStockInput] = useState<string>("0");
  const [savingStock, setSavingStock] = useState<boolean>(false);

  const [resiModalItem, setResiModalItem] = useState<ProductItem | null>(null);
  const [resiCourier, setResiCourier] = useState<string>("JNE REG");
  const [resiOrderCode, setResiOrderCode] = useState<string>("");
  const [generatedResi, setGeneratedResi] = useState<string>("");
  const [resiFeedback, setResiFeedback] = useState<string | null>(null);
  const [savingResi, setSavingResi] = useState<boolean>(false);
  const [copiedResi, setCopiedResi] = useState<boolean>(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("menus")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        const mapped: ProductItem[] = data.map((row, idx) => {
          const images = Array.isArray(row.images) ? row.images : [];
          const firstImg =
            row.image_url ||
            (images.length > 0 ? String(images[0]) : "") ||
            "";
          const stockNum = Number(row.stock ?? row.stok ?? 0);
          const priceNum = Number(row.price ?? 0);
          const comparePrice =
            row.compare_at_price !== null &&
            row.compare_at_price !== undefined &&
            Number(row.compare_at_price) > 0
              ? Number(row.compare_at_price)
              : null;

          return {
            id: String(row.id),
            rowNo: String(idx + 1).padStart(2, "0"),
            name: row.name || "Produk Levana",
            specText:
              row.material_spec || row.spec_text || row.description || "-",
            shadeLabel: row.shade_label || row.variant || "",
            shadeColor: row.shade_color || "#800a0a",
            imageUrl: firstImg,
            sku: row.sku ? String(row.sku).trim() : "",
            price: priceNum,
            compareAtPrice: comparePrice,
            stock: stockNum,
            weightGram: Number(row.weight_gram ?? 120),
            boxDimensions: row.box_dimensions
              ? String(row.box_dimensions)
              : "20x15x2",
            careGuide: row.care_guide ? String(row.care_guide) : "-",
            isActive: row.is_active !== false,
            createdAt: row.created_at
              ? String(row.created_at)
              : getJakartaNowIso(),
          };
        });

        setProducts(mapped);
      } else {
        setProducts([]);
      }
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const totalCount = products.length;
  const activeCount = products.filter((p) => p.isActive).length;
  const inactiveCount = products.filter((p) => !p.isActive).length;
  const lowStockItems = products.filter((p) => p.stock > 0 && p.stock < 25);
  const lowStockCount = lowStockItems.length;
  const totalPhysicalStock = products.reduce(
    (sum, p) => sum + Number(p.stock || 0),
    0
  );

  const filteredProducts = products
    .filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.shadeLabel.toLowerCase().includes(q);

      const matchesTab =
        activeTab === "Semua" ||
        (activeTab === "Aktif" && item.isActive) ||
        (activeTab === "Nonaktif" && !item.isActive) ||
        (activeTab === "Stok Menipis" && item.stock > 0 && item.stock < 25);

      return matchesSearch && matchesTab;
    })
    .sort((a, b) => {
      if (sortBy === "stok_terbanyak") return b.stock - a.stock;
      if (sortBy === "harga_tertinggi") return b.price - a.price;
      if (sortBy === "harga_terendah") return a.price - b.price;
      return a.stock - b.stock;
    });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleProducts = filteredProducts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleToggleActive = async (item: ProductItem) => {
    const nextActive = !item.isActive;
    const { error } = await supabase
      .from("menus")
      .update({ is_active: nextActive })
      .eq("id", item.id);

    if (!error) {
      setProducts((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, isActive: nextActive } : p))
      );
    }
  };

  const openStockModal = (item: ProductItem) => {
    setStockModalItem(item);
    setStockInput(String(item.stock));
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalItem) return;
    const nextStock = Math.max(0, Number(stockInput || 0));
    if (Number.isNaN(nextStock)) return;

    setSavingStock(true);
    const { error } = await supabase
      .from("menus")
      .update({ stock: nextStock })
      .eq("id", stockModalItem.id);

    if (!error) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === stockModalItem.id ? { ...p, stock: nextStock } : p
        )
      );
      setStockModalItem(null);
    }
    setSavingStock(false);
  };

  // Resi tidak lagi dibuat dari halaman produk (resi asli diisi di Pesanan → detail).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const openResiModal = (item: ProductItem) => {
    setResiModalItem(item);
    setResiCourier("JNE REG");
    setResiOrderCode("");
    setGeneratedResi(generateTrackingCode("JNE REG", item.sku));
    setResiFeedback(null);
    setCopiedResi(false);
  };

  const handleRegenerateResi = (courierValue: string) => {
    setResiCourier(courierValue);
    setGeneratedResi(generateTrackingCode(courierValue, resiModalItem?.sku));
    setCopiedResi(false);
  };

  const handleCopyResi = async () => {
    if (!generatedResi) return;
    try {
      await navigator.clipboard.writeText(generatedResi);
      setCopiedResi(true);
      setTimeout(() => setCopiedResi(false), 1600);
    } catch {
      setCopiedResi(false);
    }
  };

  const handleApplyResiToOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resiModalItem || !generatedResi.trim()) return;

    setSavingResi(true);
    setResiFeedback(null);

    try {
      const cleanOrder = resiOrderCode.trim();
      if (cleanOrder) {
        const { data: matchedOrders } = await supabase
          .from("orders")
          .select("id, order_code")
          .ilike("order_code", escapeLike(cleanOrder))
          .limit(1);

        if (matchedOrders && matchedOrders.length > 0) {
          const { error: updateOrderError } = await supabase
            .from("orders")
            .update({
              courier: resiCourier,
              courier_name: resiCourier,
              tracking_number: generatedResi.trim(),
              tracking_code: generatedResi.trim(),
              status: "shipped",
              status_subtext: `Resi otomatis ${resiCourier} diterbitkan`,
            })
            .eq("id", matchedOrders[0].id);

          if (updateOrderError) {
            setResiFeedback(
              `Resi ${generatedResi} dibuat, namun gagal update pesanan: ${updateOrderError.message}`
            );
          } else {
            setResiFeedback(
              `Resi ${generatedResi} berhasil diterapkan ke pesanan ${matchedOrders[0].order_code}.`
            );
          }
        } else {
          setResiFeedback(
            `Kode pesanan "${cleanOrder}" tidak ditemukan. Resi otomatis ${generatedResi} siap disalin atau buka halaman /tracking.`
          );
        }
      } else {
        setResiFeedback(
          `Resi otomatis ${generatedResi} (${resiCourier}) berhasil digenerate.`
        );
      }
    } catch {
      setResiFeedback(`Resi otomatis ${generatedResi} berhasil digenerate.`);
    } finally {
      setSavingResi(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!isOwner) return;
    const { error } = await supabase.from("menus").delete().eq("id", id);
    if (!error) {
      setProducts((prev) =>
        prev
          .filter((p) => p.id !== id)
          .map((p, idx) => ({
            ...p,
            rowNo: String(idx + 1).padStart(2, "0"),
          }))
      );
    }
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-md bg-subtle px-2.5 py-1 text-2xs font-semibold tracking-caps text-brand uppercase">
                KATALOG E-COMMERCE
              </span>
              <span className="text-ink-3">/ Koleksi Produk Levana</span>
            </div>
            <h1 className="mt-2 font-serif text-3xl text-ink font-medium">
              Kelola Produk
            </h1>
            <p className="mt-1 text-xs text-ink-2">
              {isOwner
                ? "Tambah, edit detail & harga produk, ubah stok, aktif/nonaktifkan, lihat detail, generate resi otomatis, serta hapus produk secara permanen."
                : "Tambah produk baru, update stok fisik, ubah status aktif/nonaktif, lihat detail produk, dan generate resi otomatis."}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {!isOwner && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-2">
                <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                <span>Staf: Stok, Status &amp; Resi</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => router.push("/admin/kelola-produk/tambah")}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Produk Baru</span>
            </button>
          </div>
        </div>

        {/* 4 Kartu Ringkasan */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                TOTAL PRODUK
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-subtle text-brand">
                <ShoppingBag className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-ink">
              {loading ? "..." : activeCount}{" "}
              <span className="font-sans text-xs font-semibold text-brand">
                Varian SKU Aktif
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                TOTAL STOK FISIK
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <Warehouse className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-ink">
              {loading ? "..." : totalPhysicalStock}{" "}
              <span className="font-sans text-xs font-medium text-ink-2">
                Pcs Siap Jual
              </span>
            </p>
            <p className="mt-1.5 text-xs text-ink-2">
              Gudang Utama Levana Studio
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                STOK MENIPIS
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning-soft text-warning">
                <BellRing className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-ink">
              {loading ? "..." : lowStockCount}{" "}
              <span className="font-sans text-xs font-semibold text-warning">
                Varian SKU
              </span>
            </p>
            <p className="mt-1.5 truncate text-xs text-warning">
              {lowStockItems.length > 0
                ? `${lowStockItems[0].name} (< 25 pcs)`
                : "Stok aman di atas 25 pcs"}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                PRODUK NONAKTIF
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <EyeOff className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-ink">
              {loading ? "..." : inactiveCount}{" "}
              <span className="font-sans text-xs font-medium text-ink-2">
                Varian Arsip
              </span>
            </p>
            <p className="mt-1.5 text-xs font-medium text-success">
              {totalCount > 0
                ? `${Math.round((activeCount / totalCount) * 100)}% Katalog Ditayangkan`
                : "Belum ada produk"}
            </p>
          </div>
        </div>

        {/* Tabs + Search & Sort */}
        <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-5 overflow-x-auto border-b border-line pb-2.5 text-xs">
            {(
              [
                { key: "Semua", label: "Semua Produk", count: totalCount },
                { key: "Aktif", label: "Aktif", count: activeCount },
                { key: "Nonaktif", label: "Nonaktif", count: inactiveCount },
                {
                  key: "Stok Menipis",
                  label: "Stok Menipis",
                  count: lowStockCount,
                },
              ] as const
            ).map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.key);
                    setPage(1);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 pb-1 transition-colors ${
                    active
                      ? "border-b-2 border-brand font-semibold text-brand"
                      : "font-medium text-ink-2 hover:text-ink"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-2xs font-semibold ${
                      t.key === "Stok Menipis"
                        ? "bg-warning-soft text-warning"
                        : active
                        ? "bg-brand-soft text-brand"
                        : "bg-subtle text-ink-2"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            <div className="relative md:col-span-9">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari berdasarkan nama produk atau kode SKU..."
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3 pl-9 text-ink"
              />
            </div>

            <div className="relative md:col-span-3">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-8 pl-3 font-medium text-ink"
              >
                <option value="stok_terendah">Stok Terendah</option>
                <option value="stok_terbanyak">Stok Terbanyak</option>
                {isOwner && (
                  <>
                    <option value="harga_tertinggi">Harga Tertinggi</option>
                    <option value="harga_terendah">Harga Terendah</option>
                  </>
                )}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
            </div>
          </div>
        </section>

        {/* Tabel Kelola Produk */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <th className="px-4 py-3.5">NO.</th>
                  <th className="px-4 py-3.5">PRODUK &amp; FOTO</th>
                  <th className="px-4 py-3.5">KODE SKU</th>
                  {isOwner && <th className="px-4 py-3.5">HARGA</th>}
                  <th className="px-4 py-3.5">STOK &amp; INVENTARIS</th>
                  <th className="px-4 py-3.5">STATUS</th>
                  <th className="px-4 py-3.5 text-right">AKSI</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={isOwner ? 7 : 6}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Memuat katalog produk dari Supabase...
                    </td>
                  </tr>
                ) : visibleProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isOwner ? 7 : 6}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Belum ada produk tersimpan. Klik{" "}
                      <strong>+ Tambah Produk Baru</strong> untuk menambahkan
                      produk ke database.
                    </td>
                  </tr>
                ) : (
                  visibleProducts.map((item) => {
                    const isLow = item.stock > 0 && item.stock < 25;
                    const stockPercent = Math.min(
                      100,
                      Math.max(8, Math.round((item.stock / 160) * 100))
                    );

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-line last:border-0 hover:bg-surface"
                      >
                        <td className="px-4 py-4 align-middle text-xs text-ink-3">
                          {item.rowNo}
                        </td>

                        <td className="px-4 py-4 align-middle">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-subtle">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-2xs font-semibold text-ink-3">
                                  IMG
                                </div>
                              )}
                            </div>

                            <div>
                              <p className="font-semibold text-ink">
                                {item.name}
                              </p>
                              <p className="mt-0.5 text-xs text-ink-2">
                                {item.specText}
                              </p>
                              {item.shadeLabel && (
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-2xs font-semibold tracking-caps uppercase">
                                  <span className="inline-flex items-center gap-1 text-brand">
                                    <span
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{
                                        backgroundColor: item.shadeColor,
                                      }}
                                    />
                                    <span>{item.shadeLabel}</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle whitespace-nowrap">
                          {item.sku ? (
                            <span className="inline-block rounded border border-line bg-surface px-2 py-1 num text-xs font-semibold text-ink-2">
                              {item.sku}
                            </span>
                          ) : (
                            <span className="num text-xs text-ink-3">
                              -
                            </span>
                          )}
                        </td>

                        {isOwner && (
                          <td className="px-4 py-4 align-middle whitespace-nowrap">
                            <p className="font-semibold text-ink">
                              {formatRupiah(item.price)}
                            </p>
                            {item.compareAtPrice && (
                              <p className="text-xs text-ink-3 line-through">
                                {formatRupiah(item.compareAtPrice)}
                              </p>
                            )}
                          </td>
                        )}

                        <td className="px-4 py-4 align-middle whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold ${
                                isLow ? "text-warning" : "text-ink"
                              }`}
                            >
                              {item.stock} pcs
                            </span>
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-warning/25 bg-warning-soft px-2 py-0.5 text-2xs font-semibold text-warning">
                                <AlertTriangle className="h-3 w-3" />
                                <span>Menipis</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-success/25 bg-success-soft px-2 py-0.5 text-2xs font-semibold text-success">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Aman</span>
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-subtle">
                            <div
                              className={`h-full rounded-full ${
                                isLow ? "bg-warning" : "bg-success"
                              }`}
                              style={{ width: `${stockPercent}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(item)}
                              aria-label="Toggle status produk"
                              className={`relative h-5 w-9 rounded-full transition-colors ${
                                item.isActive ? "bg-brand" : "bg-line-strong"
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 h-4 w-4 rounded-full bg-surface transition-transform ${
                                  item.isActive ? "left-4" : "left-0.5"
                                }`}
                              />
                            </button>
                            <span className="text-xs font-semibold text-ink">
                              {item.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 text-ink-2">
                            <button
                              type="button"
                              onClick={() => openStockModal(item)}
                              title="Update stok fisik"
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-2xs font-semibold text-ink hover:bg-subtle"
                            >
                              <PackagePlus className="h-3.5 w-3.5 text-brand" />
                              <span>Stok</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              title="Lihat detail produk"
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-2xs font-semibold text-ink hover:bg-subtle"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detail</span>
                            </button>

                            {isOwner && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/admin/kelola-produk/tambah?id=${encodeURIComponent(
                                        item.id
                                      )}`
                                    )
                                  }
                                  title="Edit detail & harga produk"
                                  className="rounded-lg p-1.5 hover:bg-subtle hover:text-ink"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(item.id)}
                                  title="Hapus produk secara permanen"
                                  className="rounded-lg p-1.5 hover:bg-danger-soft hover:text-danger"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-ink-2">
              <p>
                Menampilkan{" "}
                <strong className="font-semibold text-ink">
                  {filteredProducts.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                </strong>{" "}
                –{" "}
                <strong className="font-semibold text-ink">
                  {Math.min(currentPage * pageSize, filteredProducts.length)}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-ink">
                  {filteredProducts.length}
                </strong>{" "}
                produk ({activeTab})
              </p>

              <label className="inline-flex items-center gap-1.5">
                <span className="text-xs text-ink-2">Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-2.5 font-semibold text-ink"
                >
                  <option value={10}>10 produk</option>
                  <option value={50}>50 produk</option>
                  <option value={100}>100 produk</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`h-7 min-w-[28px] rounded-lg px-2 text-xs ${
                    currentPage === pNum
                      ? "bg-brand font-semibold text-white"
                      : "border border-line bg-surface font-medium text-ink hover:bg-subtle"
                  }`}
                >
                  {pNum}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {stockModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-base font-medium text-ink">
                Update Stok Fisik
              </h2>
              <button
                type="button"
                onClick={() => setStockModalItem(null)}
                className="rounded-lg p-1 text-ink-3 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStock} className="mt-4 space-y-3 text-xs">
              <p className="font-semibold text-ink">
                {stockModalItem.name}
              </p>
              <div>
                <label className="block font-semibold text-ink-2">
                  Jumlah Stok Fisik (Pcs)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={stockInput}
                  onChange={(e) => setStockInput(e.target.value)}
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockModalItem(null)}
                  className="rounded-lg border border-line bg-surface px-3.5 py-2 font-semibold text-ink"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingStock}
                  className="btn-primary btn-sm"
                >
                  {savingStock ? "Menyimpan..." : "Simpan Stok"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resiModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-lg font-medium text-ink">
                  Automate Resi Pengiriman
                </h2>
                <p className="text-xs text-ink-2">
                  {resiModalItem.name} • SKU: {resiModalItem.sku || "-"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResiModalItem(null)}
                className="rounded-lg p-1 text-ink-3 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleApplyResiToOrder}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-ink-2">
                  Pilih Ekspedisi
                </label>
                <select
                  value={resiCourier}
                  onChange={(e) => handleRegenerateResi(e.target.value)}
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                >
                  <option value="JNE REG">JNE REG</option>
                  <option value="J&T EXPRESS">J&amp;T EXPRESS</option>
                  <option value="SICEPAT">SiCepat</option>
                  <option value="ANTERAJA">AnterAja</option>
                  <option value="POS">POS Indonesia</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-ink-2">
                    Nomor Resi Otomatis
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRegenerateResi(resiCourier)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Generate Ulang</span>
                  </button>
                </div>

                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={generatedResi}
                    onChange={(e) => setGeneratedResi(e.target.value)}
                    className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full px-3 num font-semibold text-ink"
                  />
                  <button
                    type="button"
                    onClick={handleCopyResi}
                    className="btn-secondary btn-sm shrink-0"
                  >
                    {copiedResi ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-ink-2">
                  Terapkan ke Kode Pesanan (Opsional)
                </label>
                <input
                  type="text"
                  value={resiOrderCode}
                  onChange={(e) => setResiOrderCode(e.target.value)}
                  placeholder="Contoh: #LVN-102 atau ORD-01"
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                />
              </div>

              {resiFeedback && (
                <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink">
                  {resiFeedback}
                </p>
              )}

              <div className="flex items-center justify-between pt-2">
                <a
                  href="/tracking"
                  className="text-xs font-semibold text-brand underline"
                >
                  Buka Halaman Pelacakan
                </a>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setResiModalItem(null)}
                    className="rounded-lg border border-line bg-surface px-3.5 py-2 font-semibold text-ink"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={savingResi}
                    className="btn-primary btn-sm"
                  >
                    {savingResi ? "Memproses..." : "Terapkan Resi"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
              <div>
                <p className="num text-xs font-semibold text-brand">
                  {previewItem.sku || "TANPA SKU"}
                </p>
                <h2 className="mt-0.5 text-xl font-medium text-ink">
                  {previewItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1 text-ink-3 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              {previewItem.imageUrl && (
                <div className="h-44 w-full overflow-hidden rounded-xl border border-line bg-subtle">
                  <img
                    src={previewItem.imageUrl}
                    alt={previewItem.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-line bg-surface p-3.5">
                <div>
                  <span className="text-2xs font-semibold text-ink-3 uppercase">
                    SPESIFIKASI / BAHAN
                  </span>
                  <p className="mt-0.5 font-semibold text-ink">
                    {previewItem.specText}
                  </p>
                </div>
                <div>
                  <span className="text-2xs font-semibold text-ink-3 uppercase">
                    STOK &amp; STATUS
                  </span>
                  <p className="mt-0.5 font-semibold text-ink">
                    {previewItem.stock} pcs •{" "}
                    {previewItem.isActive ? "Aktif" : "Nonaktif"}
                  </p>
                </div>
                <div>
                  <span className="text-2xs font-semibold text-ink-3 uppercase">
                    BERAT &amp; DIMENSI
                  </span>
                  <p className="mt-0.5 text-ink-2">
                    {previewItem.weightGram} gr ({previewItem.boxDimensions} cm)
                  </p>
                </div>
                <div>
                  <span className="text-2xs font-semibold text-ink-3 uppercase">
                    DIBUAT PADA
                  </span>
                  <p className="mt-0.5 text-ink-2">
                    {formatIndonesiaDateTime(previewItem.createdAt)}
                  </p>
                </div>
              </div>

              <div>
                <span className="text-2xs font-semibold text-ink-3 uppercase">
                  PANDUAN PERAWATAN
                </span>
                <p className="mt-0.5 text-ink-2">{previewItem.careGuide}</p>
              </div>

              {isOwner && (
                <div className="flex items-center justify-between border-t border-line pt-3">
                  <span className="text-xs font-semibold text-ink-2">
                    Harga Jual (Owner)
                  </span>
                  <span className="text-base font-medium text-ink">
                    {formatRupiah(previewItem.price)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}