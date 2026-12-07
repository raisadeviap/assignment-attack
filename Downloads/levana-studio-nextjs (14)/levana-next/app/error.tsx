"use client";
// Shown when a page crashes unexpectedly (runtime error), in the same style as the 404 page.

import React, { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="levana-public flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="font-serif text-xl text-ink">Levana Studio</p>
      <h1 className="mt-10 font-serif text-3xl font-medium text-ink">Ada yang tidak beres</h1>
      <p className="mt-3 max-w-md text-base text-ink-2">Halaman ini gagal dimuat. Coba muat ulang; kalau masih terjadi, kembali ke Beranda.</p>
      {error.digest && <p className="num mt-2 text-xs text-ink-3">Kode: {error.digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn-primary">Coba lagi</button>
        <Link href="/" className="btn-secondary">Kembali ke Beranda</Link>
      </div>
    </div>
  );
}
