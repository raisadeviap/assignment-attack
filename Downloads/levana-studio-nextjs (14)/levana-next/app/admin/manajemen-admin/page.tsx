"use client";

import React, { useState, useEffect, useCallback } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/lib/supabase";
import {
  UserPlus,
  Search,
  Lock,
  Trash2,
  X,
  Eye,
  EyeOff,
} from "lucide-react";

export type AdminRole = "admin_staf" | "owner";

export type AdminAccount = {
  id: string;
  auth_user_id?: string | null;
  full_name: string;
  email: string;
  phone: string;
  password?: string | null;
  role: AdminRole;
  status: "Aktif" | "Nonaktif";
  created_at?: string;
};

const STAFF_AVATAR_PALETTE = [
  "bg-[#355e14]",
  "bg-[#3b5b78]",
  "bg-[#6e4b3a]",
  "bg-[#4f6344]",
  "bg-[#5a4a6e]",
];

function normalizeRole(raw?: string): AdminRole {
  const lower = (raw || "").toLowerCase();
  if (lower === "owner" || lower === "super_admin" || lower === "super admin") {
    return "owner";
  }
  return "admin_staf";
}

function getInitial(name?: string): string {
  const clean = (name || "").trim();
  return clean ? clean.charAt(0).toUpperCase() : "A";
}

