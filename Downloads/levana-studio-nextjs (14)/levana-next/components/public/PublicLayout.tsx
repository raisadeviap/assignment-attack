"use client";
// Shared shell for every public page: announcement bar, header, footer,
// toasts and scroll animations. Replaces the header/footer that used to be
// copied into each page file.

import SocialLinks from "@/components/public/SocialLinks";
import { BadgeGrid, COURIER_BADGES, PAYMENT_BADGES } from "@/components/public/FooterBadges";
import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, Boxes, CheckCircle2, ChevronDown, ChevronUp, Heart, LayoutDashboard, Lock, LogOut, MapPin, Menu, Package, Search, ShieldCheck, ShoppingBag, User, X } from "lucide-react";
import clsx from "clsx";
import { PublicSessionProvider, usePublicSession } from "@/lib/public/session";
import useScrollReveal from "@/lib/public/useScrollReveal";

const NAV = [
  { href: "/", label: "Beranda", exact: true },
  { href: "/shop", label: "Belanja" },
  { href: "/style", label: "Inspirasi Gaya", also: ["/style-ai"] },
  { href: "/guide", label: "Panduan" },
  { href: "/about", label: "Tentang Kami" },
];

const isActive = (pathname: string, n: (typeof NAV)[number]) =>
  n.exact ? pathname === n.href : pathname.startsWith(n.href) || !!n.also?.some((a) => pathname.startsWith(a));

export function Logo({ className = "h-8" }: { className?: string }) {
  return (
    <Link href="/" aria-label="Levana Studio — Beranda" className="shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.png" alt="Levana Studio" className={clsx("w-auto", className)} />
    </Link>
  );
}

function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "LS";
}

function AccountMenu() {
  const { isLoggedIn, staffRole, fullName, avatarUrl, logout } = usePublicSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!isLoggedIn) {
    return (
      <Link href="/auth" className="btn-secondary btn-sm ml-2">
        <User size={15} strokeWidth={1.75} /> Masuk
      </Link>
    );
  }

  // Owner / admin accounts never see customer pages — they get backoffice shortcuts instead.
  const links = staffRole
    ? [
        { href: "/admin/dashboard", label: "Dashboard Admin", icon: LayoutDashboard },
        { href: "/admin/kelola-produk", label: "Kelola Produk", icon: Boxes },
        { href: "/admin/pesanan", label: "Daftar Pesanan", icon: Package },
      ]
    : [
        { href: "/customer/profile", label: "Akun Saya", icon: User },
        { href: "/customer/orders", label: "Pesanan Saya", icon: Package },
        { href: "/customer/wishlist", label: "Wishlist", icon: Heart },
      ];

  return (
    <div className="relative ml-1" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm text-ink transition-colors hover:bg-subtle" aria-expanded={open} aria-label="Menu akun">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="size-8 rounded-full object-cover" />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{initialsOf(fullName)}</span>
        )}
        <span className="hidden font-medium sm:block">{fullName.split(" ")[0]}</span>
        {open ? <ChevronUp size={14} className="text-ink-3" /> : <ChevronDown size={14} className="text-ink-3" />}
      </button>
      {open && (
        <div className="animate-float-in absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-md">
          <div className="px-3 pt-2 pb-2">
            <p className="truncate text-xs text-ink-3">{fullName}</p>
            {staffRole && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-2xs font-semibold text-brand">
                <ShieldCheck size={11} /> {staffRole === "owner" ? "Owner" : "Admin"} · mode lihat toko
              </span>
            )}
          </div>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-sm px-3 py-2 text-sm text-ink hover:bg-subtle">
              <l.icon size={16} strokeWidth={1.75} className="text-ink-3" /> {l.label}
            </Link>
          ))}
          <div className="my-1 h-px bg-line" />
          <button onClick={() => { setOpen(false); logout(); }} className="flex w-full items-center gap-3 rounded-sm px-3 py-2 text-sm text-ink hover:bg-subtle">
            <LogOut size={16} /> Keluar
          </button>
        </div>
      )}
    </div>
  );
}

