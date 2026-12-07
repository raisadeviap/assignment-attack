import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Created on first request (not at import time) so `next build` works even when
// the environment variables are only available at runtime.
let adminClient: SupabaseClient | null = null;
function getAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi");
  adminClient ??= createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return adminClient;
}

function normalizeRole(rawRole?: string | null): "owner" | "admin_staf" {
  const clean = (rawRole || "").trim().toLowerCase();
  if (clean === "owner" || clean === "super_admin" || clean === "super admin") {
    return "owner";
  }
  return "admin_staf";
}

/** Only an active owner who is logged in may create admin accounts. */
async function requireOwner(req: Request): Promise<string | null> {
  const supabaseAdmin = getAdmin();
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return "Sesi login tidak ditemukan.";
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return "Sesi login tidak valid.";
  const { data: caller } = await supabaseAdmin
    .from("admins")
    .select("role, status")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  const role = String(caller?.role || "").toLowerCase();
  const status = String(caller?.status || "").toLowerCase();
  if (!caller || !["owner", "super_admin", "super admin"].includes(role)) return "Hanya owner yang dapat menambah admin.";
  if (status && !["aktif", "active"].includes(status)) return "Akun owner tidak aktif.";
  return null;
}

export async function POST(req: Request) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Server belum dikonfigurasi (SUPABASE_SERVICE_ROLE_KEY)." }, { status: 500 });
    }
    const supabaseAdmin = getAdmin();
    const denied = await requireOwner(req);
    if (denied) {
      return NextResponse.json({ error: denied }, { status: 403 });
    }

    const body = await req.json();
    const fullName = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");
    const role = normalizeRole(body.role);

    if (!fullName || !email || !password) {
      return NextResponse.json(
        { error: "Nama lengkap, email, dan password awal wajib diisi." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Format email tidak valid." }, { status: 400 });
    }
    if (fullName.length > 100 || phone.length > 20) {
      return NextResponse.json({ error: "Nama atau nomor HP terlalu panjang." }, { status: 400 });
    }
    if (password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return NextResponse.json(
        { error: "Password awal minimal 8 karakter dan berisi huruf serta angka." },
        { status: 400 }
      );
    }

    // 1. Buat akun di Supabase Auth
    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role,
        },
      });

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: authError?.message || "Gagal membuat akun auth di Supabase." },
        { status: 400 }
      );
    }

    // 2. Simpan data admin ke tabel public.admins.
    //    Password TIDAK disimpan di tabel ini — Supabase Auth sudah menyimpannya (ter-hash).
    const { data: adminRow, error: dbError } = await supabaseAdmin
      .from("admins")
      .insert([
        {
          auth_user_id: authData.user.id,
          full_name: fullName,
          email,
          phone,
          role,
          status: "Aktif",
        },
      ])
      .select()
      .single();

    if (dbError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json(
        { error: "Gagal menyimpan data admin." },
        { status: 400 }
      );
    }

    // never send secrets back to the browser
    const { password: _omit, ...safeAdmin } = (adminRow || {}) as Record<string, unknown>;
    void _omit;
    return NextResponse.json({ admin: safeAdmin }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat membuat akun admin." },
      { status: 500 }
    );
  }
}