function getAvatarColorClass(admin: AdminAccount): string {
  if (admin.role === "owner") {
    return "bg-brand";
  }
  const seed = `${admin.id}-${admin.full_name}-${admin.email}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return STAFF_AVATAR_PALETTE[hash % STAFF_AVATAR_PALETTE.length];
}

export default function ManajemenAdminPage(): React.JSX.Element {
  const [currentUserRole, setCurrentUserRole] = useState<AdminRole>("owner");
  const [currentAuthUserId, setCurrentAuthUserId] = useState<string | null>(
    null
  );
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);

  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // State form input admin baru oleh Owner
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canManageAdmins = currentUserRole === "owner";


  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setCurrentAuthUserId(user?.id ?? null);
      setCurrentUserEmail(user?.email ?? null);

      const { data, error } = await supabase
        .from("admins")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        const rows: AdminAccount[] = data.map((row) => ({
          id: String(row.id),
          auth_user_id: row.auth_user_id ?? null,
          full_name: row.full_name || "Admin Levana",
          email: row.email || "",
          phone: row.phone || "",
          password: null, // passwords live only in Supabase Auth (hashed)
          role: normalizeRole(row.role),
          status: row.status === "Nonaktif" ? "Nonaktif" : "Aktif",
          created_at: row.created_at,
        }));

        setAdmins(rows);

        if (user) {
          const matched = rows.find(
            (r) => r.auth_user_id === user.id || r.email === user.email
          );
          if (matched) {
            setCurrentUserRole(matched.role);
          }
        }
      }
    } catch {
      setErrorMsg("Gagal memuat data admin dari Supabase.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const isAccountOnline = (admin: AdminAccount): boolean => {
    if (admin.status === "Nonaktif") return false;
    if (currentAuthUserId && admin.auth_user_id === currentAuthUserId) {
      return true;
    }
    if (
      currentUserEmail &&
      admin.email &&
      admin.email.toLowerCase() === currentUserEmail.toLowerCase()
    ) {
      return true;
    }
    if (!currentAuthUserId && !currentUserEmail && admin.role === "owner") {
      return true;
    }
    return false;
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAdmins) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const res = await fetch("/api/admin/create-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData?.session?.access_token || ""}`,
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          password,
          role: "admin_staf" as AdminRole,
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        setErrorMsg(result.error || "Gagal menambahkan akun admin.");
      } else if (result.admin) {
        const createdItem: AdminAccount = {
          ...(result.admin as AdminAccount),
          password: null,
          role: normalizeRole(result.admin.role),
        };
        setAdmins((prev) => [createdItem, ...prev]);
        setFullName("");
        setEmail("");
        setPhone("");
        setPassword("");
        setShowPassword(false);
        setIsModalOpen(false);
      }
    } catch {
      setErrorMsg("Terjadi kesalahan saat menyimpan akun admin.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (admin: AdminAccount) => {
    if (!canManageAdmins) return;
    const nextStatus = admin.status === "Aktif" ? "Nonaktif" : "Aktif";
    setAdmins((prev) =>
      prev.map((a) => (a.id === admin.id ? { ...a, status: nextStatus } : a))
    );
    await supabase
      .from("admins")
      .update({ status: nextStatus })
      .eq("id", admin.id);
  };

  const handleDeleteAdmin = async (admin: AdminAccount) => {
    if (!canManageAdmins || admin.role === "owner") return;
    setAdmins((prev) => prev.filter((a) => a.id !== admin.id));
    await supabase.from("admins").delete().eq("id", admin.id);
  };

  const filteredAdmins = admins.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      item.full_name.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      (item.phone || "").toLowerCase().includes(q)
    );
  });

  if (!loading && !canManageAdmins) {
    return (
      <AdminLayout ownerOnly>
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-danger-soft text-brand">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-serif text-2xl text-ink font-medium">
            Akses Terbatas
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs text-ink-2">
            Data dan pengaturan akun admin hanya dapat diakses oleh{" "}
            <strong>Owner</strong>.
          </p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout ownerOnly>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
              PENGATURAN / <span className="text-brand">MANAJEMEN ADMIN</span>
            </p>
            <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
              Manajemen Admin
            </h1>
            <p className="mt-1 text-xs text-ink-2">
              Kelola akun Owner dan Admin Staf untuk operasional Levana Studio.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowPassword(false);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-brand-hover sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            <span>Tambah Admin</span>
          </button>
        </div>

        {/* Pencarian */}
        <section className="rounded-xl border border-line bg-surface p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, email, atau nomor HP admin..."
              className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-4 pl-10 text-ink"
            />
          </div>
        </section>

        {/* Tabel Admin */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <th className="px-5 py-3.5">NAMA</th>
                  <th className="px-5 py-3.5">NO HP</th>
                  <th className="px-5 py-3.5">EMAIL</th>
                  <th className="px-5 py-3.5">PASSWORD</th>
                  <th className="px-5 py-3.5">ROLE</th>
                  <th className="px-5 py-3.5">STATUS</th>
                  <th className="px-5 py-3.5">ONLINE</th>
                  <th className="px-5 py-3.5 text-right">AKSI</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Memuat data admin dari Supabase...
                    </td>
                  </tr>
                ) : filteredAdmins.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Belum ada data admin di database. Klik{" "}
                      <strong>Tambah Admin</strong> untuk menginput data baru.
                    </td>
                  </tr>
                ) : (
                  filteredAdmins.map((admin) => {
                    const isOwnerRow = admin.role === "owner";
                    const online = isAccountOnline(admin);
                    const avatarColor = getAvatarColorClass(admin);

                    return (
                      <tr
                        key={admin.id}
                        className="border-b border-line last:border-0 hover:bg-surface"
                      >
                        {/* Kolom Nama */}
                        <td className="px-5 py-4 align-middle">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${avatarColor} text-sm font-semibold text-white select-none`}
                              aria-hidden="true"
                            >
                              {getInitial(admin.full_name)}
                            </div>
                            <span className="text-sm font-medium text-ink">
                              {admin.full_name}
                            </span>
                          </div>
                        </td>

                        {/* Kolom No HP */}
                        <td className="px-5 py-4 align-middle text-xs text-ink">
                          {admin.phone || "-"}
                        </td>

                        {/* Kolom Email */}
                        <td className="px-5 py-4 align-middle text-xs text-ink-2">
                          {admin.email || "-"}
                        </td>

                        {/* Kolom Password */}
                        <td className="px-5 py-4 align-middle num text-xs text-ink">
                          <span className="inline-flex items-center gap-1.5 text-ink-3" title="Password disimpan terenkripsi oleh Supabase Auth dan tidak bisa dilihat siapa pun">
                            •••••••• <span className="text-2xs">(terenkripsi)</span>
                          </span>
                        </td>

                        {/* Kolom Role */}
                        <td className="px-5 py-4 align-middle">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                              isOwnerRow
                                ? "border border-brand/20 bg-brand-soft text-brand"
                                : "border border-line bg-surface text-ink"
                            }`}
                          >
                            {isOwnerRow ? "Owner" : "Admin Staf"}
                          </span>
                        </td>

                        {/* Kolom Status */}
                        <td className="px-5 py-4 align-middle">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(admin)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              admin.status === "Aktif"
                                ? "border border-success/25 bg-success-soft text-success"
                                : "border border-danger/25 bg-danger-soft text-danger"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                admin.status === "Aktif"
                                  ? "bg-success"
                                  : "bg-danger"
                              }`}
                            />
                            <span>{admin.status}</span>
                          </button>
                        </td>

                        {/* Kolom Online */}
                        <td className="px-5 py-4 align-middle">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                              online
                                ? "border border-info/25 bg-info-soft text-info"
                                : "border border-line bg-subtle text-ink-2"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                online ? "bg-info" : "bg-ink-3"
                              }`}
                            />
                            <span>{online ? "Online" : "Offline"}</span>
                          </span>
                        </td>

                        {/* Kolom Aksi */}
                        <td className="px-5 py-4 align-middle text-right">
                          {isOwnerRow ? (
                            <span className="text-xs font-medium text-ink-3">
                              Terkunci (Owner)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteAdmin(admin)}
                              title="Hapus admin"
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal Form Input Admin Baru oleh Owner */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3.5">
              <h2 className="text-lg font-medium text-ink">
                Tambah Akun Admin
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-ink-3 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateAdmin}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-ink">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Masukkan nama lengkap"
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink">
                  Nomor HP
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+62 8..."
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 mt-1 w-full px-3 text-ink"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block font-semibold text-ink"
                >
                  Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="admin-password-input"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 8 karakter, huruf & angka"
                    className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-10 pl-3 text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Tampilkan password"
                    }
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-2 hover:bg-subtle hover:text-ink"
                  >
                    {showPassword ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary btn-sm"
                >
                  {submitting ? "Menyimpan..." : "Simpan Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}