function SearchBox({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/shop?q=${encodeURIComponent(q)}`);
        onClose();
      }}
      className="container-page flex items-center gap-3 border-t border-line py-3"
    >
      <Search size={18} />
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari varian warna (contoh: Burgundy, Mawar, Sage)…" className="flex-1 bg-transparent py-2 text-sm outline-none" />
      <button type="button" onClick={onClose} aria-label="Tutup pencarian"><X size={18} /></button>
    </form>
  );
}

function Header() {
  const { isLoggedIn, staffRole, cartCount } = usePublicSession();
  const pathname = usePathname() || "/";
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="bg-brand px-4 py-2 text-center text-xs text-white">
        Kirim ke seluruh Indonesia dari studio kami di Jakarta Selatan
      </div>
      <div className="container-page flex h-16 items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <button className="lg:hidden" onClick={() => setMobileOpen((o) => !o)} aria-label="Menu"><Menu size={22} /></button>
          <Logo />
        </div>
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(pathname, n) ? "page" : undefined}
              className={clsx("rounded-sm px-3 py-2 text-sm transition-colors", isActive(pathname, n) ? "font-medium text-ink" : "text-ink-2 hover:text-ink")}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <button onClick={() => setSearchOpen((s) => !s)} className="btn-icon" aria-label="Cari"><Search size={19} strokeWidth={1.75} /></button>
          {!staffRole && (
            <Link href={isLoggedIn ? "/customer/cart" : "/auth?redirect=%2Fcustomer%2Fcart"} className="btn-icon relative" aria-label="Tas belanja">
              <ShoppingBag size={19} strokeWidth={1.75} />
              {cartCount > 0 && <span className="num absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-2xs font-medium text-white">{cartCount}</span>}
            </Link>
          )}
          <AccountMenu />
        </div>
      </div>
      {searchOpen && <SearchBox onClose={() => setSearchOpen(false)} />}
      {mobileOpen && (
        <nav className="container-page flex flex-col border-t border-line py-2 lg:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={clsx("py-3 text-base", isActive(pathname, n) ? "font-medium text-ink" : "text-ink-2")}>{n.label}</Link>
          ))}
        </nav>
      )}
    </header>
  );
}

const YEAR = new Date().getFullYear();

function Footer() {
  return (
    <footer className="levana-footer border-t border-line bg-canvas">
      <div className="container-page py-14">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-sm">
            <Logo className="h-9" />
            <p className="mt-3 text-sm text-ink-2">Mini pashmina modal viscose untuk mahasiswi: ringan, adem, dan rapi seharian.</p>
            <p className="mt-5 flex items-center gap-2 text-sm text-ink-2"><MapPin size={15} strokeWidth={1.75} className="text-ink-3" /> Jakarta Selatan, Indonesia</p>
            <SocialLinks className="mt-5" />
          </div>
          <div className="grid gap-10 sm:grid-cols-[auto_1fr_1fr] sm:gap-10 lg:grid-cols-[max-content_272px_272px] lg:gap-10">
            <nav aria-label="Quick links" className="whitespace-nowrap">
              <h3 className="font-sans text-sm font-medium text-ink">Quick links</h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-10 gap-y-2.5 text-sm text-ink-2 sm:grid-cols-1">
                {NAV.map((n) => <li key={n.href}><Link href={n.href} className="transition-colors hover:text-ink">{n.label}</Link></li>)}
              </ul>
            </nav>
            <div>
              <h3 className="font-sans text-sm font-medium text-ink">Pembayaran</h3>
              <div className="mt-4"><BadgeGrid items={PAYMENT_BADGES} label="Metode pembayaran" /></div>
            </div>
            <div>
              <h3 className="font-sans text-sm font-medium text-ink">Pengiriman</h3>
              <div className="mt-4"><BadgeGrid items={COURIER_BADGES} label="Ekspedisi pengiriman" /></div>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-ink-3 md:flex-row md:items-center md:justify-between">
          <p>© {YEAR} Levana Studio. Hak cipta dilindungi.</p>
          <div className="flex items-center gap-4">
            <Link href="/kebijakan-privasi" className="hover:text-ink">Kebijakan privasi</Link>
            <Link href="/syarat-ketentuan" className="hover:text-ink">Syarat &amp; ketentuan</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

function Toasts() {
  const { toasts, dismissToast } = usePublicSession();
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="animate-toast pointer-events-auto flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-md">
          {t.type === "error" ? <AlertCircle size={16} className="text-[#f4a39b]" /> : <CheckCircle2 size={16} className="text-[#9fd4b4]" />}
          <span>{t.text}</span>
          <button onClick={() => dismissToast(t.id)} aria-label="Tutup" className="opacity-70 hover:opacity-100"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// Scroll animations on content pages only (not on login/register forms)
// Scroll motion everywhere on the public site, except the payment flow (keep it calm & focused).
const NOT_ANIMATED = [/^\/customer\/checkout/, /^\/customer\/pay\//, /^\/customer\/invoice\//];

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { staffRole } = usePublicSession();
  useScrollReveal(!NOT_ANIMATED.some((r) => r.test(pathname)), pathname);
  // Owner / admin accounts can browse the store, but never enter customer pages.
  const blocked = !!staffRole && pathname.startsWith("/customer");
  useEffect(() => {
    if (blocked) router.replace("/admin/dashboard");
  }, [blocked, router]);
  return (
    <div className="levana-public flex min-h-screen flex-col">
      <Header />
      <main className="levana-main flex-1">
        {blocked ? (
          <div className="container-page py-24 text-center text-sm text-ink-2">Halaman ini khusus customer. Mengalihkan ke dashboard admin…</div>
        ) : (
          children
        )}
      </main>
      <Footer />
      <Toasts />
    </div>
  );
}

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  // Suspense is required by Next.js "cache components" because the layout reads the URL
  return (
    <Suspense fallback={<div className="levana-public min-h-screen" />}>
      <PublicSessionProvider>
        <Shell>{children}</Shell>
      </PublicSessionProvider>
    </Suspense>
  );
}
