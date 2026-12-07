"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Archive, Check, PackageSearch, Search, Truck, Wallet } from "lucide-react";
import clsx from "clsx";
import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb, Spinner } from "@/components/public/ui";

type TrackingResult = {
  order_code: string;
  status: string;
  payment_status: string;
  courier: string | null;
  tracking_number: string | null;
  customer_name: string | null;
};

// map the various status spellings used in the `orders` table to 4 steps
const STEP_OF: Record<string, number> = {
  pending: 0, unpaid: 0, menunggu: 0,
  paid: 1, processing: 1, diproses: 1, packed: 1,
  shipped: 2, dikirim: 2,
  delivered: 3, completed: 3, selesai: 3,
};
const STEPS = [
  { label: "Menunggu Bayar", icon: Wallet },
  { label: "Sedang Dikemas", icon: Archive },
  { label: "Dikirim", icon: Truck },
  { label: "Selesai", icon: Check },
];

export default function TrackingPage(): React.JSX.Element {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(false);

  // exact-match lookup on the server (privacy-safe, rate limited)
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = code.trim();
    if (!q) return;
    setLoading(true);
    setNotFound(false);
    setResult(null);

    try {
      const res = await fetch(`/api/tracking?code=${encodeURIComponent(q)}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.found) {
        setResult({
          order_code: String(json.order_code),
          status: String(json.status),
          payment_status: String(json.payment_status),
          courier: json.courier || null,
          tracking_number: json.tracking_number || null,
          customer_name: json.customer_name || null,
        });
      } else {
        setNotFound(true);
      }
    } catch {
      setNotFound(true);
    }
    setLoading(false);
  };

  const status = result?.status.toLowerCase() || "";
  const cancelled = status === "cancelled" || status === "canceled" || status === "dibatalkan";
  const step = STEP_OF[status] ?? (result?.payment_status.toLowerCase() === "paid" ? 1 : 0);

  return (
    <PublicLayout>
      <div className="container-page py-8 pb-16">
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Lacak Pesanan" }]} className="tracking-caps normal-case" />
        <div className="mx-auto mt-8 max-w-2xl text-center">
          <p className="eyebrow">Lacak Pesanan</p>
          <h1 className="mt-3 text-4xl sm:text-5xl">Di mana paketku sekarang?</h1>
          <p className="mt-3 text-base leading-6">Masukkan nomor pesanan atau nomor resi untuk melihat status pengiriman Mini Pashmina-mu.</p>
          <form onSubmit={handleSearch} className="card mt-8 flex gap-2 p-2">
            <div className="relative flex-1">
              <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-ink-2" />
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Contoh: LVN-98421 atau JNE88290192" className="w-full rounded-sm bg-subtle py-3 pr-4 pl-11 text-sm outline-none" aria-label="Nomor pesanan atau resi" />
            </div>
            <button className="btn-primary" disabled={loading || !code.trim()}>{loading ? <Spinner size={15} className="text-white" /> : "Lacak"}</button>
          </form>
        </div>

        <div className="mx-auto mt-8 max-w-2xl">
          {notFound && (
            <div className="card flex flex-col items-center px-6 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-subtle text-brand-hover"><PackageSearch size={24} /></span>
              <h2 className="mt-4 text-xl">Pesanan tidak ditemukan</h2>
              <p className="mt-2 max-w-sm text-sm">Periksa kembali nomor pesanan atau resi. Kalau sudah punya akun, kamu juga bisa melihat semua pesanan di menu Pesanan Saya.</p>
              <Link href="/customer/orders" className="btn-secondary mt-5">Buka Pesanan Saya</Link>
            </div>
          )}

          {result && (
            <div className="card animate-float-in overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-5">
                <div>
                  <p className="text-2xs tracking-caps uppercase">Nomor Pesanan</p>
                  <p className="text-2xl font-semibold text-brand-hover">#{result.order_code}</p>
                  {result.customer_name && <p className="text-xs">a.n. {result.customer_name}</p>}
                </div>
                <span className={clsx("chip text-xs uppercase", cancelled ? "bg-subtle text-ink-3" : step === 3 ? "bg-success-soft text-success" : "bg-brand-soft text-brand-hover")}>
                  <span className="size-1.5 rounded-full bg-current" /> {cancelled ? "Dibatalkan" : STEPS[step].label}
                </span>
              </div>
              {!cancelled && (
                <div className="relative grid grid-cols-4 px-4 py-8">
                  {STEPS.map((s, i) => (
                    <div key={s.label} className="relative flex flex-col items-center text-center">
                      {i > 0 && <span className={clsx("absolute top-4 right-1/2 h-[3px] w-full", i <= step ? "bg-brand-hover" : "bg-line")} />}
                      <span className={clsx("relative z-10 flex size-8 items-center justify-center rounded-lg", i < step || step === 3 ? "bg-brand-hover text-white" : i === step ? "bg-brand text-white ring-4 ring-brand/15" : "bg-subtle text-ink-3")}>
                        {i < step || step === 3 ? <Check size={15} /> : <s.icon size={15} />}
                      </span>
                      <p className={clsx("mt-3 text-xs font-medium", i <= step ? "text-ink" : "text-ink-3")}>{s.label}</p>
                    </div>
                  ))}
                </div>
              )}
              <dl className="grid gap-4 border-t border-line bg-subtle px-6 py-5 text-sm sm:grid-cols-3">
                <div><dt className="text-2xs tracking-caps uppercase">Kurir</dt><dd className="mt-1 font-semibold text-ink">{result.courier || "—"}</dd></div>
                <div><dt className="text-2xs tracking-caps uppercase">Nomor Resi</dt><dd className="mt-1 num font-semibold text-ink">{result.tracking_number || "Belum tersedia"}</dd></div>
                <div><dt className="text-2xs tracking-caps uppercase">Pembayaran</dt><dd className="mt-1 font-semibold text-ink capitalize">{result.payment_status}</dd></div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
