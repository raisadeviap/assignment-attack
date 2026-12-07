"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, IdCard, Lock, LogIn, Mail, ShieldCheck } from "lucide-react";
import clsx from "clsx";
import { supabase } from "@/lib/supabase";
import PublicLayout from "@/components/public/PublicLayout";
import { AuthShell, Divider, GoogleIcon } from "@/components/public/AuthShell";
import { Field, PasswordField } from "@/components/public/ui";

function passwordStrength(p: string) {
  if (!p) return { score: 0, label: "Belum diisi" };
  let s = 0;
  if (p.length >= 8) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++;
  return { score: s, label: ["Sangat lemah", "Lemah", "Cukup", "Kuat", "Sangat kuat"][s] };
}

function generateCustomerCode(userId: string): string {
  const clean = userId.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `CUST-${clean || Date.now().toString().slice(-6)}`;
}

function clearPreviousRegistrationState() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("levana_registered_member");
  window.localStorage.removeItem("levana_admin_session");
}

type FormKey = "name" | "identifier" | "password" | "confirmPassword" | "agree";

function RegisterForm(): React.JSX.Element {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", identifier: "", password: "", confirmPassword: "", agree: false });
  const [errors, setErrors] = useState<Partial<Record<FormKey | "_", string>>>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const strength = passwordStrength(form.password);

  useEffect(() => {
    clearPreviousRegistrationState();
  }, []);

  const set = (k: FormKey) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const handleGoogleRegister = async () => {
    setGoogleLoading(true);
    setErrors({});
    clearPreviousRegistrationState();
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth` } });
    if (error) {
      setErrors({ _: error.message });
      setGoogleLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanId = form.identifier.trim().replace(/\s+/g, "");
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId);
    const digitsOnly = cleanId.replace(/\D/g, "");
    const isPhone = !isEmail && digitsOnly.length >= 9;

    const errs: Partial<Record<FormKey, string>> = {};
    if (!cleanName) errs.name = "Nama lengkap wajib diisi.";
    if (!isEmail && !isPhone) errs.identifier = "Masukkan email yang valid (contoh: nama@gmail.com) atau nomor WhatsApp aktif.";
    if (form.password.length < 8) errs.password = "Kata sandi minimal 8 karakter.";
    if (form.password !== form.confirmPassword) errs.confirmPassword = "Konfirmasi kata sandi tidak sama.";
    if (!form.agree) errs.agree = "Centang persetujuan Syarat & Ketentuan dan Kebijakan Privasi terlebih dahulu.";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      clearPreviousRegistrationState();
      const authEmail = isEmail ? cleanId.toLowerCase() : `wa${digitsOnly}@gmail.com`;
      const phoneValue = isPhone ? digitsOnly : "-";

      const { data, error } = await supabase.auth.signUp({
        email: authEmail,
        password: form.password,
        options: { data: { full_name: cleanName, name: cleanName, phone: phoneValue, role: "customer" } },
      });
      if (error) {
        setErrors({ _: error.message });
        setLoading(false);
        return;
      }

      let activeUser = data.session?.user || data.user;
      if (!data.session && activeUser) {
        const { data: loginData } = await supabase.auth.signInWithPassword({ email: authEmail, password: form.password });
        if (loginData?.user) activeUser = loginData.user;
      }

      if (activeUser) {
        const customerCode = generateCustomerCode(activeUser.id);
        // NOTE: the password is NOT copied into `profiles` — Supabase Auth already stores it securely (hashed).
        const { error: profileUpsertError } = await supabase.from("profiles").upsert(
          { id: activeUser.id, email: authEmail, name: cleanName, phone: phoneValue, role: "customer", status: "active" },
          { onConflict: "id" },
        );
        if (profileUpsertError) {
          setLoading(false);
          setErrors({ _: `Akun dibuat, tetapi gagal menyimpan ke tabel profiles: ${profileUpsertError.message}` });
          return;
        }
        const { error: customerInsertError } = await supabase.from("customers").upsert(
          { id: activeUser.id, customer_code: customerCode, full_name: cleanName, email: authEmail, phone: phoneValue },
          { onConflict: "id" },
        );
        if (customerInsertError) {
          setLoading(false);
          setErrors({ _: `Akun dibuat, tetapi gagal menyimpan ke tabel customers: ${customerInsertError.message}` });
          return;
        }
        await supabase.from("carts").upsert({ user_id: activeUser.id }, { onConflict: "user_id" });
      }

      await supabase.auth.signOut();
      setLoading(false);
      router.replace("/auth");
      router.refresh();
    } catch {
      setLoading(false);
      setErrors({ _: "Terjadi kesalahan saat mendaftarkan akun." });
    }
  };

  return (
    <AuthShell crumb="Daftar Akun" eyebrow="Akun Levana Studio" topBar>
      <h1 className="text-center text-4xl font-medium text-brand-hover">Daftar</h1>
      <p className="mx-auto mt-1 max-w-xs text-center text-sm leading-6">Buat akun untuk kemudahan pemesanan dan pelacakan paket.</p>
      <form onSubmit={handleRegister} className="mt-8 space-y-5" noValidate>
        {errors._ && <p className="rounded-sm bg-brand/5 px-3 py-2 text-sm text-brand" role="alert">{errors._}</p>}
        <Field label="Nama Lengkap" error={errors.name}>
          <input id="name" name="name" className={clsx("input pr-11", errors.name && "input-error")} placeholder="Nama lengkapmu" value={form.name} onChange={set("name")} autoComplete="name" />
          <IdCard size={17} className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-2" />
        </Field>
        <Field label="Email atau Nomor WhatsApp" error={errors.identifier}>
          <input id="identifier" name="identifier" className={clsx("input pr-11", errors.identifier && "input-error")} placeholder="nama@email.com atau 0812xxxx" value={form.identifier} onChange={set("identifier")} autoComplete="username" />
          <Mail size={17} className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-2" />
        </Field>
        <div>
          <PasswordField label="Kata Sandi" name="password" placeholder="••••••••" value={form.password} onChange={set("password")} error={errors.password} autoComplete="new-password"
            right={<span className="text-2xs tracking-caps text-ink-3">Minimal 8 karakter</span>} />
          <div className="mt-2 flex gap-1">
            {[0, 1, 2, 3].map((i) => <span key={i} className={clsx("h-1 flex-1 rounded-full", i < strength.score ? "bg-brand" : "bg-line")} />)}
          </div>
          <div className="mt-1 flex justify-between text-2xs tracking-caps"><span>Kekuatan Sandi</span><span className="font-semibold text-brand-hover">{strength.label}</span></div>
        </div>
        <PasswordField label="Konfirmasi Kata Sandi" name="confirmPassword" placeholder="••••••••" value={form.confirmPassword} onChange={set("confirmPassword")} error={errors.confirmPassword} autoComplete="new-password" />
        <div>
          <label className="flex items-start gap-3 text-sm leading-5">
            <input type="checkbox" checked={form.agree} onChange={set("agree")} className="mt-0.5 size-4 accent-brand" />
            <span>Saya menyetujui <Link href="/syarat-ketentuan" target="_blank" className="font-semibold text-brand-hover">Syarat &amp; Ketentuan</Link> dan <Link href="/kebijakan-privasi" target="_blank" className="font-semibold text-brand-hover">Kebijakan Privasi</Link> Levana Studio.</span>
          </label>
          {errors.agree && <p className="field-error">{errors.agree}</p>}
        </div>
        <button className="btn-primary w-full btn-lg" disabled={loading}>{loading ? "Memproses…" : "Daftar Sekarang"} <ArrowRight size={14} /></button>
      </form>
      <Divider text="Atau daftar dengan" />
      <button type="button" className="btn-secondary w-full btn-lg" onClick={handleGoogleRegister} disabled={googleLoading}>
        <GoogleIcon /> {googleLoading ? "Mengalihkan…" : "Lanjutkan dengan Google"}
      </button>
      <p className="mt-8 border-t border-line pt-6 text-center text-sm">
        Sudah punya akun? <Link href="/auth" className="ml-1 inline-flex items-center gap-1 font-semibold text-brand-hover">Masuk Sekarang <LogIn size={13} /></Link>
      </p>
      <div className="-mb-16 flex translate-y-14 justify-center gap-4 text-2xs tracking-caps">
        <span className="flex items-center gap-1"><ShieldCheck size={11} /> Gratis daftar</span>•
        <span className="flex items-center gap-1"><Lock size={11} /> Datamu hanya dipakai untuk memproses pesanan</span>
      </div>
    </AuthShell>
  );
}

export default function RegisterPage(): React.JSX.Element {
  return (
    <PublicLayout>
      <RegisterForm />
    </PublicLayout>
  );
}
