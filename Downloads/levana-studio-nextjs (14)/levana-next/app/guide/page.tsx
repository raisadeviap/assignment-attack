"use client";
import React, { useEffect } from 'react';
import { Droplets, Hand, Package, Search, Shirt, Thermometer, Truck, Wallet } from 'lucide-react';
import PublicLayout from '@/components/public/PublicLayout';
import { Breadcrumb } from '@/components/public/ui';
import FaqList from '@/components/public/FaqList';
import { CARE_GUIDE, FAQ, SHIPPING_GUIDE, type GuideItem } from '@/lib/public/content';

const CARE_ICONS = [Hand, Droplets, Thermometer, Shirt];
const SHIP_ICONS = [Package, Truck, Search, Wallet];

function GuideGrid({ items, icons }: { items: GuideItem[]; icons: React.ElementType[] }) {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((g, i) => {
        const Icon = icons[i % icons.length];
        return (
          <div key={g.id} className="rounded-xl border border-line bg-surface p-5">
            <span className="flex size-11 items-center justify-center rounded-lg bg-subtle text-brand-hover"><Icon size={19} /></span>
            <h3 className="mt-4 text-lg font-semibold">{g.title}</h3>
            <p className="mt-2 text-sm leading-5">{g.content}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function GuidePage(): React.JSX.Element {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
    return () => clearTimeout(t);
  }, []);

  return (
    <PublicLayout>
    <div className="pb-16">
      <section className="py-10">
        <div className="container-page">
          <Breadcrumb home={false} className="text-2xs" items={[{ label: 'Beranda', href: '/' }, { label: 'Panduan' }]} />
          <div className="mt-6 max-w-2xl">
            <p className="eyebrow">Panduan &amp; Bantuan</p>
            <h1 className="mt-3 text-5xl leading-tight">Rawat, Kirim, dan Tanya Apa Saja</h1>
            <p className="mt-4 text-lg leading-7">Semua yang perlu kamu tahu agar Mini Pashmina tetap lembut, sampai tepat waktu, dan sesuai harapan.</p>
          </div>
          <nav className="mt-6 flex flex-wrap gap-2">
            {[['#perawatan', 'Care Guide'], ['#pengiriman', 'Shipping Guide'], ['#faq', 'FAQ']].map(([h, l]) => (
              <a key={h} href={h} className="rounded-sm bg-subtle px-4 py-2 text-ink hover:bg-brand-soft text-sm font-medium">{l}</a>
            ))}
          </nav>
        </div>
      </section>

      <section id="perawatan" className="container-page scroll-mt-32">
        <p className="eyebrow">Care Guide</p>
        <h2 className="mt-2 text-3xl">Panduan Perawatan Kain Modal Viscose</h2>
        <GuideGrid items={CARE_GUIDE} icons={CARE_ICONS} />
      </section>

      <section id="pengiriman" className="container-page mt-14 scroll-mt-32">
        <p className="eyebrow">Shipping Guide</p>
        <h2 className="mt-2 text-3xl">Pengiriman &amp; Pembayaran</h2>
        <GuideGrid items={SHIPPING_GUIDE} icons={SHIP_ICONS} />
      </section>

      <section id="faq" className="container-page mt-14 scroll-mt-32">
        <p className="eyebrow">FAQ</p>
        <h2 className="mt-2 mb-6 text-3xl">Pertanyaan yang Sering Ditanyakan</h2>
        <FaqList items={FAQ} />
      </section>
    </div>
    </PublicLayout>
  );
}
