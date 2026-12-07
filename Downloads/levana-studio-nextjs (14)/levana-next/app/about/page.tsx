"use client";
import React from 'react';
import { BadgeCheck, Layers, Leaf, MapPin, Ruler, Shirt, ShoppingBag, Timer, Wind } from 'lucide-react';
import { InstagramIcon, SOCIALS, TikTokIcon } from '@/components/public/SocialLinks';
import PublicLayout from '@/components/public/PublicLayout';
import { Breadcrumb } from '@/components/public/ui';

const VALUES = [
  { icon: Timer, n: '01', title: 'Praktis', text: 'Siap ditata dalam hitungan menit sebelum kelas pagi.', tag: 'Hemat waktu bersiap' },
  { icon: Shirt, n: '02', title: 'Simpel', text: 'Siluet bersih dan proporsional tanpa lilitan berlebih.', tag: 'Estetika bersih' },
  { icon: ShoppingBag, n: '03', title: 'Compact', text: 'Ringkas dilipat seukuran pouch, muat rapi di totebag.', tag: 'Ramah totebag' },
  { icon: Wind, n: '04', title: 'Nyaman', text: 'Sejuk di bawah terik kampus, lembut di ruang kelas ber-AC.', tag: 'Sirkulasi bernapas' },
  { icon: Ruler, n: '05', title: 'Slim', text: 'Dimensi 155 × 60 cm jatuh pas tanpa menumpuk tebal di leher.', tag: 'Proporsi presisi' },
  { icon: Layers, n: '06', title: 'Versatile', text: 'Satu helai untuk kuliah, presentasi formal, hingga hangout.', tag: 'Serbaguna harian' },
];

export default function AboutPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <section className="bg-canvas py-10">
        <div className="container-page">
          <Breadcrumb home={false} className="text-2xs" items={[{ label: 'Beranda', href: '/' }, { label: 'Tentang Kami' }]} />
          <p className="mt-2 flex items-center gap-3 text-2xs font-semibold tracking-caps text-brand-hover uppercase"><span className="h-px w-8 bg-brand-hover" /> Tentang Levana Studio • Wear Your Story</p>
          <h1 className="mt-6 max-w-3xl text-5xl leading-[1.1] sm:text-[64px]">Menemani Langkah &amp; Cerita Mahasiswi Lewat Satu Helai Esensial.</h1>
          <p className="mt-6 max-w-2xl text-lg leading-7">
            Lahir dari keresahan pashmina tebal yang gerah dan merepotkan. Levana Studio menghadirkan hijab esensial yang ringan, ringkas, dan bebas ribet untuk ritme harian mahasiswi.
          </p>
        </div>
      </section>

      <section className="bg-subtle py-10">
        <div className="container-page grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="card rounded-md p-8 sm:p-10">
            <p className="eyebrow">01 / Filosofi Kelahiran</p>
            <h2 className="mt-4 text-4xl">Mengapa Harus Mini Pashmina?</h2>
            <p className="mt-4 text-sm leading-6">Pashmina konvensional kerap terlalu tebal, menumpuk gerah di leher saat terburu-buru mengejar kelas pagi, dan memakan tempat di totebag kuliah.</p>
            <p className="mt-3 text-sm leading-6">Levana Studio memangkas kelebihan dimensi yang tidak perlu. Satu helai esensial berbahan Modal Viscose yang jatuh anggun, rapi seketika, dan tetap menutup santun tanpa repot.</p>
            <div className="mt-6 flex items-center justify-between rounded-sm bg-subtle px-5 py-4">
              <div className="flex items-center gap-3">
                <Leaf size={18} className="text-brand-hover" />
                <div>
                  <p className="text-xs font-semibold text-ink">Modal Viscose by AirTechnology</p>
                  <p className="text-xs">100% viscose · 65–70 GSM · Double Stitch</p>
                </div>
              </div>
              <span className="text-xl font-medium text-brand-hover">100%</span>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-md bg-brand p-8 text-white shadow-xl sm:p-10">
            <div className="flex items-center justify-between text-2xs tracking-caps uppercase opacity-80">
              <span>Manifesto Studio</span>
              <BadgeCheck size={18} />
            </div>
            <p className="mt-10 text-2xs tracking-caps uppercase opacity-80">Complete Your Look</p>
            <p className="mt-2 text-2xl">LEVANA STUDIO</p>
            <blockquote className="mt-8 text-xl leading-8 font-medium italic">“Keanggunan harian yang autentik tidak pernah menuntut kompromi atas kenyamanan dan kebebasan bergerak.”</blockquote>
            <p className="mt-8 text-xs leading-5 opacity-80">Dikonsepkan dengan cermat di Jakarta Selatan untuk seluruh mahasiswi di nusantara.</p>
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute -right-6 -bottom-10 size-56 text-white/10" aria-hidden="true">
              <polygon points="50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35" fill="currentColor" />
            </svg>
          </div>
        </div>
      </section>

      <section id="nilai" className="py-14">
        <div className="container-page">
          <div className="text-center">
            <p className="eyebrow">Product Values</p>
            <h2 className="mt-3 text-4xl">6 Nilai Utama Levana Studio</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm">Fondasi desain yang kami sematkan ke dalam setiap helai mini pashmina, dirumuskan dari riset kebutuhan harian mahasiswi aktif.</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {VALUES.map((v) => (
              <div key={v.title} className="rounded-sm bg-surface p-6">
                <span className="flex size-12 items-center justify-center rounded-sm bg-subtle text-brand-hover"><v.icon size={20} /></span>
                <h3 className="mt-5 flex items-baseline gap-2 text-xl"><span className="font-sans text-2xs text-ink-2">{v.n}</span> {v.title}</h3>
                <p className="mt-2 max-w-sm text-sm leading-6">{v.text}</p>
                <p className="mt-6 text-2xs font-semibold tracking-caps text-brand-hover uppercase">{v.tag}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="kontak" className="relative scroll-mt-24 overflow-hidden bg-subtle/60 py-16 sm:py-20">
        {/* soft decorative rings */}
        <svg className="pointer-events-none absolute -top-24 -left-24 size-72 text-brand/10" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <svg className="pointer-events-none absolute -right-20 -bottom-28 size-80 text-brand/10" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <div className="container-page relative">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">Tetap terhubung</p>
            <h2 className="mt-3 text-4xl sm:text-5xl">Mau ngobrol dengan <em className="text-brand-hover">Levana Studio?</em></h2>
            <p className="mx-auto mt-4 max-w-lg text-base leading-7">
              Follow akun sosial media kami untuk inspirasi gaya, kabar koleksi terbaru, dan kirim DM kalau ada yang ingin kamu tanyakan.
            </p>
          </div>
          <div className="mx-auto mt-10 flex max-w-xl flex-col items-stretch justify-center gap-4 sm:flex-row">
            {SOCIALS.map((so) => (
              <a
                key={so.name}
                href={so.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-1 items-center gap-4 rounded-full border border-line-strong bg-surface py-3 pr-6 pl-3 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-colors group-hover:bg-brand-hover">
                  {so.name === 'Instagram' ? <InstagramIcon size={22} /> : <TikTokIcon size={22} />}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-xs text-ink-3">Follow kami di {so.name}</span>
                  <span className="block truncate font-medium text-ink">{so.handle}</span>
                </span>
              </a>
            ))}
          </div>
          <p className="mt-8 flex items-center justify-center gap-1.5 text-sm text-ink-3">
            <MapPin size={15} /> Studio Levana, Jakarta Selatan
          </p>
        </div>
      </section>
    </PublicLayout>
  );
}
