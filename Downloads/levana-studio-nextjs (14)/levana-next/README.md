# Levana Studio — Next.js + Supabase + RajaOngkir

Website e-commerce Levana Studio (mini pashmina untuk mahasiswi).

- **Public website** (Beranda, Belanja, Detail Produk, Inspirasi Gaya + Levana Style AI, Panduan, Tentang Kami, Login/Daftar, Lacak Pesanan) memakai desain awal Levana Studio (Figma).
- **Area customer & admin**, Supabase, RajaOngkir, dan pembayaran Komerce/QRIS tetap memakai kode yang sudah ada.

## Cara menjalankan

1. Install Node.js 20+ (disarankan 22).
2. Install dependency:
   ```bash
   npm install
   ```
3. Buat file `.env.local` di folder utama proyek (isi dengan key milik tim):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=xxxx
   SUPABASE_SERVICE_ROLE_KEY=xxxx        # hanya di server, jangan dibagikan

   RAJAONGKIR_API_KEY=xxxx
   RAJAONGKIR_BASE_URL=...
   RAJAONGKIR_ORIGIN_ID=...

   NEXT_PUBLIC_APP_URL=http://localhost:3000
   KOMERCE_API_KEY=...
   KOMERCE_BASE_URL=...
   KOMERCE_PAYMENT_API_KEY=...
   KOMERCE_PAYMENT_BASE_URL=...
   KOMERCE_CALLBACK_API_KEY=...
   KOMERCE_CALLBACK_SECRET=...
   QRIS_PROVIDER=...
   QRISLY_API_KEY=...
   QRISLY_QRIS_ID=...
   ```
4. Jalankan:
   ```bash
   npm run dev
   ```
   Buka http://localhost:3000

## Akun owner

Akun admin tersimpan di Supabase (Auth + tabel `admins`), tidak ada akun bawaan di kode.
Untuk membuat akun owner baru atau mereset password owner:

```bash
npm run create-owner -- owner@levanastudio.id "PasswordBaru123" "Nama Owner"
```

Lalu login di `/auth`. Owner bisa menambah admin lain di **Admin → Manajemen Admin**
(API `/api/admin/create-user` sekarang hanya bisa dipanggil oleh owner yang sedang login).

## Checkout & ongkir (RajaOngkir)

- **Alamat pengiriman**: nama, No. WhatsApp (wajib, format 08…), alamat jalan, lalu cari **kelurahan/kecamatan**
  (RajaOngkir). Kota/kabupaten, provinsi, dan **kode pos terisi otomatis** dari pilihan itu.
- **Opsi pengiriman**: hanya daftar kurir + ongkir untuk tujuan yang dipilih (`components/ShippingEstimator.tsx`:
  `DestinationPicker` + `ShippingRates`).
- Tanpa `RAJAONGKIR_API_KEY` dipakai data demo (beberapa kecamatan + kode pos) dan tarif taksiran.
- Notifikasi WhatsApp otomatis belum ada (pilihannya sudah dihapus dari checkout). Untuk menambahkannya
  dibutuhkan layanan WA gateway (mis. Fonnte / Wablas / WhatsApp Cloud API).

## Pembayaran & pembatalan

- Setelah checkout, customer selalu masuk ke **`/customer/pay/<nomor pesanan>`**: QRIS (kode QR) atau
  Virtual Account, hitung mundur, dan status dicek otomatis tiap 5 detik sampai lunas.
- Pesanan yang belum dibayar bisa dibayar lagi dari **Pesanan saya → Bayar sekarang**.
- Butuh `KOMERCE_PAYMENT_API_KEY` (atau QRISLY) di `.env.local`. Tanpa key, halaman bayar menjelaskan bahwa gateway belum aktif.
- Jika gateway mengembalikan halaman bayar Komerce, tombol **"Bayar di halaman Komerce"** membukanya sebagai
  jendela pop-up. Komerce tidak punya parameter "redirect setelah bayar", jadi halaman kita yang memantau status;
  setelah lunas, pop-up ditutup otomatis dan customer kembali ke halaman bayar kita ("Pembayaran berhasil").
- **Demo tanpa gateway**: `PAYMENT_DEMO_MODE=true` di `.env.local` memunculkan tombol "Simulasikan pembayaran"
  saat API key belum diisi. Untuk sandbox Komerce, pakai tombol "Simulate Payment" di halaman Komerce. Hanya aktif jika gateway belum diisi **atau** `KOMERCE_PAYMENT_BASE_URL`
  mengarah ke sandbox (`api-sandbox…`). Otomatis mati jika base URL production. Hapus baris ini saat go-live.
- QRISLY sandbox tidak punya fitur simulasi bayar (deteksi lunas QRISLY membaca uang masuk ke QRIS toko).
  Payment API Komerce biasa (`QRIS_PROVIDER=payment`) punya tombol "Simulate Payment" di halaman bayar sandbox Komerce.
- **Pembatalan** oleh customer: `/customer/orders/<id>/cancel`, hanya untuk pesanan yang **belum dibayar**
  (dicek di server, `/api/orders/cancel`). Pesanan yang sudah dibayar diarahkan untuk menghubungi admin.
  Data pembatalan (`cancel_reason`, `cancel_code`, `refund_status`) muncul di Admin → Pesanan → Pembatalan.

## Design system

Seluruh website (public, akun customer, admin) memakai satu design system.
Dokumentasi hidup ada di **http://localhost:3000/design-system**: token, komponen asli, dan aturan do/don't.

- Token & komponen: `app/globals.css` (warna, tipografi, radius, elevasi, gerak, `.btn-*`, `.input`, `.card`, `.badge-*`, `.chip`)
- Status pesanan (label + warna): `lib/ui/status.ts` → `orderStatus()`
- Kartu produk: `components/public/ProductCard.tsx`
- Aturan singkat: pakai token (bukan hex / palet Tailwind), tombol sentence case, serif hanya untuk judul h1/h2, angka pakai `.num`, kartu tanpa bayangan.

## Struktur public website

| Lokasi | Isi |
|---|---|
| `app/page.tsx`, `app/shop`, `app/product/[id]`, `app/style`, `app/style-ai`, `app/guide`, `app/about`, `app/auth`, `app/register`, `app/tracking` | Halaman public |
| `components/public/` | Header/footer (`PublicLayout`), kartu produk, FAQ, Style AI, komponen form |
| `lib/public/catalog.ts` + `app/api/catalog/route.ts` | Ambil produk aktif dari `menus` (fallback `products`) lewat API server, jadi pengunjung yang belum login tetap bisa melihat produk walau RLS `menus` hanya untuk user login |
| `lib/public/session.tsx` | Status login, jumlah keranjang, wishlist, tambah ke keranjang (Supabase) |
| `lib/public/content.ts` | Konten statis: testimoni, lookbook, panduan perawatan & pengiriman, FAQ |
| `lib/levanaAI/` | Levana Style AI buatan sendiri (Naive Bayes + NLP Bahasa Indonesia), tanpa API key |
| `app/globals.css` | Design token & kelas UI public (dibatasi `.levana-public`, tidak mengubah tampilan admin/customer) |

## Area customer

- Semua halaman customer (`/customer/*`) memakai header, footer, dan sidebar akun yang sama dengan public website (`PublicLayout` + `components/public/AccountSidebar.tsx`).
- `/customer/dashboard` sekarang halaman **Ringkasan Akun** (statistik pesanan, pesanan terbaru, akses cepat).
- `lib/public/cartMerge.ts`: keranjang memakai `cart_items.menu_id` di semua halaman; database jadi acuan jumlah, detail produk & harga diambil dari `menus`.
- Wishlist mengambil nama/harga/foto produk asli dari `menus`.
- Checkout dengan keranjang kosong kembali ke halaman keranjang (tidak ada lagi produk contoh).

## Levana Style AI

AI berjalan langsung di browser, tidak memakai layanan AI luar dan tidak butuh API key.
Feedback 👍/👎 disimpan di browser. Jika ingin feedback semua pengguna ikut melatih AI,
buat tabel opsional ini di Supabase (SQL Editor). Tanpa tabel ini AI tetap berjalan normal.

```sql
create table if not exists public.style_match_results (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  user_id uuid references auth.users(id) on delete set null,
  occasion text,
  style_preference text,
  color_preference text,
  style_key text,
  shade_key text,
  runner_up text,
  answers jsonb,
  source text,
  result_product_id text,
  feedback smallint,          -- 1 = cocok, -1 = kurang cocok
  created_at timestamptz default now()
);

alter table public.style_match_results enable row level security;
create policy "style results readable"   on public.style_match_results for select using (true);
create policy "style results insertable" on public.style_match_results for insert with check (true);
create policy "style results feedback"   on public.style_match_results for update using (true) with check (true);
```

## Kecepatan & foto produk

Dulu foto produk dari admin disimpan **di dalam database** (base64), sehingga setiap halaman mengunduh puluhan MB.
Sekarang:

- Foto baru dari admin dikecilkan di browser (maks 1600px, WebP) lalu disimpan ke **Supabase Storage** bucket `product-images`; database hanya menyimpan link.
- `/api/catalog` tidak lagi mengirim foto base64; foto lama dilayani lewat `/api/catalog/image/...` (dikecilkan + di-cache).
- Katalog & data login di-cache di browser, jadi pindah halaman tidak mengambil ulang data.

### Sekali saja: pindahkan foto lama ke Storage

```bash
npm run migrate:images -- --dry-run   # lihat dulu apa yang akan dipindah
npm run migrate:images                # jalankan (aman diulang)
```

Script membuat bucket `product-images` (public) jika belum ada. Butuh `SUPABASE_SERVICE_ROLE_KEY` di `.env.local`.

### Izinkan admin mengunggah foto (Supabase → SQL Editor)

```sql
create policy "Admin upload foto produk" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (select 1 from public.admins a where a.auth_user_id = auth.uid())
  );
```

Tanpa policy ini upload tetap berhasil, tetapi foto (versi kecil) disimpan di database dan muncul peringatan di console.

### Catatan

- `npm run dev` meng-compile setiap halaman saat pertama dibuka (bisa 5–20 detik, terutama di Windows). Untuk menilai kecepatan asli pakai `npm run build` lalu `npm start`.
- Pilih region Supabase terdekat (Singapore `ap-southeast-1`) agar setiap panggilan database lebih cepat dari Indonesia.

## Produk tidak muncul?

Buka console browser (F12). Jika ada pesan `[Levana] Katalog kosong`, cek:
1. Ada produk **aktif** di tabel `menus` (menu Kelola Produk di admin).
2. `SUPABASE_SERVICE_ROLE_KEY` sudah diisi di `.env.local` (dipakai `/api/catalog`, hanya di server).
3. Alternatif tanpa service key: izinkan pengunjung membaca produk aktif:
   ```sql
   create policy "Public can read active menus" on public.menus
     for select to anon using (is_active is distinct from false);
   ```

## Keamanan (WAJIB sebelum go-live)

### 1. Jalankan kunci database (RLS) — sekali saja
Buka **Supabase → SQL Editor**, tempel seluruh isi `supabase/security.sql`, lalu **Run**.
Skrip ini aman dijalankan ulang. Isinya:
- customer hanya bisa melihat/membuat data **miliknya sendiri**, dan **tidak bisa** menandai pesanan lunas, mengubah total, menambah resi, atau mengubah harga;
- hanya admin (tabel `admins`) yang bisa mengubah produk, pesanan, pengiriman; hanya owner yang mengelola admin;
- bucket foto `product-images`: publik hanya bisa melihat, hanya admin yang bisa upload;
- nomor pesanan dibuat unik; kolom `admins.password` dikosongkan.

> Langkah 1 skrip **menghapus semua policy lama** di tabel toko (policy lama yang longgar akan membatalkan kunci baru).
> Kalau di panel *Messages* muncul `CHECK THIS`, berarti nama kolom di database berbeda — sesuaikan baris itu lalu jalankan lagi.

### 2. Variabel server (jangan pernah `NEXT_PUBLIC_`)
| Variabel | Fungsi |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | **wajib** — route server (pembayaran, pembatalan, lacak pesanan) memakainya; RLS memblokir kunci anon |
| `PAYMENT_TOKEN_SECRET` | disarankan — string acak panjang untuk menandatangani token pembayaran (`openssl rand -base64 48`) |
| `KOMERCE_CALLBACK_API_KEY` | verifikasi tanda tangan webhook pembayaran |

### 3. Yang sudah diamankan di kode
- **Harga tidak bisa dimanipulasi:** `/api/payment/create` menghitung ulang total dari harga di database (× jumlah) − voucher valid + ongkir yang dicek ulang ke RajaOngkir + biaya layanan. Total dari browser diabaikan.
- **Status lunas tidak bisa dipalsukan:** saat kode bayar dibuat, server menandatangani (HMAC) pasangan *payment id + nomor pesanan*. `/api/payment/status` hanya menandai lunas bila tanda tangannya cocok. Route lama `/api/payment` (tanpa login, bisa set "Lunas") dihapus.
- **Hanya pemilik pesanan** yang bisa membuat kode bayar, membatalkan, atau konfirmasi "Paket diterima" (lewat route server dengan token login).
- **Lacak pesanan** lewat `/api/tracking`: hanya pencocokan persis, nama pembeli disamarkan, dibatasi 20 permintaan/menit per IP. Nomor pesanan baru acak 6 karakter (bukan 4 angka).
- **Injeksi filter Supabase** ditutup (input tidak lagi disisipkan ke `.or(...)`), wildcard `%`/`_` di pencarian email di-escape (mencegah `o%@x` dianggap owner).
- **Password admin** tidak disimpan/ditampilkan lagi; aturan password admin minimal 8 karakter berisi huruf & angka.
- **Redirect setelah login** hanya ke halaman di situs ini (tidak bisa dibelokkan ke situs lain).
- **Upload foto** hanya JPG/PNG/WEBP maks 5 MB, dan foto selalu di-encode ulang di browser (SVG/HTML ditolak).
- **Header keamanan** di `next.config.ts`: Content-Security-Policy, anti-clickjacking (`frame-ancestors 'none'`), `nosniff`, Referrer-Policy, Permissions-Policy, HSTS (production).
- Input ongkir dibatasi ke kurir yang dikenal; panjang teks checkout dibatasi.

### 4. Disarankan berikutnya
- Aktifkan **konfirmasi email** & **CAPTCHA** di Supabase Auth (Authentication → Settings) untuk mencegah pendaftaran/login massal.
- Login dengan nomor WhatsApp saat ini membuat alamat `wa<nomor>@gmail.com` — alamat itu bisa saja milik orang lain dan reset sandi tidak akan sampai. Sebaiknya pakai Supabase Phone Auth (OTP) atau domain sendiri.
- Rate limit di `/api/tracking` disimpan di memori server; untuk banyak server gunakan penyimpanan bersama (mis. Upstash Redis).
- Jangan commit `.env.local`; rotasi kunci bila pernah bocor.
