"use client";
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Feather, Layers, PackageCheck, Sparkles, Paintbrush, Ruler, Star, Truck, Wind, Zap } from 'lucide-react';
import clsx from 'clsx';
import PublicLayout from '@/components/public/PublicLayout';
import { FeaturedCard } from '@/components/public/ProductCard';
import FaqList from '@/components/public/FaqList';
import { useCatalog } from '@/lib/public/catalog';
import { FAQ } from '@/lib/public/content';

// Hero photo arc — photos loop endlessly from right to left while following a
// curved (∩-shaped) path: highest in the centre, dipping down towards both edges.
// The three brand highlights sit inside the hollow under the arch.
const STRIP = [
  { src: '/images/hero-lookbook-center.png' },
  { src: '/images/product-sage.png' },
  { src: '/images/hero-gallery-duo.png', zoom: true },
  { src: '/images/look-drape-bahu.png' },
  { src: '/images/hero-burgundy-portrait.png', zoom: true },
  { src: '/images/product-mawar.png' },
  { src: '/images/hero-campus-walk.png', zoom: true },
  { src: '/images/look-asimetris.png' },
  { src: '/images/pdp-burgundy-main.png' },
  { src: '/images/product-burgundy.png' },
  { src: '/images/product-espresso.png' },
];

const CARD_W = 180;
const CARD_H = 240;
const GAP = 18;
const SPEED = 38; // px per second

const HERO_FEATURES = [
  ['Mudah Dibentuk & Rapi', 'Potongan pas yang fleksibel di-styling dengan jarum andalanmu tanpa tumpukan kain berlebih.'],
  ['Modal Viscose by AirTechnology', 'Bahan 100% viscose yang ringan (65–70 GSM) dan lembut, nyaman dipakai dari kelas pagi sampai perjalanan pulang naik KRL.'],
  ['Ringkas & Siap Pakai', 'Ukuran 155 × 60 cm dengan jahitan double stitch, ringkas dilipat ke totebag kuliah.'],
];

const VALUES = [
  { icon: Zap, title: 'Praktis', text: 'Siap ditata dalam hitungan menit sebelum kelas pagi — tanpa lilitan rumit.' },
  { icon: Paintbrush, title: 'Simpel', text: 'Siluet bersih dan proporsional, mudah dipadukan dengan outfit apa pun.' },
  { icon: PackageCheck, title: 'Compact', text: 'Ringkas dilipat seukuran pouch, muat rapi di totebag kuliah.' },
  { icon: Wind, title: 'Nyaman', text: 'Modal viscose yang ringan dan lembut, nyaman di bawah terik kampus maupun di ruang ber-AC.' },
  { icon: Ruler, title: 'Slim', text: 'Dimensi 155 × 60 cm jatuh pas di pundak tanpa tumpukan tebal di leher.' },
  { icon: Layers, title: 'Versatile', text: 'Satu helai untuk kuliah, presentasi formal, hingga hangout akhir pekan.' },
];

function HeroFeatures({ compact }: { compact?: boolean }) {
  return (
    <div className={clsx('grid md:grid-cols-3 md:divide-x md:divide-line', !compact && 'border-t border-line pt-4')}>
      {HERO_FEATURES.map(([t, d]) => (
        <div key={t} className={clsx('text-center', compact ? 'px-4' : 'px-6 py-4')}>
          <h3 className={clsx('font-medium text-ink', compact ? 'text-base' : 'text-lg')}>{t}</h3>
          <p className={clsx('mx-auto mt-2 leading-5', compact ? 'max-w-[190px] text-xs' : 'max-w-[300px] text-sm')}>{d}</p>
        </div>
      ))}
    </div>
  );
}

