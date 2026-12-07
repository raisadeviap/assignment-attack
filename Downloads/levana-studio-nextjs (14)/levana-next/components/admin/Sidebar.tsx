"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Archive,
  ShoppingBag,
  Users,
  ShieldCheck,
  ChevronDown,
  LogOut,
} from "lucide-react";

import { supabase } from "@/lib/supabase";

export type NormalizedAdminRole = "owner" | "staff";

export type ActiveAdminProfile = {
  name: string;
  role: NormalizedAdminRole;
  roleLabel: string;
  company: string;
  initials: string;
  isOnline: boolean;
};

type StoredAdminSession = {
  id?: string;
  authUserId?: string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
};

type AdminRow = {
  auth_user_id?: string | null;
  user_id?: string | null;
  email?: string | null;
  role?: string | null;
  full_name?: string | null;
  name?: string | null;
  company?: string | null;
  organization?: string | null;
  status?: string | null;
  is_active?: boolean | null;
};

const SESSION_STORAGE_KEY = "levana_admin_session";
const SESSION_CHANGED_EVENT = "levana-admin-session-changed";

const ORDER_SUBMENU = [
  { label: "Daftar Pesanan", href: "/admin/pesanan" },
  { label: "Pengiriman", href: "/admin/pesanan/pengiriman" },
] as const;

export function normalizeRoleValue(rawRole?: string | null): NormalizedAdminRole {
  const clean = (rawRole || "").trim().toLowerCase();
  if (clean === "owner" || clean === "super_admin" || clean === "super admin") {
    return "owner";
  }
  return "staff";
}

function formatRoleLabel(rawRole?: string | null): string {
  const normalized = normalizeRoleValue(rawRole);
  if (normalized === "owner") return "OWNER";
  const clean = (rawRole || "").trim().replace(/[_-]+/g, " ");
  return clean ? clean.toUpperCase() : "ADMIN STAF";
}

function getInitials(name: string): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function readStoredSession(): StoredAdminSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAdminSession;
  } catch {
    return null;
  }
}

export function useActiveAdmin(): ActiveAdminProfile {
  const [admin, setAdmin] = useState<ActiveAdminProfile>({
    name: "Admin Staf",
    role: "staff",
    roleLabel: "ADMIN STAF",
    company: "Levana Studio",
    initials: "AS",
    isOnline: false,
  });

  const resolveActiveAdmin = useCallback(async () => {
    try {
      const stored = readStoredSession();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const targetAuthId = user?.id || stored?.authUserId || null;
      const targetEmail = (user?.email || stored?.email || "")
        .trim()
        .toLowerCase();

      if (!targetAuthId && !targetEmail) {
        if (stored?.email || stored?.name) {
          const role = normalizeRoleValue(stored.role);
          const name =
            stored.name ||
            stored.email?.split("@")[0] ||
            (role === "owner" ? "Owner Levana" : "Admin Staf");

          setAdmin({
            name,
            role,
            roleLabel: formatRoleLabel(stored.role || role),
            company: "Levana Studio",
            initials: getInitials(name),
            isOnline: true,
          });
        }
        return;
      }

      const { data: adminRows } = await supabase
        .from("admins")
        .select("*")
        .order("created_at", { ascending: true });

      const rows = (Array.isArray(adminRows) ? adminRows : []) as AdminRow[];

      const matchedRow = rows.find((r) => {
        const matchId =
          targetAuthId &&
          (r.auth_user_id === targetAuthId || r.user_id === targetAuthId);
        const matchEmail =
          targetEmail &&
          String(r.email || "")
            .trim()
            .toLowerCase() === targetEmail;
        return Boolean(matchId || matchEmail);
      });

      const meta = (user?.user_metadata || {}) as Record<string, unknown>;
      const rawRole =
        matchedRow?.role ||
        stored?.role ||
        (typeof meta.role === "string" ? meta.role : null) ||
        "staff";

      const role = normalizeRoleValue(rawRole);
      const name =
        matchedRow?.full_name ||
        matchedRow?.name ||
        stored?.name ||
        (typeof meta.full_name === "string" ? meta.full_name : null) ||
        user?.email?.split("@")[0] ||
        (role === "owner" ? "Owner Levana" : "Admin Staf");

      const company =
        matchedRow?.company || matchedRow?.organization || "Levana Studio";

      const statusStr = String(
        matchedRow?.status || stored?.status || "Aktif"
      ).toLowerCase();
      const isOnline =
        matchedRow?.is_active === false || statusStr.includes("nonaktif")
          ? false
          : true;

      setAdmin({
        name,
        role,
        roleLabel: formatRoleLabel(matchedRow?.role || rawRole),
        company,
        initials: getInitials(name),
        isOnline,
      });
    } catch {
      // Pertahankan state terakhir jika terjadi gangguan jaringan
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!mounted) return;
      await resolveActiveAdmin();
    };

    void run();

    const handleSessionEvent = () => {
      void run();
    };

    window.addEventListener(SESSION_CHANGED_EVENT, handleSessionEvent);
    window.addEventListener("storage", handleSessionEvent);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void run();
    });

    return () => {
      mounted = false;
      window.removeEventListener(SESSION_CHANGED_EVENT, handleSessionEvent);
      window.removeEventListener("storage", handleSessionEvent);
      subscription.unsubscribe();
    };
  }, [resolveActiveAdmin]);

  return admin;
}

