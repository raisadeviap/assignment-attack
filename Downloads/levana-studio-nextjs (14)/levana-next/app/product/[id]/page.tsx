"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { SPEC_ROWS } from "@/lib/public/productSpec";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronDown, Heart, Minus, Plus, User } from "lucide-react";
import clsx from "clsx";
import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb, EmptyState, PageLoader } from "@/components/public/ui";
import { fetchProductById, imageAt, rupiah, useCatalog, type CatalogProduct } from "@/lib/public/catalog";
import { usePublicSession } from "@/lib/public/session";

const CARE_TEXT =
  "Cuci lembut dengan tangan menggunakan deterjen cair ringan. Hindari pemutih klorin dan perasan berlebih. Setrika dengan suhu rendah/sedang dari bagian belakang kain. Gunakan peniti/jarum tajam berkualitas anti karat agar serat kain tetap terjaga rapat.";

function Accordion({ title, children, defaultOpen = false }: { icon?: React.ElementType; title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line">
      <button className="flex w-full items-center justify-between py-4 text-left text-sm font-medium text-ink" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {title}
        <ChevronDown size={16} className={clsx("text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="pb-5 text-sm leading-6 whitespace-pre-line text-ink-2">{children}</div>}
    </div>
  );
}

function ProductDetailInner(): React.JSX.Element {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const productId = decodeURIComponent(String(params?.id || ""));
  const { products } = useCatalog();
  const { addToCart, toggleWishlist, isWishlisted, requireLogin } = usePublicSession();

  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setActiveImage(null);
    setQty(1);
    fetchProductById(productId).then((p) => {
      if (!active) return;
      setProduct(p);
      setLoading(false);
    });
    return () => { active = false; };
  }, [productId]);

  // other colours = other active products in the same category (fallback: whole catalogue)
  const siblings = useMemo(() => {
    if (!product) return [];
    const same = products.filter((p) => p.category === product.category);
    const list = same.length > 1 ? same : products;
    return list.some((p) => p.id === product.id) ? list : [product, ...list];
  }, [products, product]);

  if (loading) return <PageLoader />;
  if (!product) {
    return <EmptyState title="Produk tidak ditemukan" text="Produk ini mungkin sudah tidak tersedia." action={<Link href="/shop" className="btn-primary">Kembali ke Belanja</Link>} />;
  }

  const gallery = [
    ...product.gallery.map((url, i) => ({ url, label: i === 0 ? product.color.split(" ")[0] : "Detail", productId: null as string | null })),
    ...(product.gallery.length < 2 ? [{ url: "/images/pdp-texture.png", label: "Tekstur", productId: null }] : []),
    ...siblings.filter((s) => s.id !== product.id).map((s) => ({ url: s.imageUrl, label: s.color.split(" ")[0], productId: s.id })),
  ].slice(0, 6);
  const mainImage = activeImage || gallery[0]?.url;
  const savePct = product.comparePrice ? Math.round((1 - product.price / product.comparePrice) * 100) : 0;
  const outOfStock = product.stock < 1;
  const wished = isWishlisted(product.id);
  const checkoutUrl = `/customer/checkout?product=${encodeURIComponent(product.id)}&shade=${encodeURIComponent(product.color.toUpperCase())}&qty=${qty}`;

  const handleAdd = async () => {
    setBusy(true);
    await addToCart(product, qty, product.color, mainImage);
    setBusy(false);
  };
  const handleBuyNow = async () => {
    if (!requireLogin("checkout", checkoutUrl, { productId: product.id, shadeName: product.color.toUpperCase(), quantity: qty })) return;
    setBusy(true);
    const ok = await addToCart(product, qty, product.color, mainImage);
    setBusy(false);
    if (ok) router.push(checkoutUrl);
  };

  return (
    <div className="pb-20">
      <div className="container-page pt-6">
        <Breadcrumb items={[{ label: "Belanja", href: "/shop" }, { label: product.color }]} />
      </div>

      <div className="container-page mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        {/* Gallery */}
        <div>
          <div className="relative overflow-hidden rounded-xl bg-subtle">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageAt(mainImage, 1200)} alt={`${product.name} — ${product.color}`} className="aspect-[4/5] w-full object-cover" />
            {product.badge && <span className="badge absolute top-4 left-4 bg-surface/95 text-ink">{product.badge}</span>}
          </div>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {gallery.map((g, i) => (
              <button
                key={g.url + i}
                onClick={() => (g.productId ? router.push(`/product/${encodeURIComponent(g.productId)}`) : setActiveImage(g.url))}
                className={clsx("aspect-square overflow-hidden rounded-sm ring-offset-2 ring-offset-canvas transition", mainImage === g.url ? "ring-2 ring-ink" : "opacity-80 hover:opacity-100")}
                aria-label={g.label}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageAt(g.url, 200)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              </button>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3"><User size={13} strokeWidth={1.75} /> Model 164 cm, drape ringkas</p>
        </div>

        {/* Purchase panel */}
        <div className="lg:pt-2">
          <p className="text-sm text-ink-3">Warna {product.color} · {product.material}</p>
          <h1 className="mt-2 text-3xl lg:text-4xl">{product.category}</h1>
          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="num text-2xl font-medium text-ink">{rupiah(product.price)}</span>
            {product.comparePrice && <span className="num text-sm text-ink-3 line-through">{rupiah(product.comparePrice)}</span>}
            {savePct > 0 && <span className="badge-brand">Hemat {savePct}%</span>}
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-2">
            <span className={clsx("size-2 rounded-full", outOfStock ? "bg-ink-3" : "bg-success")} />
            {outOfStock ? "Stok habis" : product.stock <= 25 ? `Tersedia · sisa ${product.stock}` : "Tersedia · siap kirim dari Jakarta Selatan"}
          </p>

          <div className="mt-8">
            <p className="text-sm text-ink">Warna: <span className="text-ink-2">{product.color}</span></p>
            <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-label="Pilih warna">
              {siblings.map((v) => (
                <button
                  key={v.id}
                  role="radio"
                  aria-checked={v.id === product.id}
                  title={v.color}
                  aria-label={v.color}
                  onClick={() => v.id !== product.id && router.push(`/product/${encodeURIComponent(v.id)}`)}
                  className={clsx("size-9 rounded-full ring-offset-2 ring-offset-canvas transition", v.id === product.id ? "ring-2 ring-ink" : "ring-1 ring-line-strong hover:ring-ink-3")}
                  style={{ background: v.colorHex, opacity: v.stock ? 1 : 0.35 }}
                />
              ))}
            </div>
            {product.shortDesc && <p className="mt-4 text-sm leading-6 text-ink-2">{product.shortDesc}</p>}
          </div>

          <div className="mt-8 flex gap-2">
            <div className="flex h-12 items-center rounded-sm border border-line-strong bg-surface">
              <button className="flex size-11 items-center justify-center text-ink-2 hover:text-ink" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Kurangi"><Minus size={15} /></button>
              <span className="num w-8 text-center text-sm font-medium" aria-live="polite">{qty}</span>
              <button className="flex size-11 items-center justify-center text-ink-2 hover:text-ink" onClick={() => setQty((q) => Math.min(Math.max(product.stock, 1), q + 1))} aria-label="Tambah"><Plus size={15} /></button>
            </div>
            <button className="btn-primary btn-lg flex-1" disabled={busy || outOfStock} onClick={handleAdd}>
              {outOfStock ? "Stok habis" : "Tambahkan ke keranjang"}
            </button>
            <button className="btn-secondary btn-lg w-12 px-0" onClick={() => toggleWishlist(product.id)} aria-label="Simpan ke wishlist" aria-pressed={wished}>
              <Heart size={18} strokeWidth={1.75} className={wished ? "fill-brand text-brand" : ""} />
            </button>
          </div>
          <button className="btn-secondary btn-lg mt-2 w-full" disabled={busy || outOfStock} onClick={handleBuyNow}>
            Beli sekarang
          </button>
          <p className="mt-4 rounded-sm bg-brand-soft px-4 py-3 text-sm text-ink-2">
            Diskon 10% saat checkout dengan kode <span className="font-medium text-brand">HELLOMINI</span>.
          </p>

          <h2 className="mt-8 text-base font-medium text-ink">Spesifikasi Produk</h2>
          <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
            {SPEC_ROWS.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 py-3">
                <dt className="text-ink-3">{k}</dt>
                <dd className="text-right text-ink">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-2">
            <Accordion title="Deskripsi" defaultOpen>
              {product.description || "Mini pashmina Modal Viscose yang ringan dengan drape natural yang jatuh rapi di pundak — nyaman dipakai seharian di kampus."}
            </Accordion>
            <Accordion title="Panduan ukuran & perawatan">
              {`Ukuran ${product.sizeText} — jatuh proporsional di pundak, menutup dada atas dengan rapi.\n\n${CARE_TEXT}`}
            </Accordion>
            <Accordion title="Pengiriman">
              {"Dikemas dari studio kami di Jakarta Selatan setelah pembayaran terverifikasi, lalu dikirim lewat JNE, SiCepat, atau J&T. Ongkos kirim dihitung otomatis saat checkout sesuai alamatmu, dan nomor resi muncul di Pesanan Saya."}
            </Accordion>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <Suspense fallback={<PageLoader />}>
        <ProductDetailInner />
      </Suspense>
    </PublicLayout>
  );
}
