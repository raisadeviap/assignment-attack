"use client";
// ProductCard — the single product tile of the design system.
// Image tile + text below (no boxed card), one badge max, price in tabular numbers.

import Link from "next/link";
import { Heart } from "lucide-react";
import clsx from "clsx";
import { imageAt, rupiah, type CatalogProduct } from "@/lib/public/catalog";
import { usePublicSession } from "@/lib/public/session";

export const productHref = (p: CatalogProduct) => `/product/${encodeURIComponent(p.id)}`;

export function WishButton({ product, className }: { product: CatalogProduct; className?: string }) {
  const { isWishlisted, toggleWishlist } = usePublicSession();
  const on = isWishlisted(product.id);
  return (
    <button
      onClick={() => toggleWishlist(product.id)}
      className={clsx("flex size-9 items-center justify-center rounded-full bg-surface/95 text-ink transition-colors hover:text-brand", className)}
      aria-label={on ? "Hapus dari wishlist" : "Simpan ke wishlist"}
      aria-pressed={on}
    >
      <Heart size={16} strokeWidth={1.75} className={on ? "fill-brand text-brand" : ""} />
    </button>
  );
}

function stockNote(stock: number) {
  if (stock <= 0) return <span className="text-xs text-ink-3">Stok habis</span>;
  if (stock <= 25) return <span className="text-xs text-warning">Sisa {stock}</span>;
  return null;
}

export function ProductCard({ item, showDescription = false }: { item: CatalogProduct; showDescription?: boolean }) {
  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-subtle">
        <Link href={productHref(item)} aria-label={`Mini Pashmina ${item.color}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageAt(item.imageUrl, 800)} alt={`Mini Pashmina ${item.color}`} loading="lazy" decoding="async" className="size-full object-cover" />
        </Link>
        {item.badge && <span className="badge absolute top-3 left-3 bg-surface/95 text-ink">{item.badge}</span>}
        <WishButton product={item} className="absolute top-3 right-3" />
      </div>
      <div className="mt-3.5 flex flex-1 flex-col">
        <p className="text-xs text-ink-3">Mini Pashmina · {item.material}</p>
        <Link href={productHref(item)} className="mt-1 flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: item.colorHex }} aria-hidden="true" />
          <h3 className="text-base font-medium text-ink">{item.color}</h3>
        </Link>
        {showDescription && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{item.shortDesc}</p>}
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="num text-sm font-medium text-ink">
            {rupiah(item.price)}
            {item.comparePrice && item.comparePrice > item.price && <span className="ml-2 font-normal text-ink-3 line-through">{rupiah(item.comparePrice)}</span>}
          </span>
          {stockNote(item.stock)}
        </div>
      </div>
    </article>
  );
}

/** Home and Shop use the same tile (kept as named exports for existing imports). */
export const FeaturedCard = ({ item }: { item: CatalogProduct }) => <ProductCard item={item} />;
export const CatalogCard = ({ item }: { item: CatalogProduct }) => <ProductCard item={item} showDescription />;
