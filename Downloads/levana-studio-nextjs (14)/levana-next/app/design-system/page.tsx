"use client";
// Levana Design System — living documentation.
// Everything on this page is rendered with the real tokens (app/globals.css) and the real
// components, so it can never drift from what the website actually uses.

import React, { useEffect, useState } from "react";
import clsx from "clsx";
import { Check, ChevronRight, Heart, Minus, Package, Search, ShoppingBag, X } from "lucide-react";
import PublicLayout from "@/components/public/PublicLayout";
import { ProductCard } from "@/components/public/ProductCard";
import { Breadcrumb, EmptyState } from "@/components/public/ui";
import type { CatalogProduct } from "@/lib/public/catalog";
import { TONE_BADGE, orderStatus } from "@/lib/ui/status";

const SECTIONS = [
  ["prinsip", "Prinsip"],
  ["warna", "Warna"],
  ["tipografi", "Tipografi"],
  ["spasi", "Spasi & layout"],
  ["bentuk", "Radius & elevasi"],
  ["komponen", "Komponen"],
  ["pola", "Pola halaman"],
  ["gerak", "Gerak & ikon"],
  ["aturan", "Do & don't"],
] as const;

const NEUTRALS = [
  ["canvas", "Latar halaman"],
  ["surface", "Kartu, input, tabel, dialog"],
  ["subtle", "Isian tenang: kepala tabel, hover, chip"],
  ["line", "Garis tipis & pemisah"],
  ["line-strong", "Border input, hover border"],
  ["ink-3", "Teks tersier, placeholder, ikon"],
  ["ink-2", "Teks sekunder"],
  ["ink", "Teks utama"],
] as const;
const BRAND = [
  ["brand", "Aksi utama, state aktif, link"],
  ["brand-hover", "Hover / ditekan"],
  ["brand-soft", "Tint: item terpilih, info promo"],
] as const;
const STATUS = [
  ["success", "Selesai, dibayar, aktif"],
  ["warning", "Menunggu, stok menipis"],
  ["danger", "Dibatalkan, error, hapus"],
  ["info", "Dikemas, dikirim"],
] as const;

const TYPE_SCALE: [string, string, string, string][] = [
  ["text-5xl", "48 / 56", "Serif 500", "Hero (desktop)"],
  ["text-4xl", "36 / 44", "Serif 500", "Judul halaman besar"],
  ["text-3xl", "30 / 38", "Serif 500", "Judul halaman"],
  ["text-2xl", "24 / 32", "Serif 500", "Judul section"],
  ["text-xl", "20 / 28", "Sans 600", "Judul kartu besar"],
  ["text-lg", "18 / 28", "Sans 400", "Lead paragraph"],
  ["text-base", "16 / 26", "Sans 400", "Teks utama"],
  ["text-sm", "14 / 22", "Sans 400–500", "Teks UI, tombol, sel tabel"],
  ["text-xs", "12 / 18", "Sans 400", "Caption, bantuan"],
  ["text-2xs", "11 / 16", "Sans 500, caps", "Overline, kepala tabel"],
];

const SAMPLE: CatalogProduct = {
  id: "contoh",
  name: "Mini Pashmina Sage Lembut",
  color: "Sage Lembut",
  colorHex: "#8fa48a",
  tone: "COOL",
  category: "Mini Pashmina",
  material: "Modal Viscose",
  sizeText: "155 × 60 cm",
  description: "",
  shortDesc: "Nuansa dedaunan sejuk yang menenangkan untuk hari padat.",
  badge: "Baru",
  price: 119000,
  comparePrice: null,
  stock: 18,
  imageUrl: "/images/product-sage.png",
  gallery: [],
  createdAt: null,
};

function useTokenValue(name: string) {
  const [value, setValue] = useState("");
  useEffect(() => {
    setValue(getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim());
  }, [name]);
  return value;
}

