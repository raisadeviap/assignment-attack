"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Home,
  UserCheck,
  ShieldAlert,
  Lock,
  CheckCircle2,
  ArrowRight,
  LogOut,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";

const ADMIN_SESSION_KEY = "levana_admin_session";

type AccessStatus =
  | "checking"
  | "customer"
  | "admin_detected"
  | "guest";

export default function CustomerAccessBoundaryPage(): React.JSX.Element {
  const router = useRouter();
  const [status, setStatus] = useState<AccessStatus>("checking");
  const [userEmail, setUserEmail] = useState<string>("");
  const [userName, setUserName] = useState<string>("");

  useEffect(() => {
    let active = true;

    async function checkCustomerScope() {
      try {
        const { data: userData } = await supabase.auth.getUser();
        const authUser = userData?.user;

        if (!authUser) {
          if (active) setStatus("guest");
          return;
        }

        const { data: adminRecord } = await supabase
          .from("admins")
          .select("full_name, role, status")
          .eq("auth_user_id", authUser.id)
          .maybeSingle();

        const hasAdminStorage =
          typeof window !== "undefined" &&
          Boolean(window.localStorage.getItem(ADMIN_SESSION_KEY));

        if (adminRecord || hasAdminStorage) {
          if (active) {
            setUserName(
              adminRecord?.full_name ||
                authUser.user_metadata?.full_name ||
                "Akun Admin"
            );
            setUserEmail(authUser.email || "");
            setStatus("admin_detected");
          }
          return;
        }

        if (active) {
          setUserName(
            authUser.user_metadata?.full_name ||
              authUser.user_metadata?.name ||
              "Customer Levana"
          );
          setUserEmail(authUser.email || "");
          setStatus("customer");
        }
      } catch {
        if (active) setStatus("guest");
      }
    }

    checkCustomerScope();
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ADMIN_SESSION_KEY);
      window.localStorage.removeItem("levana_registered_member");
      window.dispatchEvent(new Event("levana-admin-session-changed"));
    }
    router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    router.refresh();
  };

  return (
    <PublicLayout>
      <div className="text-ink">

      <div className="container-page max-w-4xl py-8">
        <div className="rounded-2xl border border-line bg-subtle p-6 shadow-xs sm:p-8">
          <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
            AREA PELANGGAN /{" "}
            <span className="text-brand">PEMBATASAN HAK AKSES</span>
          </p>
          <h1 className="mt-1 font-serif text-3xl text-brand font-medium">
            Pembatasan Akses Customer
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
            Halaman ini menjelaskan batas hak akses akun customer serta mencegah
            sesi admin/owner tercampur ke halaman pelanggan.
          </p>

          {status === "checking" && (
            <div className="mt-6 rounded-xl border border-line bg-surface p-4 text-xs text-ink-2">
              Memeriksa sesi akunmu…
            </div>
          )}

          {status === "admin_detected" && (
            <div className="mt-6 rounded-xl border border-warning/25 bg-warning-soft p-4 text-xs text-warning">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div className="space-y-2">
                  <p className="font-semibold">
                    Terdeteksi Sesi Admin/Owner ({userName}{" "}
                    {userEmail ? `• ${userEmail}` : ""})
                  </p>
                  <p>
                    Akun admin tidak diperlakukan sebagai akun customer di area
                    pelanggan. Gunakan halaman portal admin atau keluar dulu
                    sebelum login menggunakan akun customer.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href="/admin"
                      className="btn-primary btn-sm"
                    >
                      <span>Buka Portal Admin</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="btn-secondary btn-sm"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {status === "customer" && (
            <div className="mt-6 rounded-xl border border-success/25 bg-success-soft p-4 text-xs text-success">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-4 w-4 shrink-0 text-success" />
                  <div>
                    <p className="font-semibold">
                      Login Sebagai Customer: {userName}
                    </p>
                    <p className="text-xs text-success">
                      {userEmail} • Role: customer
                    </p>
                  </div>
                </div>
                <Link
                  href="/customer/orders"
                  className="btn-primary btn-sm"
                >
                  <span>Ke pesanan saya</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {status === "guest" && (
            <div className="mt-6 rounded-xl border border-line bg-surface p-4 text-xs text-ink-2">
              <p className="font-semibold">Kamu belum masuk sebagai customer.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  href="/auth"
                  className="btn-primary btn-sm"
                >
                  <span>Masuk Akun</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/register"
                  className="btn-secondary btn-sm"
                >
                  <span>Daftar Customer</span>
                </Link>
              </div>
            </div>
          )}

          {/* Ringkasan Batas Akses Customer */}
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-4">
              <h2 className="flex items-center gap-1.5 text-base font-medium text-ink">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <span>Diizinkan untuk Customer</span>
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-ink-2">
                <li>• Melihat katalog produk dan memakai Levana Style AI</li>
                <li>• Mengelola keranjang belanja, checkout, dan pesanan sendiri</li>
                <li>• Melacak status pengiriman / nomor resi pesanan sendiri</li>
                <li>• Mengubah data profil pelanggan milik sendiri</li>
              </ul>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <h2 className="flex items-center gap-1.5 text-base font-medium text-ink">
                <Lock className="h-4 w-4 text-brand" />
                <span>Dibatasi (Khusus Admin / Owner)</span>
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-ink-2">
                <li>• Mengakses portal backoffice (`/admin`) dan data internal</li>
                <li>• Mengelola daftar seluruh customer, status aktif/nonaktif, atau refund</li>
                <li>• Mengubah katalog produk, stok, atau laporan keuangan toko</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
      </div>
    </PublicLayout>
  );
}