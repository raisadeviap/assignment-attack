"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminLayout from "@/components/admin/AdminLayout";
import { normalizeRoleValue } from "@/components/admin/Sidebar";
import { supabase } from "@/lib/supabase";
import {
  ShieldCheck,
  Crown,
  UserCog,
  CheckCircle2,
  Lock,
  ArrowRight,
} from "lucide-react";

const SESSION_STORAGE_KEY = "levana_admin_session";

type RoleBoundaryRow = {
  fitur: string;
  owner: string;
  staff: string;
};

const ROLE_BOUNDARIES: RoleBoundaryRow[] = [
  {
    fitur: "Manajemen Produk & Upload Foto Produk",
    owner: "Penuh (Tambah, edit, hapus, upload foto & stok)",
    staff: "Terbatas (Lihat katalog & update stok operasional)",
  },
  {
    fitur: "Manajemen Pesanan & Input Resi",
    owner: "Penuh (Proses order, resi, refund/pembatalan)",
    staff: "Operasional (Proses pesanan & input/update resi)",
  },
  {
    fitur: "Manajemen Customer",
    owner: "Penuh (Lihat omzet/belanja, riwayat & aktif/nonaktif akun)",
    staff: "Terbatas (Lihat data kontak/pengiriman tanpa kontrol status akun)",
  },
  {
    fitur: "Laporan Keuangan & Riwayat Pembayaran",
    owner: "Akses penuh seluruh laporan & rekap pendapatan",
    staff: "Dibatasi (Tidak dapat mengubah data finansial sensitif)",
  },
  {
    fitur: "Pengaturan Peran & Akun Admin",
    owner: "Penuh",
    staff: "Tidak memiliki akses",
  },
];

export default function AdminAccessBoundaryPage(): React.JSX.Element {
  const router = useRouter();
  const [role, setRole] = useState<"owner" | "staff" | null>(null);
  const [adminName, setAdminName] = useState<string>("");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [checking, setChecking] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function verifyAdmin() {
      if (typeof window === "undefined") return;

      try {
        const { data: userData } = await supabase.auth.getUser();
        const authUser = userData?.user;
        const rawSession = window.localStorage.getItem(SESSION_STORAGE_KEY);

        if (!authUser || !rawSession) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          if (active) setChecking(false);
          router.replace("/auth");
          return;
        }

        const parsed = JSON.parse(rawSession) as {
          authUserId?: string;
          email?: string;
          name?: string;
          role?: string;
        };

        const isSameUser =
          (parsed.authUserId && parsed.authUserId === authUser.id) ||
          (parsed.email &&
            authUser.email &&
            parsed.email.toLowerCase() === authUser.email.toLowerCase());

        if (!isSameUser) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          if (active) setChecking(false);
          router.replace("/auth");
          return;
        }

        const { data: adminRow } = await supabase
          .from("admins")
          .select("full_name, email, role, status")
          .eq("auth_user_id", authUser.id)
          .maybeSingle();

        if (!adminRow) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          if (active) setChecking(false);
          router.replace("/customer/akses");
          return;
        }

        if (active) {
          setRole(normalizeRoleValue(adminRow.role || parsed.role));
          setAdminName(adminRow.full_name || parsed.name || "Admin Levana");
          setAdminEmail(adminRow.email || authUser.email || "");
          setChecking(false);
        }
      } catch {
        if (active) setChecking(false);
      }
    }

    verifyAdmin();
    return () => {
      active = false;
    };
  }, [router]);

  const isOwner = role === "owner";

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
              PENGATURAN SISTEM /{" "}
              <span className="text-brand">PEMBATASAN HAK AKSES</span>
            </p>
            <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
              Pembatasan Akses Admin
            </h1>
            <p className="mt-1 text-xs text-ink-2">
              Ringkasan batasan hak akses antara Owner dan Staf Operasional di
              portal backoffice Levana Studio.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.push("/admin/customer")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            <span>Ke Manajemen Customer</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Kartu Status Sesi Aktif */}
        <section className="rounded-xl border border-line bg-surface p-5">
          {checking ? (
            <p className="text-xs text-ink-2">
              Memverifikasi sesi admin aktif...
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  {isOwner ? (
                    <Crown className="h-5 w-5" />
                  ) : (
                    <UserCog className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                    SESI AKTIF TERVERIFIKASI
                  </p>
                  <h2 className="text-lg font-medium text-ink">
                    {adminName}{" "}
                    <span className="ml-1 rounded-md border border-line bg-surface px-2 py-0.5 font-sans text-xs font-semibold text-brand">
                      {isOwner ? "Owner" : "Staf Operasional"}
                    </span>
                  </h2>
                  <p className="text-xs text-ink-2">{adminEmail}</p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-success/25 bg-success-soft px-3 py-1.5 text-xs font-semibold text-success">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {isOwner
                    ? "Hak Akses Penuh Owner"
                    : "Hak Akses Terbatas (Staf)"}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Tabel Pembatasan Hak Akses */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="border-b border-line bg-surface px-5 py-3.5">
            <h2 className="text-lg font-medium text-ink">
              Matriks Pembatasan Peran Backoffice
            </h2>
            <p className="text-xs text-ink-2">
              Perbedaan cakupan aksi yang diizinkan untuk Owner dan Staf
              Operasional.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface/70 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <th className="px-4 py-3">MODUL / FITUR</th>
                  <th className="px-4 py-3">OWNER</th>
                  <th className="px-4 py-3">STAF OPERASIONAL</th>
                </tr>
              </thead>
              <tbody>
                {ROLE_BOUNDARIES.map((item) => (
                  <tr
                    key={item.fitur}
                    className="border-b border-line last:border-0"
                  >
                    <td className="px-4 py-3.5 font-semibold text-ink">
                      {item.fitur}
                    </td>
                    <td className="px-4 py-3.5 text-ink">
                      <span className="inline-flex items-center gap-1.5 text-success">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                        <span>{item.owner}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-ink-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                        <span>{item.staff}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}