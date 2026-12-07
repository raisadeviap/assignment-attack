// Create an owner account, or reset the password of an existing one.
//
//   npm run create-owner -- owner@levanastudio.id "PasswordBaru123" "Nama Owner"
//
// • If the email already exists in Supabase Auth, its password is replaced.
// • The account is linked to public.admins with role "owner" and status "Aktif".
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.

import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const [email, password, name = "Owner Levana"] = process.argv.slice(2);
if (!email || !password) {
  console.error('Pemakaian: npm run create-owner -- email@domain.com "Password" "Nama Owner"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("✖ Password minimal 8 karakter.");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus ada di .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const cleanEmail = email.trim().toLowerCase();

// 1. Find the auth user (paged list) or create it
let user = null;
for (let page = 1; page < 50 && !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
  if (error) {
    console.error("✖ Gagal membaca user:", error.message);
    process.exit(1);
  }
  user = data.users.find((u) => (u.email || "").toLowerCase() === cleanEmail) || null;
  if (data.users.length < 200) break;
}

if (user) {
  const { error } = await db.auth.admin.updateUserById(user.id, { password, email_confirm: true, user_metadata: { ...user.user_metadata, full_name: name, role: "owner" } });
  if (error) {
    console.error("✖ Gagal mengganti password:", error.message);
    process.exit(1);
  }
  console.log(`✔ Password akun ${cleanEmail} diganti.`);
} else {
  const { data, error } = await db.auth.admin.createUser({ email: cleanEmail, password, email_confirm: true, user_metadata: { full_name: name, role: "owner" } });
  if (error || !data.user) {
    console.error("✖ Gagal membuat akun:", error?.message);
    process.exit(1);
  }
  user = data.user;
  console.log(`✔ Akun ${cleanEmail} dibuat.`);
}

// 2. Link to public.admins as owner (the password is NOT stored in the table)
const { data: existing } = await db.from("admins").select("id").eq("auth_user_id", user.id).maybeSingle();
const row = { auth_user_id: user.id, full_name: name, email: cleanEmail, role: "owner", status: "Aktif" };
const { error: adminErr } = existing
  ? await db.from("admins").update(row).eq("id", existing.id)
  : await db.from("admins").insert(row);
if (adminErr) {
  console.error("✖ Gagal menyimpan ke tabel admins:", adminErr.message);
  process.exit(1);
}
console.log(`✔ ${cleanEmail} sekarang owner. Login di /auth dengan email & password tadi.`);
