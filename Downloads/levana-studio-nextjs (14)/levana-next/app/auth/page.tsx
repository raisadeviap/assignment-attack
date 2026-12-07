"use client";

import React, { useEffect, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, AtSign, Lock, LogIn } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { clearAdminSession, isActiveAdminStatus, normalizeAdminRole, saveAdminSession } from "@/lib/adminAuth";
import PublicLayout from "@/components/public/PublicLayout";
import { AuthShell, Divider, GoogleIcon } from "@/components/public/AuthShell";
import { Field, PasswordField } from "@/components/public/ui";
import { escapeLike } from "@/lib/escapeLike";

function generateCustomerCode(userId: string): string {
  const clean = userId.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `CUST-${clean || Date.now().toString().slice(-6)}`;
}

function clearAllLocalAuthSessions(): void {
  clearAdminSession();
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("levana_registered_member");
    window.dispatchEvent(new Event("levana-admin-session-changed"));
  }
}

/** Only allow same-site relative redirects (e.g. "/product/123"). */
/** Only same-site paths: blocks "//evil.com", "/\\evil.com", "javascript:" and other tricks. */
function safeRedirect(value: string | null): string | null {
  if (!value || value.length > 300 || !value.startsWith("/") || /^\/[\\/]/.test(value) || /[\u0000-\u001f\\]/.test(value)) return null;
  try {
    const url = new URL(value, "https://levana.local");
    if (url.origin !== "https://levana.local") return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

function AuthPageInner(): React.JSX.Element {
  const router = useRouter();
  const params = useSearchParams();
  const redirectTo = safeRedirect(params?.get("redirect") ?? null);
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Already logged in (e.g. coming back from Google login)? Go straight on instead of showing the form again.
  useEffect(() => {
    let alive = true;
    (async () => {
      if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) return;
      const { data } = await supabase.auth.getSession();
      const user = data?.session?.user;
      if (!alive || !user) return;
      const { data: adminRow } = await supabase.from("admins").select("id").eq("auth_user_id", user.id).maybeSingle();
      // admins log in through the form (it also saves the admin session), so only customers skip it
      if (!alive || adminRow) return;
      router.replace(redirectTo || "/");
    })();
    return () => {
      alive = false;
    };
  }, [router, redirectTo]);

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    clearAllLocalAuthSessions();
    await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${redirectTo || "/"}` },
    });
    if (error) {
      setErrorMsg(error.message);
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const cleanInput = identifier.trim().replace(/\s+/g, "");

      if (mode === "forgot") {
        if (!cleanInput.includes("@")) {
          setErrorMsg("Masukkan alamat email yang terdaftar untuk mengirim tautan reset kata sandi.");
          setLoading(false);
          return;
        }
        const { error } = await supabase.auth.resetPasswordForEmail(cleanInput.toLowerCase(), { redirectTo: `${window.location.origin}/auth` });
        if (error) setErrorMsg(error.message);
        else setSuccessMsg("Tautan untuk mengatur ulang kata sandi sudah dikirim ke emailmu.");
        setLoading(false);
        return;
      }

      // Bersihkan sesi owner/customer sebelumnya agar tidak bentrok
      clearAllLocalAuthSessions();
      await supabase.auth.signOut();

      const digitsOnly = cleanInput.replace(/\D/g, "");
      const isPhone = !cleanInput.includes("@") && digitsOnly.length >= 9;
      const loginEmail = isPhone ? `wa${digitsOnly}@gmail.com` : cleanInput.toLowerCase();

      // 1. Autentikasi email/WA & password ke Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
      if (authError || !authData.user) {
        setErrorMsg(
          authError?.message === "Invalid login credentials"
            ? "Email/WhatsApp atau kata sandi salah. Pastikan akun sudah terdaftar."
            : authError?.message || "Email atau password salah.",
        );
        setLoading(false);
        return;
      }
      const loggedUser = authData.user;

      // 2. Cek apakah terdaftar di tabel `admins` (by auth_user_id, lalu fallback email)
      type AdminRow = { id: string; auth_user_id: string | null; full_name: string | null; email: string | null; phone: string | null; role: string | null; status: string | null };
      let adminRow: AdminRow | null = null;
      const byAuthId = await supabase.from("admins").select("id, auth_user_id, full_name, email, phone, role, status").eq("auth_user_id", loggedUser.id).maybeSingle();
      if (byAuthId.data) adminRow = byAuthId.data;
      else if (loginEmail.includes("@")) {
        const byEmail = await supabase.from("admins").select("id, auth_user_id, full_name, email, phone, role, status").ilike("email", escapeLike(loginEmail)).maybeSingle();
        adminRow = byEmail.data ?? null;
      }

      if (adminRow) {
        if (!isActiveAdminStatus(adminRow.status)) {
          await supabase.auth.signOut();
          clearAllLocalAuthSessions();
          setErrorMsg("Akun admin ini sedang tidak aktif.");
          setLoading(false);
          return;
        }
        const role = normalizeAdminRole(adminRow.role);
        const displayName = (adminRow.full_name || "").trim() || (role === "owner" ? "Owner Levana" : "Staf Operasional");
        saveAdminSession({
          id: String(adminRow.id),
          authUserId: String(adminRow.auth_user_id || loggedUser.id),
          name: displayName,
          email: adminRow.email || loginEmail,
          phone: adminRow.phone || "",
          role,
          status: adminRow.status || "active",
        });
        if (typeof window !== "undefined") {
          window.localStorage.removeItem("levana_registered_member");
          window.dispatchEvent(new Event("levana-admin-session-changed"));
        }
        router.replace("/admin");
        router.refresh();
        return;
      }

      // 3. Jika bukan admin/owner, pastikan sesi admin dibersihkan lalu sinkronkan data customer
      clearAdminSession();
      if (typeof window !== "undefined") window.dispatchEvent(new Event("levana-admin-session-changed"));

      const meta = loggedUser.user_metadata || {};
      const customerName = String(meta.full_name || meta.name || (loginEmail.includes("@") ? loginEmail.split("@")[0] : "Customer")).trim() || "Customer";
      const resolvedEmail = loggedUser.email || loginEmail;
      const resolvedPhone = isPhone ? digitsOnly : meta.phone || "-";

      await supabase.from("profiles").upsert({ id: loggedUser.id, email: resolvedEmail, name: customerName, phone: resolvedPhone, role: "customer" }, { onConflict: "id" });
      await supabase.from("customers").upsert(
        { id: loggedUser.id, customer_code: generateCustomerCode(loggedUser.id), full_name: customerName, email: resolvedEmail, phone: resolvedPhone },
        { onConflict: "id" },
      );
      await supabase.from("carts").upsert({ user_id: loggedUser.id }, { onConflict: "user_id" });

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          "levana_registered_member",
          JSON.stringify({
            id: loggedUser.id,
            customer_code: generateCustomerCode(loggedUser.id),
            name: customerName,
            full_name: customerName,
            email: resolvedEmail,
            phone: resolvedPhone,
            role: "customer",
            loggedInAt: new Date().toISOString(),
          }),
        );
      }

      // back to where the customer was (e.g. the product they wanted to buy), otherwise the dashboard
      router.replace(redirectTo || "/");
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan saat proses login.");
    } finally {
      setLoading(false);
    }
  };

  if (mode === "forgot") {
    return (
      <AuthShell crumb="Lupa Kata Sandi">
        <h1 className="text-center text-4xl font-medium text-brand-hover">Lupa Kata Sandi</h1>
        <p className="mt-2 text-center text-sm leading-6">Masukkan email akunmu. Kami kirimkan tautan untuk mengatur ulang kata sandi.</p>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          {errorMsg && <p className="rounded-sm bg-brand/5 px-3 py-2 text-sm text-brand" role="alert">{errorMsg}</p>}
          {successMsg && <p className="rounded-sm bg-success-soft px-3 py-2 text-sm text-success" role="status">{successMsg}</p>}
          <Field label="Email Terdaftar" name="identifier" type="email" icon={AtSign} placeholder="nama@email.com" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
          <button className="btn-primary w-full btn-lg" disabled={loading || !identifier}>{loading ? "Mengirim…" : "Kirim Tautan Reset"}</button>
          <p className="text-center text-sm">
            <button type="button" className="link" onClick={() => { setMode("login"); setErrorMsg(null); setSuccessMsg(null); }}>Kembali ke Login</button>
          </p>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell crumb="Masuk Akun">
      <h1 className="text-center text-4xl font-medium tracking-tight text-brand-hover">Login</h1>
      <p className="mx-auto mt-1 max-w-xs text-center text-base leading-6">Masuk untuk checkout, cek pesanan, dan simpan wishlist-mu.</p>
      <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
        {errorMsg && <p className="rounded-sm bg-brand/5 px-3 py-2 text-sm text-brand" role="alert">{errorMsg}</p>}
        {successMsg && <p className="rounded-sm bg-success-soft px-3 py-2 text-sm text-success" role="status">{successMsg}</p>}
        <Field label="Email atau Nomor WhatsApp" name="identifier" icon={AtSign} placeholder="nama@email.com atau 0812xxxx" autoComplete="username" required
          value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
        <PasswordField label="Kata Sandi" name="password" icon={Lock} placeholder="Masukkan kata sandi" autoComplete="current-password" required
          right={<button type="button" onClick={() => { setMode("forgot"); setErrorMsg(null); }} className="text-xs font-medium text-brand-hover underline">Lupa kata sandi?</button>}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="pt-2">
          <button className="btn-primary w-full btn-lg" disabled={loading}>{loading ? "Memproses…" : "Masuk ke Akun"} <ArrowRight size={14} /></button>
        </div>
      </form>
      <Divider text="Atau masuk dengan" />
      <button type="button" className="btn-secondary w-full btn-lg" onClick={handleGoogleLogin} disabled={googleLoading}>
        <GoogleIcon /> {googleLoading ? "Mengalihkan…" : "Lanjutkan dengan Google"}
      </button>
      <p className="mt-8 text-center text-sm">
        Belum punya akun? <Link href="/register" className="ml-1 text-xs font-semibold tracking-caps text-brand-hover underline">Daftar Sekarang</Link>
      </p>
      {redirectTo && (
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink-3"><LogIn size={12} /> Setelah masuk, kamu akan kembali ke halaman sebelumnya.</p>
      )}
    </AuthShell>
  );
}

export default function AuthPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <Suspense fallback={null}>
        <AuthPageInner />
      </Suspense>
    </PublicLayout>
  );
}
