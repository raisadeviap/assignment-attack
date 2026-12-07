"use client";
import LegalPage from "@/components/public/LegalPage";

// Draft in plain language, describing only what this website actually does.
// Review with the Levana Studio team (and a legal advisor) before launch.
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Kebijakan Privasi"
      updated="7 Desember 2026"
      intro="Kami hanya mengumpulkan data yang dibutuhkan untuk memproses pesananmu dan menjalankan fitur di situs ini. Halaman ini menjelaskan data apa saja itu dan bagaimana kami memakainya."
      sections={[
        {
          title: "Data yang kami kumpulkan",
          body: (
            <ul>
              <li>Data akun: nama, email atau nomor WhatsApp, dan kata sandi (disimpan terenkripsi oleh penyedia autentikasi kami).</li>
              <li>Data pesanan: nama penerima, nomor HP, alamat pengiriman, produk yang dibeli, dan status pembayaran.</li>
                            <li>Jawaban kuis Levana Style AI, disimpan tanpa nama atau email untuk melatih rekomendasi.</li>
            </ul>
          ),
        },
        {
          title: "Untuk apa data dipakai",
          body: (
            <ul>
              <li>Memproses pembayaran, mengemas, dan mengirim pesananmu.</li>
              <li>Menampilkan status pesanan dan nomor resi di akunmu.</li>
                            <li>Meningkatkan rekomendasi gaya di Levana Style AI.</li>
            </ul>
          ),
        },
        {
          title: "Pihak yang menerima data",
          body: (
            <>
              <p>Kami hanya membagikan data yang diperlukan kepada mitra yang membantu pesananmu sampai:</p>
              <ul>
                <li>Penyedia pembayaran (Komerce) untuk membuat QRIS atau Virtual Account.</li>
                <li>Jasa kurir (JNE, SiCepat, atau J&amp;T) untuk mengirim paket.</li>
                <li>Penyedia server dan database (Supabase) untuk menyimpan data akun dan pesanan.</li>
              </ul>
              <p>Kami tidak menjual datamu kepada pihak mana pun.</p>
            </>
          ),
        },
        {
          title: "Penyimpanan di perangkatmu",
          body: <p>Situs ini menyimpan sebagian data di browser-mu (seperti isi keranjang dan hasil Style AI terakhir) supaya kamu tidak perlu mengulang dari awal. Data ini terhapus jika kamu membersihkan data browser.</p>,
        },
        {
          title: "Hak kamu",
          body: <p>Kamu bisa mengubah nama, nomor HP, dan alamat kapan saja di halaman Profil. Untuk meminta salinan atau penghapusan akun beserta datanya, kirim DM ke akun Instagram atau TikTok kami (tautan di bawah).</p>,
        },
      ]}
    />
  );
}
