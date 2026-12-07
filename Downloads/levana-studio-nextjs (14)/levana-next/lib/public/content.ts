// Editorial content for the public website (Home, Guide, FAQ).
// Keep every promise here in line with what the website actually does.
// These were database tables in the earlier Express version; the Supabase
// project doesn't have them, so they live here. Edit freely.

export type GuideItem = { id: string; title: string; content: string };

export const CARE_GUIDE: GuideItem[] = [
  { id: "cuci-tangan", title: "Cuci dengan Tangan", content: "Rendam di air dingin dengan deterjen cair lembut maksimal 10 menit. Kucek perlahan, jangan disikat." },
  { id: "jangan-diperas", title: "Jangan Diperas Kuat", content: "Tekan-tekan dengan handuk untuk menyerap air, lalu angin-anginkan di tempat teduh. Hindari pengering mesin." },
  { id: "setrika-rendah", title: "Setrika Suhu Rendah", content: "Gunakan suhu rendah–sedang dari sisi dalam kain, atau cukup di-steam. Bahan modal viscose cepat kembali rapi." },
  { id: "simpan-gulung", title: "Simpan dengan Digulung", content: "Gulung, jangan dilipat tajam, agar tidak meninggalkan bekas garis saat dibawa di tote bag." },
];

export const SHIPPING_GUIDE: GuideItem[] = [
  { id: "proses-pesanan", title: "Proses Pesanan", content: "Pesanan dikemas di studio kami di Jakarta Selatan setelah pembayaran terverifikasi. Nomor resi muncul di Pesanan Saya begitu paket diserahkan ke kurir." },
  { id: "ekspedisi", title: "Pilihan Ekspedisi", content: "Ongkir dihitung otomatis saat checkout sesuai alamat tujuanmu. Pilih JNE, SiCepat, atau J&T." },
  { id: "lacak", title: "Lacak Paket", content: "Masukkan nomor pesanan atau resi di halaman Lacak Pesanan, atau cek menu Pesanan Saya setelah login." },
  { id: "bayar", title: "Pembayaran", content: "Bayar dengan QRIS (semua e-wallet & m-banking) atau Virtual Account BCA, Mandiri, BNI, BRI, dan Permata. Status pesanan berubah otomatis setelah pembayaran berhasil." },
];

export const FAQ: GuideItem[] = [
  { id: "faq-ukuran", title: "Berapa ukuran Mini Pashmina Levana Studio dan apakah cukup untuk menutup leher dengan rapi?", content: "Mini Pashmina berukuran 155 × 60 cm. Ukuran ini dirancang khusus agar jatuh proporsional di pundak tanpa tumpukan kain yang tebal dan gerah di leher, serta tetap menutup leher dan dada atas dengan rapi menggunakan peniti atau jarum pentul favoritmu." },
  { id: "faq-bahan", title: "Bahan apa yang digunakan dan apakah mudah kusut saat disimpan di tas kuliah?", content: "Bahannya Modal Viscose (100% viscose) by AirTechnology dengan berat 65–70 GSM dan finishing double stitch, jadi ringan dibawa. Simpan dengan digulung di tote bag supaya tidak meninggalkan bekas lipatan." },
  { id: "faq-jarum", title: "Apakah butuh jarum atau peniti khusus saat memakainya?", content: "Tidak perlu. Jarum pentul atau peniti biasa sudah cukup. Untuk gaya Clean Neat Loop, satu peniti kecil di dagu sudah membuatnya rapi seharian." },
  { id: "faq-ongkir", title: "Berapa lama estimasi dan ketentuan ongkos kirim?", content: "Estimasi 1–3 hari kerja tergantung kurir yang dipilih. Ongkos kirim dihitung otomatis di checkout sesuai alamat tujuan." },
  { id: "faq-warna", title: "Bagaimana cara memilih warna yang cocok untukku?", content: "Coba Levana Style AI: jawab beberapa pertanyaan singkat tentang undertone, outfit, dan aktivitasmu, lalu kamu akan mendapat rekomendasi shade beserta cara pakainya. Kamu juga bisa membaca deskripsi tiap warna di halaman produk." },
];
