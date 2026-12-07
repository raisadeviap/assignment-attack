import { redirect } from "next/navigation";

// Menu Pesanan kini hanya "Daftar Pesanan" & "Pengiriman"; halaman lama dialihkan.
export default function Page() {
  redirect("/admin/pesanan");
}