function HeroArc() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState({ width: 1280, depth: 300, wide: true });

  // arch depth follows the viewport width
  useEffect(() => {
    const measure = () => {
      const width = wrapRef.current?.clientWidth || window.innerWidth;
      const wide = width >= 1024;
      setLayout({ width, wide, depth: wide ? Math.round(width * 0.235) : Math.round(width * 0.14) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // animation loop: slide the track, then place every card on the arch
  useEffect(() => {
    const wrap = wrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = [...track.children] as HTMLElement[];
    const half = (CARD_W + GAP) * STRIP.length;
    let offset = 0;
    let last = performance.now();
    let paused = false;
    let raf = 0;
    const onEnter = () => { paused = true; };
    const onLeave = () => { paused = false; };
    wrap.addEventListener('mouseenter', onEnter);
    wrap.addEventListener('mouseleave', onLeave);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused && !reduce) offset = (offset + SPEED * dt) % half;
      const center = wrap.clientWidth / 2;
      cards.forEach((card, i) => {
        // x of the card's centre within the visible area (wraps around seamlessly)
        let x = i * (CARD_W + GAP) - offset + CARD_W / 2;
        if (x < -half / 2) x += half * 2;
        const t = (x - center) / center; // -1 … 1 across the viewport
        const y = layout.depth * t * t;
        const rot = 13 * t;
        const scale = 1 - Math.min(0.12, 0.06 * t * t);
        card.style.transform = `translate3d(${x - CARD_W / 2}px, ${y}px, 0) rotate(${rot}deg) scale(${scale})`;
        card.style.opacity = Math.abs(t) > 1.25 ? '0' : '1';
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      wrap.removeEventListener('mouseenter', onEnter);
      wrap.removeEventListener('mouseleave', onLeave);
    };
  }, [layout]);

  const height = CARD_H + layout.depth + 40;
  return (
    <>
      <div ref={wrapRef} className="hero-strip relative mt-12 overflow-hidden" style={{ height }}>
        <div ref={trackRef} aria-hidden="true">
          {[...STRIP, ...STRIP].map((c, i) => (
            <div key={i} className="absolute top-4 left-0 will-change-transform" style={{ width: CARD_W, height: CARD_H }}>
              <div className="size-full overflow-hidden rounded-2xl bg-subtle shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.src} alt="" loading={i < 10 ? 'eager' : 'lazy'} className={clsx('size-full object-cover', c.zoom && 'scale-[1.06]')} />
              </div>
            </div>
          ))}
        </div>
        {layout.wide && (
          // the highlights sit in the hollow under the arch
          <div className="absolute left-1/2 -translate-x-1/2" style={{ top: CARD_H + layout.depth * 0.43, width: Math.min(640, layout.width * 0.5) }}>
            <HeroFeatures compact />
          </div>
        )}
      </div>
      {!layout.wide && (
        <div className="container-page mt-4">
          <HeroFeatures />
        </div>
      )}
    </>
  );
}

function Hero() {
  return (
    <section className="overflow-hidden pt-10 pb-6">
      <div className="container-page text-center">
        <span className="eyebrow animate-float-in">Levana Studio • Complete Your Look</span>
        <h1 className="animate-float-in mx-auto mt-4 max-w-4xl text-4xl leading-[1.1] tracking-tight sm:text-[54px]">
          Praktis Tanpa Ribet,
          <br />
          <em className="text-brand-hover">Nyaman Seharian di Kampus</em>
        </h1>
        <p className="mx-auto mt-5 max-w-[560px] text-base leading-7 sm:text-lg">
          Mini pashmina berdesain simpel, praktis, dan compact untuk menyempurnakan gaya kuliah harianmu. Ringan, adem, dan mudah ditata rapi.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/shop" className="btn-primary btn-lg">Belanja Mini Pashmina <ArrowRight size={14} /></Link>
          <Link href="/style" className="btn-secondary btn-lg">Coba Levana Style AI</Link>
        </div>
      </div>
      <HeroArc />
    </section>
  );
}

function Featured() {
  const { products, loading } = useCatalog();
  const items = products.slice(0, 4);
  return (
    <section className="bg-subtle py-14">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Koleksi Perdana</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Satu Ukuran, Pilihan Warna yang Pas</h2>
            <p className="mt-3 text-base">Ukuran 155 × 60 cm yang jatuh natural, dalam warna-warna yang mudah dipadukan untuk kelas pagi sampai hangout santai.</p>
          </div>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[282/480] animate-pulse rounded-xl bg-subtle" />)
            : items.map((item) => <FeaturedCard key={item.id} item={item} />)}
          {!loading && !items.length && <p className="col-span-full py-10 text-center text-sm">Belum ada produk aktif. Tambahkan produk dari menu Kelola Produk di admin.</p>}
        </div>
      </div>
    </section>
  );
}

function BrandHighlight() {
  // Desktop: description appears while the cursor is on a card (or it has keyboard focus).
  // Touch screens have no hover, so a tap toggles it instead.
  const [active, setActive] = useState(-1);
  const canHover = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
  return (
    <section className="py-14">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Kenal Lebih Dekat • Complete Your Look</p>
          <h2 className="mt-3 text-3xl sm:text-4xl">Diciptakan Khusus untuk Dinamika Mahasiswi</h2>
          <p className="mt-4 text-base leading-6">Kami memahami padatnya jadwal kuliah dan mobilitas harianmu. Levana Studio hadir menyederhanakan rutinitas hijabmu tanpa mengurangi keanggunan.</p>
        </div>
        <div className="mt-10 grid gap-8 rounded-3xl border border-line bg-surface p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex items-center justify-between border-b border-line pb-3">
              <p className="label-caps">6 Nilai Utama Levana Studio</p>
              <p className="text-xs text-ink-3">
                <span className="[@media(hover:none)]:hidden">Arahkan kursor ke tiap nilai</span>
                <span className="hidden [@media(hover:none)]:inline">Ketuk tiap nilai untuk detail</span>
              </p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2" onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(-1)}>
              {VALUES.map((v, i) => {
                const on = active === i;
                return (
                  <button
                    key={v.title}
                    type="button"
                    // mouse: open while hovering · keyboard: open on Tab focus · touch: tap toggles
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                    onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
                    onBlur={() => setActive((a) => (a === i ? -1 : a))}
                    onClick={() => !canHover() && setActive(on ? -1 : i)}
                    className={clsx('flex h-40 flex-col overflow-hidden rounded-xl border p-4 text-left transition-colors duration-200', on ? 'border-brand/40 bg-brand-soft/40' : 'border-line bg-surface')}
                    aria-expanded={on}
                  >
                    <span className={clsx('flex size-8 shrink-0 items-center justify-center rounded-sm border transition-colors duration-200', on ? 'border-brand/30 bg-surface text-brand' : 'border-line text-ink-2')}>
                      <v.icon size={15} strokeWidth={1.75} />
                    </span>
                    <span className="mt-auto block text-xl text-ink">{v.title}</span>
                    <span className={clsx('grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)]', on ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                      <span className="overflow-hidden">
                        <span className="block pt-1 text-sm leading-5 text-ink-2">{v.text}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col rounded-3xl bg-brand p-8 text-white">
            <p className="text-2xs tracking-caps uppercase opacity-80">Tentang Levana Studio</p>
            <h3 className="mt-5 text-4xl leading-tight text-white">Mengenal Levana Studio</h3>
            <p className="mt-5 text-sm leading-6 opacity-90">
              Levana Studio merupakan brand fashion hijab yang menghadirkan mini pashmina untuk melengkapi gaya sehari-hari. Dengan desain simpel, praktis, dan compact, Levana menawarkan pashmina yang nyaman dan mudah dipadukan dengan berbagai gaya aktif anak muda.
            </p>
            <div className="mt-auto flex items-center justify-between border-t border-white/20 pt-5">
              <span className="text-2xs tracking-caps uppercase">Cerita &amp; Komitmen</span>
              <Link href="/about" className="btn btn-sm border border-white/40 text-white hover:bg-surface/10">Pelajari Cerita Kami <ArrowRight size={14} /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Ajakan mencoba Levana Style AI — pratinjau percakapan (tanpa foto & tanpa kartu kotak).
const VINE_STEPS = [
  { title: "Jawab 7 pertanyaan ringan", text: "Aktivitas, bentuk wajah, undertone, dan outfit favoritmu." },
  { title: "Dapatkan gaya & shade yang pas", text: "Rekomendasi gaya hijab dan warna yang paling serasi untukmu." },
  { title: "Ikuti cara pakainya", text: "Tutorial langkah demi langkah, plus tanya-jawab lanjutan dengan AI." },
];

function ChatPreview() {
  return (
    <Link href="/style" aria-label="Mulai konsultasi dengan Levana Style AI" className="group relative mx-auto block w-full max-w-[480px] py-6">
      {/* soft organic backdrop */}
      <svg viewBox="0 0 480 420" preserveAspectRatio="none" className="absolute inset-0 -z-0 size-full" aria-hidden="true">
        <path d="M60 70C120 10 300 0 400 50s96 170 50 250-170 120-290 92S-20 290 8 200 0 130 60 70Z" fill="var(--color-surface)" opacity=".75" />
      </svg>
      <div className="relative space-y-3 px-5 sm:px-8" aria-hidden="true">
        <div className="flex items-end gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-serif text-sm text-white">L</span>
          <p className="max-w-[80%] rounded-2xl rounded-bl-sm bg-surface px-4 py-2.5 text-sm text-ink shadow-sm">Hai! Biasanya kamu pakai hijab untuk aktivitas apa?</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5 pl-10">
          {["📚 Kuliah harian", "🎤 Presentasi", "☕ Nugas di kafe"].map((c, i) => (
            <span key={c} className={i === 0 ? "rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white" : "rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink-2"}>{c}</span>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-serif text-sm text-white">L</span>
          <p className="max-w-[80%] rounded-2xl rounded-bl-sm bg-surface px-4 py-2.5 text-sm text-ink shadow-sm">Kalau undertone kulitmu, cenderung hangat atau sejuk?</p>
        </div>
        <div className="flex justify-end pl-10">
          <span className="rounded-2xl rounded-br-sm bg-brand px-4 py-2.5 text-sm text-white">Hangat, agak sawo matang</span>
        </div>
        <div className="flex items-end gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-serif text-sm text-white">L</span>
          <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-brand/20 bg-surface px-4 py-3 text-sm text-ink shadow-md">
            <p className="text-2xs font-semibold tracking-caps text-brand-hover uppercase">Gaya yang cocok untukmu</p>
            <p className="mt-1 font-serif text-xl">Drape Bahu Santai</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
              <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#d49a9a]" /> Shade Mawar Dusty</span>
              <span>±2 menit · 2 jarum</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 pl-10 text-xs text-ink-3">
          <span className="flex gap-1" aria-hidden="true">
            {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-ink-3/60 motion-reduce:animate-none" style={{ animationDelay: `${i * 0.15}s` }} />)}
          </span>
          Menyiapkan cara pakainya…
        </div>
      </div>
    </Link>
  );
}

function StyleAiInvite() {
  return (
    <section id="gaya" className="relative scroll-mt-32 overflow-hidden bg-subtle">
      {/* organic top edge */}
      <svg viewBox="0 0 1440 60" preserveAspectRatio="none" className="block h-10 w-full text-canvas sm:h-14" aria-hidden="true">
        <path d="M0 0H1440V22C1200 62 960 6 720 30S240 58 0 22Z" fill="currentColor" />
      </svg>

      <div className="container-page grid items-center gap-10 py-10 lg:grid-cols-[1fr_1fr] lg:py-14">
        <div>
          <p className="eyebrow inline-flex items-center gap-1.5"><Sparkles size={14} /> Levana Style AI</p>
          <h2 className="mt-3 text-4xl leading-[1.1] sm:text-5xl">
            Bingung pakai gaya apa<br /><em className="text-brand-hover">hari ini?</em>
          </h2>
          <p className="mt-4 max-w-md text-base leading-7">
            Ngobrol sebentar dengan stylist hijab pribadimu. Style AI meracik gaya, shade, dan cara pakai mini pashmina yang paling pas untukmu.
          </p>

          <ol className="relative mt-8 max-w-md space-y-6 pl-12">
            <span className="absolute top-3 bottom-3 left-[17px] border-l-2 border-dashed border-brand/30" aria-hidden="true" />
            {VINE_STEPS.map((st, i) => (
              <li key={st.title} className="relative">
                <span className="num absolute top-0 -left-12 flex size-9 items-center justify-center rounded-full bg-brand font-serif text-base text-white ring-4 ring-subtle">{i + 1}</span>
                <p className="font-semibold text-ink">{st.title}</p>
                <p className="mt-0.5 text-sm leading-6 text-ink-2">{st.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/style" className="btn-primary btn-lg rounded-full px-7">Mulai konsultasi gaya <ArrowRight size={16} /></Link>
            <span className="text-sm text-ink-3">Gratis · ±1 menit · tanpa login</span>
          </div>
        </div>

        <ChatPreview />
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="bg-subtle py-14">
      <div className="container-page">
        <div className="mx-auto max-w-xl text-center">
          <span className="eyebrow">Informasi &amp; Bantuan</span>
          <h2 className="mt-3 text-3xl sm:text-4xl">Pertanyaan yang Sering Ditanyakan</h2>
          <p className="mt-3 text-sm leading-6">Segala hal yang ingin kamu ketahui tentang produk Mini Pashmina Levana Studio, bahan, perawatan, hingga pengiriman pesananmu.</p>
        </div>
        <div className="mt-8"><FaqList items={FAQ} /></div>
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="py-10">
      <div className="container-page">
        <div className="rounded-3xl border border-line bg-surface px-6 py-12 text-center">
          <span className="eyebrow">Siap Tampil Percaya Diri</span>
          <h2 className="mx-auto mt-4 max-w-2xl text-4xl leading-tight sm:text-5xl">
            Kuliah Nyaman dengan <em className="text-brand-hover">Mini Pashmina</em>
          </h2>
          <p className="mt-4">Modal Viscose by AirTechnology ukuran 155 × 60 cm yang ringan, praktis, dan rapi seharian di kampus.</p>
          <Link href="/shop" className="btn-primary mt-6 btn-lg">Belanja Mini Pashmina <ArrowRight size={14} /></Link>
          <div className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-6 border-t border-line pt-4 text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><Feather size={14} className="text-brand-hover" /> Modal Viscose 65–70 GSM</span>
            <span className="flex items-center gap-1.5"><Truck size={14} className="text-brand-hover" /> Kirim ke Seluruh Indonesia</span>
            <span className="flex items-center gap-1.5"><Ruler size={14} className="text-brand-hover" /> Satu Ukuran 155 × 60 cm</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage(): React.JSX.Element {
  // support links like "/#gaya"
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <PublicLayout>
      <Hero />
      <Featured />
      <BrandHighlight />
      <StyleAiInvite />
      <Faq />
      <Cta />
    </PublicLayout>
  );
}
