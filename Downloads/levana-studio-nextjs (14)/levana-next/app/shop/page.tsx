"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SearchX } from "lucide-react";
import PublicLayout from "@/components/public/PublicLayout";
import { CatalogCard } from "@/components/public/ProductCard";
import { Breadcrumb, EmptyState, useDebounced } from "@/components/public/ui";
import { useCatalog } from "@/lib/public/catalog";

type Sort = "recommended" | "price_asc" | "price_desc" | "newest";

function ShopPageInner(): React.JSX.Element {
  const router = useRouter();
  const params = useSearchParams();
  const { products, loading } = useCatalog();
  const [search, setSearch] = useState(params?.get("q") || "");
  const sort = (params?.get("sort") || "recommended") as Sort;
  const q = useDebounced(search);

  // keep the search box in sync with ?q= (e.g. header search)
  useEffect(() => { setSearch(params?.get("q") || ""); }, [params]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params?.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/shop${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  useEffect(() => {
    if ((params?.get("q") || "") !== q) setParam("q", q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = products.filter((p) => {
      if (!needle) return true;
      return [p.name, p.color, p.description, p.category].some((t) => t.toLowerCase().includes(needle));
    });
    if (sort === "price_asc") list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "price_desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sort === "newest") list = [...list].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return list;
  }, [products, q, sort]);

  return (
    <div className="container-page pt-4 pb-14">
      <Breadcrumb home={false} items={[{ label: "Beranda", href: "/" }, { label: "Belanja" }]} />

      <div className="card mt-6 flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-[480px]">
          <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-ink-2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari varian warna (contoh: Burgundy, Mawar, Sage)…"
            className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full border-ink-2/50 pr-4 pl-11"
            aria-label="Cari produk"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={sort} onChange={(e) => setParam("sort", e.target.value === "recommended" ? "" : e.target.value)} className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3 text-ink" aria-label="Urutkan">
            <option value="recommended">Rekomendasi</option>
            <option value="price_asc">Harga Terendah</option>
            <option value="price_desc">Harga Tertinggi</option>
            <option value="newest">Terbaru</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[236/450] animate-pulse rounded-xl bg-subtle" />)}
        </div>
      ) : items.length ? (
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => <CatalogCard key={item.id} item={item} />)}
        </div>
      ) : (
        <EmptyState
          icon={SearchX}
          title={products.length ? "Warna tidak ditemukan" : "Belum ada produk"}
          text={products.length ? "Coba kata kunci lain atau tampilkan semua warna." : "Produk yang diaktifkan di menu Kelola Produk akan muncul di sini."}
          action={products.length ? <button className="btn-secondary" onClick={() => { setSearch(""); router.replace("/shop"); }}>Tampilkan Semua</button> : undefined}
        />
      )}
    </div>
  );
}

export default function ShopPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <Suspense fallback={null}>
        <ShopPageInner />
      </Suspense>
    </PublicLayout>
  );
}
