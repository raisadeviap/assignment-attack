"use client";
// Shared customer-area sidebar (Akun Saya, Pesanan Saya, Wishlist, Keluar).
// Replaces the sidebar that was copied into each customer page, so every page shows
// the same menu and real counts from Supabase.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { ChevronRight, Heart, LogOut, ReceiptText, User } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { usePublicSession } from "@/lib/public/session";

const DONE_STATUSES = ["completed", "selesai", "delivered", "diterima", "cancelled", "canceled", "dibatalkan", "refunded", "expired", "failed"];

export function isActiveOrderStatus(status: unknown): boolean {
  return !DONE_STATUSES.includes(String(status || "").toLowerCase());
}

export function useActiveOrderCount(userId: string | null): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    supabase
      .from("orders")
      .select("status")
      .eq("user_id", userId)
      .then(({ data }) => {
        if (alive && Array.isArray(data)) setCount(data.filter((o) => isActiveOrderStatus(o.status)).length);
      });
    return () => {
      alive = false;
    };
  }, [userId]);
  return count;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "L") + (parts[1]?.[0] || "")).toUpperCase();
}

export default function AccountSidebar({ className }: { className?: string }) {
  const pathname = usePathname() || "";
  const { userId, fullName, email, avatarUrl, wishlistIds, logout } = usePublicSession();
  const activeOrders = useActiveOrderCount(userId);

  const nav = [
    { href: "/customer/profile", label: "Akun Saya", icon: User, chevron: true, match: (p: string) => p.startsWith("/customer/profile") },
    { href: "/customer/orders", label: "Pesanan Saya", icon: ReceiptText, badge: activeOrders ? `${activeOrders} Aktif` : null, match: (p: string) => p.startsWith("/customer/orders") },
    { href: "/customer/wishlist", label: "Wishlist", icon: Heart, count: wishlistIds.length, match: (p: string) => p.startsWith("/customer/wishlist") },
  ];

  return (
    <aside className={clsx("space-y-5 lg:sticky lg:top-36 lg:self-start", className)}>
      <div className="card flex items-center gap-4 px-4 py-6">
        {avatarUrl ? (
          <img src={avatarUrl} alt={fullName} className="size-10 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-medium text-brand-hover">
            {initialsOf(fullName)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base text-ink">{fullName}</p>
          <p className="truncate text-xs">{email || ""}</p>
        </div>
      </div>
      <nav className="card p-1.5">
        {nav.map((n) => {
          const active = n.match(pathname);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={clsx(
                "flex items-center gap-3 rounded-sm px-3 py-2.5 text-xs font-medium tracking-caps transition",
                active ? "bg-brand-soft font-medium text-brand" : "text-ink-2 hover:bg-subtle hover:text-ink",
              )}
            >
              <n.icon size={16} strokeWidth={1.75} />
              <span className="flex-1">{n.label}</span>
              {n.badge && <span className={clsx("rounded-full px-2 py-0.5 text-2xs", active ? "bg-surface text-brand" : "bg-subtle text-ink-3")}>{n.badge}</span>}
              {n.count !== undefined && <span className="num text-xs text-ink-3">{n.count}</span>}
              {n.chevron && <ChevronRight size={14} className="opacity-60" />}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={logout}
          className="mt-1 flex w-full items-center gap-3 rounded-sm border-t border-line px-3 py-2.5 text-xs font-medium text-brand hover:bg-subtle"
        >
          <LogOut size={15} /> Keluar
        </button>
      </nav>
    </aside>
  );
}
