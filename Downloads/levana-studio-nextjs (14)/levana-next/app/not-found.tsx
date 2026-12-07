"use client";
// 404 — shown for any URL that does not exist (and when a page calls notFound()).

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import PublicLayout from "@/components/public/PublicLayout";

const LINKS: [string, string, string][] = [
  ["Belanja", "/shop", "Semua warna mini pashmina"],
  ["Inspirasi Gaya", "/style", "Coba Levana Style AI"],
  ["Lacak pesanan", "/tracking", "Cek posisi paketmu"],
  ["Panduan", "/guide", "Perawatan, ukuran & FAQ"],
];

export default function NotFound() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <PublicLayout>
      <div className="container-page flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
        <p className="num font-serif text-7xl text-line-strong sm:text-8xl" aria-hidden="true">404</p>
        <h1 className="title-page mt-4">Halaman tidak ditemukan</h1>
        <p className="lead mt-3 max-w-md">Alamat yang kamu buka mungkin salah ketik, sudah dipindah, atau tidak pernah ada.</p>

        <form
          role="search"
          className="mt-8 flex w-full max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(q.trim() ? `/shop?q=${encodeURIComponent(q.trim())}` : "/shop");
          }}
        >
          <label htmlFor="nf-search" className="sr-only">Cari produk</label>
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
            <input id="nf-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari warna, mis. sage" className="input pl-10" />
          </div>
          <button type="submit" className="btn-secondary h-11">Cari</button>
        </form>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn-primary">Kembali ke Beranda</Link>
          <button type="button" onClick={() => router.back()} className="btn-ghost">Halaman sebelumnya</button>
        </div>

        <ul className="mt-14 grid w-full max-w-3xl grid-cols-1 gap-px overflow-hidden rounded-xl border border-line bg-line text-left sm:grid-cols-2">
          {LINKS.map(([label, href, desc]) => (
            <li key={href} className="bg-surface">
              <Link href={href} className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-subtle">
                <span>
                  <span className="block text-sm font-medium text-ink">{label}</span>
                  <span className="block text-xs text-ink-3">{desc}</span>
                </span>
                <ArrowRight size={16} className="text-ink-3 transition-colors group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </PublicLayout>
  );
}
