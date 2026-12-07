"use client";
import LegalPage from "@/components/public/LegalPage";

// Draft in plain language, matching how ordering works on this website.
// Review with the Levana Studio team (and a legal advisor) before launch.
export default function TermsPage() {
  return (
    <LegalPage
      title="Syarat & Ketentuan"
      updated="7 Desember 2026"
      intro="Dengan membuat akun atau berbelanja di Levana Studio, kamu menyetujui ketentuan berikut. Kami menulisnya sesingkat dan sejelas mungkin."
      sections={[
        {
          title: "Akun",
          body: <p>Kamu bertanggung jawab menjaga kerahasiaan kata sandi akunmu. Pastikan nama, nomor HP, dan alamat yang kamu isi benar supaya pesanan bisa sampai.</p>,
        },
        {
          title: "Harga & voucher",
          body: <p>Harga yang tampil sudah dalam Rupiah. Ongkos kirim dihitung otomatis saat checkout sesuai alamat dan kurir yang kamu pilih, ditambah biaya layanan yang tertera di ringkasan pembayaran. Voucher hanya berlaku sesuai ketentuan yang tertulis saat promo berjalan.</p>,
        },
        {
          title: "Pembayaran",
          body: <p>Pembayaran dilakukan lewat QRIS atau Virtual Account. Setiap kode pembayaran punya batas waktu; jika lewat, kamu bisa membuat kode baru dari halaman pesanan. Pesanan baru diproses setelah pembayaran terverifikasi.</p>,
        },
        {
          title: "Pembatalan",
          body: <p>Pesanan yang belum dibayar bisa kamu batalkan sendiri dari menu Pesanan Saya. Pesanan yang sudah dibayar tidak bisa dibatalkan lewat situs; kirim DM ke Instagram atau TikTok kami jika ada kendala.</p>,
        },
        {
          title: "Pengiriman",
          body: <p>Pesanan dikemas dari studio kami di Jakarta Selatan lalu diserahkan ke kurir pilihanmu. Nomor resi akan muncul di Pesanan Saya. Estimasi waktu sampai mengikuti layanan kurir.</p>,
        },
        {
          title: "Levana Style AI",
          body: <p>Rekomendasi gaya dan warna dari Style AI bersifat saran untuk membantumu memilih, bukan jaminan hasil.</p>,
        },
      ]}
    />
  );
}