export default function Sidebar(): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const activeAdmin = useActiveAdmin();

  const [pendingOrdersCount, setPendingOrdersCount] = useState<number>(0);
  const [skuCountLabel, setSkuCountLabel] = useState<string>("0 SKU");
  const [ordersOpen, setOrdersOpen] = useState<boolean>(true);

  const isOwner = activeAdmin.role === "owner";

  useEffect(() => {
    if (pathname?.startsWith("/admin/pesanan")) {
      setOrdersOpen(true);
    }
  }, [pathname]);

  const loadCounts = useCallback(async () => {
    try {
      const { count: orderCount, error: orderError } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", [
          "Menunggu Pembayaran",
          "Belum bayar",
          "Diproses",
          "Sedang dikemas",
        ]);

      if (!orderError && typeof orderCount === "number") {
        setPendingOrdersCount(orderCount);
      }

      const { count: exactSkuCount, data: menuRows, error: skuError } =
        await supabase.from("menus").select("id", { count: "exact" });

      if (!skuError) {
        const resolvedCount =
          typeof exactSkuCount === "number"
            ? exactSkuCount
            : Array.isArray(menuRows)
            ? menuRows.length
            : 0;
        setSkuCountLabel(`${resolvedCount} SKU`);
      }
    } catch {
      // Pertahankan label terakhir bila query gagal sementara
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, pathname]);

  useEffect(() => {
    const channel = supabase
      .channel("sidebar-menus-count")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menus" },
        () => {
          void loadCounts();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadCounts]);

  async function handleLogout() {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
    }
    await supabase.auth.signOut();
    router.replace("/auth");
  }

  const isDashboardActive =
    pathname === "/admin/dashboard" || pathname === "/admin";
  const isProdukActive = pathname?.startsWith("/admin/kelola-produk");
  const isPesananActive = pathname?.startsWith("/admin/pesanan");
  const isCustomerActive = pathname?.startsWith("/admin/manajemen-customer");
  const isAdminActive =
    pathname?.startsWith("/admin/management") ||
    pathname?.startsWith("/admin/manajemen-admin");

  return (
    <aside className="flex h-screen w-[264px] shrink-0 flex-col justify-between overflow-hidden border-r border-line bg-surface select-none">
      <div>
        <div className="flex items-center gap-3 border-b border-line/70 px-5 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand text-xl font-medium text-white">
            L
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="text-[19px] font-medium tracking-tight text-brand">
              Levana Studio
            </h1>
            <p className="mt-1 text-2xs font-semibold tracking-caps whitespace-nowrap text-ink-2 uppercase">
              ADMIN PORTAL / BACKOFFICE
            </p>
          </div>
        </div>

        <div className="px-3.5 py-5">
          <p className="mb-3 px-3 text-xs font-semibold tracking-caps text-ink-3 uppercase">
            MAIN MENU
          </p>

          <nav className="space-y-1">
            <Link
              href="/admin/dashboard"
              className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isDashboardActive
                  ? "bg-brand-soft !text-brand"
                  : "text-ink-2 hover:bg-subtle"
              }`}
            >
              <LayoutGrid
                className={`h-[18px] w-[18px] shrink-0 ${
                  isDashboardActive ? "!text-brand" : "text-ink-2"
                }`}
              />
              <span
                className={isDashboardActive ? "!text-brand" : "text-ink-2"}
              >
                Dashboard
              </span>
            </Link>

            <Link
              href="/admin/kelola-produk"
              className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isProdukActive
                  ? "bg-brand-soft !text-brand"
                  : "text-ink-2 hover:bg-subtle"
              }`}
            >
              <div className="flex items-center gap-3">
                <Archive
                  className={`h-[18px] w-[18px] shrink-0 ${
                    isProdukActive ? "!text-brand" : "text-ink-2"
                  }`}
                />
                <span
                  className={isProdukActive ? "!text-brand" : "text-ink-2"}
                >
                  Produk
                </span>
              </div>

              <span
                className="num text-xs text-ink-3"
              >
                {skuCountLabel}
              </span>
            </Link>

            <div>
              <div
                className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isPesananActive
                    ? "bg-brand-soft !text-brand"
                    : "text-ink-2 hover:bg-subtle"
                }`}
              >
                <Link
                  href="/admin/pesanan"
                  className={`flex flex-1 items-center gap-3 ${
                    isPesananActive ? "!text-brand" : "text-ink-2"
                  }`}
                >
                  <ShoppingBag
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isPesananActive ? "!text-brand" : "text-ink-2"
                    }`}
                  />
                  <span
                    className={isPesananActive ? "!text-brand" : "text-ink-2"}
                  >
                    Pesanan
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => setOrdersOpen((prev) => !prev)}
                  aria-label="Toggle submenu pesanan"
                  className="flex items-center gap-2"
                >
                  {pendingOrdersCount > 0 && (
                    <span className={`badge h-5 px-2 num ${isPesananActive ? "bg-surface text-brand" : "bg-brand text-white"}`}>
                      {pendingOrdersCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      ordersOpen ? "rotate-180" : ""
                    } ${isPesananActive ? "!text-brand" : "text-ink-2"}`}
                  />
                </button>
              </div>

              {ordersOpen && (
                <div className="mt-1.5 ml-6 space-y-1 border-l border-line-strong pl-4">
                  {ORDER_SUBMENU.map((sub) => {
                    const isSubActive =
                      sub.href === "/admin/pesanan"
                        ? pathname === "/admin/pesanan"
                        : pathname === sub.href ||
                          pathname?.startsWith(sub.href);

                    return (
                      <Link
                        key={sub.label}
                        href={sub.href}
                        className={`block rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                          isSubActive
                            ? "bg-brand-soft !text-brand"
                            : "text-ink-2 hover:bg-subtle hover:text-ink"
                        }`}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              href="/admin/manajemen-customer"
              className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isCustomerActive
                  ? "bg-brand-soft !text-brand"
                  : "text-ink-2 hover:bg-subtle"
              }`}
            >
              <Users
                className={`h-[18px] w-[18px] shrink-0 ${
                  isCustomerActive ? "!text-brand" : "text-ink-2"
                }`}
              />
              <span
                className={isCustomerActive ? "!text-brand" : "text-ink-2"}
              >
                Customer
              </span>
            </Link>

            {isOwner && (
              <Link
                href="/admin/manajemen-admin"
                className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isAdminActive
                    ? "bg-brand-soft !text-brand"
                    : "text-ink-2 hover:bg-subtle"
                }`}
              >
                <ShieldCheck
                  className={`h-[18px] w-[18px] shrink-0 ${
                    isAdminActive ? "!text-brand" : "text-ink-2"
                  }`}
                />
                <span
                  className={isAdminActive ? "!text-brand" : "text-ink-2"}
                >
                  Manajemen Admin
                </span>
              </Link>
            )}
          </nav>
        </div>
      </div>

      <div className="mt-auto border-t border-line bg-subtle/60 p-4">
        <div className="flex items-center justify-between rounded-xl border border-line bg-subtle/90 p-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-xs font-semibold text-white">
                {activeAdmin.initials}
              </div>
              <span
                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-line ${
                  activeAdmin.isOnline ? "bg-success" : "bg-line-strong"
                }`}
              />
            </div>

            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs font-semibold text-ink">
                {activeAdmin.name}
              </p>
              <p className="mt-0.5 truncate text-2xs font-semibold tracking-caps text-brand uppercase">
                {activeAdmin.roleLabel}
              </p>
              <p className="mt-0.5 truncate text-2xs text-ink-3">
                {activeAdmin.company}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            className="shrink-0 rounded-lg p-1.5 text-ink-2 transition-colors hover:bg-line/70 hover:text-brand"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}