function Swatch({ token, usage, dark }: { token: string; usage: string; dark?: boolean }) {
  const value = useTokenValue(`color-${token}`);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className={clsx("flex h-20 items-end p-3 text-xs", dark ? "text-white" : "text-ink-2")} style={{ background: `var(--color-${token})` }}>
        <span className="num">{value}</span>
      </div>
      <div className="p-3">
        <p className="text-sm font-medium text-ink">{token}</p>
        <p className="mt-0.5 text-xs text-ink-3">{usage}</p>
      </div>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-14 first:border-t-0 first:pt-0" data-no-reveal>
      <h2 className="title-section">{title}</h2>
      {intro && <p className="mt-3 max-w-2xl text-base text-ink-2">{intro}</p>}
      <div className="mt-8">{children}</div>
    </section>
  );
}

function Sub({ title, children, note }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="mt-10 first:mt-0">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {note && <p className="mt-1 text-sm text-ink-3">{note}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function Spec({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
          <dt className="text-ink-3">{k}</dt>
          <dd className="text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function DesignSystemPage() {
  const [tab, setTab] = useState("Semua");
  return (
    <PublicLayout>
      <div className="container-page pt-6 pb-24">
        <Breadcrumb items={[{ label: "Design System" }]} />
        <header className="mt-6 max-w-3xl">
          <p className="eyebrow">Levana Design System · v1.0</p>
          <h1 className="title-page mt-3">Satu bahasa visual untuk website, akun, dan admin.</h1>
          <p className="lead mt-4">
            Token, komponen, dan aturan yang dipakai di seluruh Levana Studio. Halaman ini dirender dengan komponen asli, jadi apa yang kamu lihat di sini
            sama persis dengan yang dipakai di website.
          </p>
        </header>

        <div className="mt-12 grid gap-12 lg:grid-cols-[200px_minmax(0,1fr)]">
          <nav className="hidden lg:block" aria-label="Isi">
            <ul className="sticky top-24 space-y-1 text-sm">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="block rounded-sm px-3 py-1.5 text-ink-2 transition-colors hover:bg-subtle hover:text-ink">{label}</a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0">
            <Section id="prinsip" title="Prinsip" intro="Empat aturan yang dipakai untuk memutuskan setiap detail. Kalau ragu, kembali ke sini.">
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["Tenang", "Satu warna aksen, banyak ruang kosong. Hierarki dibuat dari ukuran dan berat huruf, bukan dari warna atau dekorasi."],
                  ["Konsisten", "Setiap nilai berasal dari token. Komponen yang sama selalu terlihat dan berperilaku sama di website, akun, dan admin."],
                  ["Konten dulu", "Foto produk dan informasi adalah pusat perhatian. UI mundur ke belakang: border tipis, tanpa bayangan berat."],
                  ["Mudah diakses", "Kontras teks minimal 4.5:1, ukuran teks minimal 11px, target sentuh minimal 32px, fokus keyboard selalu terlihat."],
                ].map(([t, d], i) => (
                  <div key={t} className="card p-6">
                    <p className="num text-sm text-ink-3">0{i + 1}</p>
                    <h3 className="mt-2 text-lg font-semibold text-ink">{t}</h3>
                    <p className="mt-2 text-sm leading-6 text-ink-2">{d}</p>
                  </div>
                ))}
              </div>
            </Section>

            <Section id="warna" title="Warna" intro="Netral hangat untuk hampir semua permukaan, burgundy sebagai satu-satunya aksen, dan empat warna status yang hanya dipakai untuk status.">
              <Sub title="Netral">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {NEUTRALS.map(([t, u]) => <Swatch key={t} token={t} usage={u} dark={t.startsWith("ink")} />)}
                </div>
              </Sub>
              <Sub title="Brand" note="Maksimal satu tombol primary per area. Burgundy tidak dipakai untuk dekorasi atau latar besar selain hero/CTA.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {BRAND.map(([t, u]) => <Swatch key={t} token={t} usage={u} dark={t !== "brand-soft"} />)}
                </div>
              </Sub>
              <Sub title="Status" note="Selalu berpasangan: teks/ikon memakai warna penuh, latar memakai versi -soft.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {STATUS.map(([t, u]) => (
                    <div key={t} className="overflow-hidden rounded-xl border border-line bg-surface">
                      <div className="flex h-20 items-center justify-center" style={{ background: `var(--color-${t}-soft)` }}>
                        <span className={TONE_BADGE[t]}>{t}</span>
                      </div>
                      <div className="p-3">
                        <p className="text-sm font-medium text-ink">{t} / {t}-soft</p>
                        <p className="mt-0.5 text-xs text-ink-3">{u}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Sub>
              <Sub title="Cara pakai di kode">
                <Spec rows={[["Teks", "text-ink · text-ink-2 · text-ink-3 · text-brand"], ["Latar", "bg-canvas · bg-surface · bg-subtle · bg-brand-soft"], ["Garis", "border-line · border-line-strong · divide-line"], ["Status", "text-success + bg-success-soft (dst.)"], ["Dilarang", "Hex langsung (bg-[#…]), palet Tailwind (bg-amber-50), gradient"]]} />
              </Sub>
            </Section>

            <Section id="tipografi" title="Tipografi" intro="DM Sans untuk semua teks UI dan angka. Playfair Display hanya untuk judul halaman dan judul section (h1, h2), mulai 24px.">
              <div className="card divide-y divide-line">
                {TYPE_SCALE.map(([cls, size, font, use]) => (
                  <div key={cls} className="grid items-baseline gap-2 px-5 py-4 md:grid-cols-[1fr_220px]">
                    <p className={clsx(cls, "truncate text-ink", font.startsWith("Serif") && "font-serif font-medium", font.includes("600") && "font-semibold", font.includes("caps") && "font-medium tracking-caps uppercase")}>
                      {font.includes("caps") ? "Overline label" : "Mini pashmina untuk kampus"}
                    </p>
                    <p className="text-xs text-ink-3"><span className="text-ink-2">{cls}</span> · {size}px · {font} · {use}</p>
                  </div>
                ))}
              </div>
              <Sub title="Aturan">
                <Spec rows={[
                  ["Berat huruf", "400 (teks), 500 (label, tombol, judul serif), 600 (judul kecil, angka penting). Tidak ada bold 700+."],
                  ["Huruf kapital", "Hanya untuk overline 11px dan kepala tabel (tracking-caps). Tombol, link, nav, dan breadcrumb selalu sentence case."],
                  ["Angka", "Harga, jumlah, dan kode pesanan memakai sans + .num (tabular figures), tidak pernah serif atau monospace."],
                  ["Panjang baris", "Paragraf maksimal ~70 karakter (max-w-2xl)."],
                ]} />
              </Sub>
            </Section>

            <Section id="spasi" title="Spasi & layout" intro="Grid 4px. Semua jarak memakai kelipatan 4 (Tailwind spacing).">
              <div className="card p-6">
                {[4, 8, 12, 16, 24, 32, 48, 64, 96].map((v) => (
                  <div key={v} className="flex items-center gap-4 py-1.5">
                    <span className="num w-12 text-right text-xs text-ink-3">{v}px</span>
                    <span className="h-3 rounded-xs bg-brand/80" style={{ width: v * 2 }} />
                  </div>
                ))}
              </div>
              <Sub title="Layout">
                <Spec rows={[
                  ["Container", ".container-page · max 1200px · padding 20 / 32 / 48px (mobile / tablet / desktop)"],
                  ["Section", ".section · 64px mobile, 96px desktop"],
                  ["Kartu", "padding 24px (20px di mobile); jarak antar kartu 16–24px"],
                  ["Header", "tinggi 64px, sticky, border bawah 1px"],
                  ["Admin", "sidebar 264px putih + konten di canvas, padding 32px"],
                ]} />
              </Sub>
            </Section>

            <Section id="bentuk" title="Radius & elevasi" intro="Tiga radius dan dua tingkat bayangan. Kartu tidak memakai bayangan: cukup border tipis.">
              <div className="grid gap-4 sm:grid-cols-4">
                {[["rounded-xs", "4px", "Swatch, tag kecil"], ["rounded-sm", "8px", "Tombol, input, chip"], ["rounded-xl", "12px", "Kartu, panel, gambar"], ["rounded-3xl", "16px", "Dialog, drawer"]].map(([c, v, u]) => (
                  <div key={c} className="text-sm">
                    <div className={clsx("h-20 border border-line-strong bg-surface", c)} />
                    <p className="mt-3 font-medium text-ink">{c} · {v}</p>
                    <p className="text-xs text-ink-3">{u}</p>
                  </div>
                ))}
              </div>
              <div className="mt-10 grid gap-6 sm:grid-cols-3">
                <div className="card p-5 text-sm"><p className="font-medium text-ink">Datar</p><p className="mt-1 text-ink-3">.card: border line, tanpa bayangan. Default untuk semua kartu dan panel.</p></div>
                <div className="rounded-xl border border-line bg-surface p-5 text-sm shadow-md"><p className="font-medium text-ink">Mengambang</p><p className="mt-1 text-ink-3">shadow-md: menu, popover, toast.</p></div>
                <div className="rounded-3xl bg-surface p-5 text-sm shadow-xl"><p className="font-medium text-ink">Dialog</p><p className="mt-1 text-ink-3">shadow-xl + rounded-3xl: modal dan drawer.</p></div>
              </div>
            </Section>

            <Section id="komponen" title="Komponen" intro="Semua contoh di bawah adalah komponen asli yang dipakai di halaman.">
              <Sub title="Tombol" note="Tiga varian, tiga ukuran. Sentence case, satu ikon maksimal, tidak ada tombol kapital.">
                <div className="card space-y-5 p-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <button className="btn-primary">Tambahkan ke keranjang</button>
                    <button className="btn-secondary">Lihat detail</button>
                    <button className="btn-ghost">Batal</button>
                    <button className="btn-danger">Hapus</button>
                    <button className="btn-primary" disabled>Nonaktif</button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button className="btn-primary btn-sm">Kecil · 32px</button>
                    <button className="btn-primary">Default · 40px</button>
                    <button className="btn-primary btn-lg">Besar · 48px</button>
                    <button className="btn-icon" aria-label="Cari"><Search size={18} strokeWidth={1.75} /></button>
                  </div>
                  <Spec rows={[["Kelas", ".btn-primary · .btn-secondary · .btn-ghost · .btn-danger · .btn-icon + .btn-sm / .btn-lg"], ["Kapan besar", "CTA utama halaman dan tombol form lebar penuh (login, checkout)"]]} />
                </div>
              </Sub>

              <Sub title="Form" note="Label di atas field, teks bantuan di bawah. Fokus memakai ring burgundy tipis.">
                <div className="card grid gap-5 p-6 md:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="ds-name">Nama lengkap</label>
                    <input id="ds-name" className="input" placeholder="Anisa Safira" />
                    <p className="field-help">Sesuai nama penerima paket.</p>
                  </div>
                  <div>
                    <label className="label" htmlFor="ds-email">Email</label>
                    <input id="ds-email" className="input input-error" defaultValue="anisa@" />
                    <p className="field-error">Format email belum benar.</p>
                  </div>
                  <div>
                    <label className="label" htmlFor="ds-city">Kota</label>
                    <select id="ds-city" className="input"><option>Jakarta Selatan</option><option>Depok</option></select>
                  </div>
                  <div>
                    <label className="label" htmlFor="ds-qty">Jumlah</label>
                    <div className="flex h-11 w-max items-center rounded-sm border border-line-strong bg-surface">
                      <button className="flex size-10 items-center justify-center text-ink-2" aria-label="Kurangi"><Minus size={15} /></button>
                      <span id="ds-qty" className="num w-8 text-center text-sm font-medium">1</span>
                      <button className="flex size-10 items-center justify-center text-ink-2" aria-label="Tambah">+</button>
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-ink"><input type="checkbox" defaultChecked className="size-4 accent-brand" /> Simpan alamat untuk checkout berikutnya</label>
                </div>
              </Sub>

              <Sub title="Badge & status" note="Status pesanan selalu lewat orderStatus() supaya label dan warnanya sama di akun dan admin.">
                <div className="card space-y-4 p-6">
                  <div className="flex flex-wrap gap-2">
                    {["pending", "processing", "shipped", "delivered", "completed", "cancelled"].map((s) => {
                      const { label, tone } = orderStatus(s);
                      return <span key={s} className={TONE_BADGE[tone]}>{label}</span>;
                    })}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="badge-neutral">Netral</span>
                    <span className="badge-brand">Hemat 20%</span>
                  </div>
                </div>
              </Sub>

              <Sub title="Chip & tab" note="Chip untuk filter (pilihan aktif = ink). Tab untuk berpindah tampilan dalam satu halaman.">
                <div className="card space-y-6 p-6">
                  <div className="flex flex-wrap gap-2">
                    {["Semua", "Warm tone", "Cool tone", "Netral"].map((c) => (
                      <button key={c} onClick={() => setTab(c)} className={clsx("chip", tab === c && "border-ink bg-ink text-white hover:border-ink hover:text-white")}>{c}</button>
                    ))}
                  </div>
                  <div className="flex gap-6 border-b border-line text-sm">
                    {["Semua pesanan", "Menunggu bayar", "Dikirim"].map((t, i) => (
                      <span key={t} className={clsx("-mb-px border-b-2 pb-3", i === 0 ? "border-ink font-medium text-ink" : "border-transparent text-ink-3")}>{t}</span>
                    ))}
                  </div>
                </div>
              </Sub>

              <Sub title="Kartu produk" note="Foto + teks di bawah, tanpa kotak. Maksimal satu badge di foto.">
                <div className="grid max-w-xl grid-cols-2 gap-6">
                  <ProductCard item={SAMPLE} />
                  <ProductCard item={{ ...SAMPLE, id: "contoh-2", color: "Burgundy Elegan", colorHex: "#7a0f12", imageUrl: "/images/product-burgundy.png", badge: null, stock: 80, comparePrice: 149000 }} />
                </div>
              </Sub>

              <Sub title="Navigasi">
                <div className="card space-y-6 p-6">
                  <Breadcrumb items={[{ label: "Belanja", href: "/shop" }, { label: "Sage Lembut" }]} />
                  <div className="w-64 space-y-1 text-sm">
                    <span className="flex items-center gap-3 rounded-sm bg-brand-soft px-3 py-2.5 font-medium text-brand"><Package size={16} strokeWidth={1.75} /> Item aktif</span>
                    <span className="flex items-center gap-3 rounded-sm px-3 py-2.5 text-ink-2"><Heart size={16} strokeWidth={1.75} /> Item biasa</span>
                  </div>
                </div>
              </Sub>

              <Sub title="Tabel">
                <div className="card overflow-hidden">
                  <table className="table-base">
                    <thead className="border-b border-line bg-subtle">
                      <tr>{["Pesanan", "Pelanggan", "Total", "Status"].map((h) => <th key={h} className="label-caps px-4 py-3 font-medium">{h}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {[["LVN-98421", "Anisa Safira", 134000, "shipped"], ["LVN-98422", "Syifa Aulia", 119000, "pending"]].map(([id, n, t, s]) => {
                        const st = orderStatus(s);
                        return (
                          <tr key={String(id)} className="hover:bg-subtle/60">
                            <td className="num px-4 py-3 font-medium text-brand">{id}</td>
                            <td className="px-4 py-3 text-ink">{n}</td>
                            <td className="num px-4 py-3 text-ink">Rp {Number(t).toLocaleString("id-ID")}</td>
                            <td className="px-4 py-3"><span className={TONE_BADGE[st.tone]}>{st.label}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Sub>

              <Sub title="Umpan balik">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="card"><EmptyState icon={ShoppingBag} title="Keranjang masih kosong" text="Pilih warna favoritmu dulu." action={<button className="btn-primary">Mulai belanja</button>} /></div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-md"><Check size={16} className="text-[#9fd4b4]" /> Ditambahkan ke keranjang <X size={14} className="ml-auto opacity-70" /></div>
                    <p className="rounded-sm bg-success-soft px-4 py-3 text-sm text-success">Profil berhasil disimpan.</p>
                    <p className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">Pembayaran gagal. Coba metode lain.</p>
                    <p className="rounded-sm bg-brand-soft px-4 py-3 text-sm text-ink-2">Diskon 10% dengan kode <span className="font-medium text-brand">HELLOMINI</span>.</p>
                  </div>
                </div>
              </Sub>
            </Section>

            <Section id="pola" title="Pola halaman" intro="Susunan yang sama dipakai berulang supaya pengguna langsung paham.">
              <Spec rows={[
                ["Halaman konten", "Breadcrumb → overline (eyebrow) → judul serif → lead → konten. Section berganti latar canvas / subtle."],
                ["Halaman akun", "Breadcrumb → sidebar akun 216px (Akun, Pesanan, Wishlist, Keluar) → kartu konten."],
                ["Halaman admin", "Sidebar putih 264px → judul h1 serif → kartu statistik netral → filter → tabel dalam kartu."],
                ["Form", "Satu kolom, label di atas, tombol primary lebar penuh di bawah; tombol sekunder di bawahnya."],
                ["Kosong / error", "EmptyState: ikon dalam lingkaran subtle, judul, satu kalimat, satu tombol."],
              ]} />
            </Section>

            <Section id="gerak" title="Gerak & ikon">
              <Spec rows={[
                ["Durasi", "150ms untuk hover/warna, 200–300ms untuk menu, toast, drawer. Easing: cubic-bezier(0.2, 0, 0, 1)."],
                ["Scroll reveal", "Satu gerakan saja: fade + naik 12px, stagger 60ms. Konten yang sudah terlihat saat halaman dibuka tidak dianimasikan."],
                ["Tidak dipakai", "Hover yang mengangkat/membesarkan kartu, bounce, glow, parallax berlebihan."],
                ["Reduced motion", "Semua animasi mati otomatis jika pengguna mengaktifkan reduce motion."],
                ["Ikon", "lucide-react, garis 1.75, ukuran 16px (dalam teks/tombol) atau 20px (header). Warna mengikuti teks (ink-2/ink-3)."],
              ]} />
            </Section>

            <Section id="aturan" title="Do & don't" intro="Daftar cek sebelum menambah UI baru — terutama untuk menghindari tampilan yang terasa generik atau 'template AI'.">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="card p-6">
                  <p className="flex items-center gap-2 text-sm font-semibold text-success"><Check size={16} /> Lakukan</p>
                  <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
                    {["Pakai token: text-ink-2, bg-subtle, border-line", "Satu tombol primary per area", "Kartu = border tipis, tanpa bayangan", "Sentence case untuk tombol, link, menu", "Angka dengan .num (tabular)", "Status lewat orderStatus() + badge", "Beri ruang: section 64–96px"].map((t) => (
                      <li key={t} className="flex gap-2"><ChevronRight size={16} className="mt-0.5 shrink-0 text-ink-3" />{t}</li>
                    ))}
                  </ul>
                </div>
                <div className="card p-6">
                  <p className="flex items-center gap-2 text-sm font-semibold text-danger"><X size={16} /> Hindari</p>
                  <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
                    {["Hex langsung / palet Tailwind (bg-[#fdfaf7], text-emerald-700)", "Gradient, blob blur, glassmorphism, glow", "Emoji dan ikon sparkle sebagai dekorasi", "Teks di bawah 11px atau huruf kapital berderet", "Serif untuk angka, harga, atau teks kecil", "Badge berwarna untuk hal yang bukan status", "Hover yang mengangkat atau membesarkan kartu"].map((t) => (
                      <li key={t} className="flex gap-2"><X size={16} className="mt-0.5 shrink-0 text-ink-3" />{t}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </Section>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
