"use client";
// Admin top bar: open the live store and see orders that need processing.
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ExternalLink, Store } from "lucide-react";
import { supabase } from "@/lib/supabase";

/** Paid orders waiting to be packed & shipped (status "processing"). */
function useOrdersToProcess(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { count: c, error } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "processing");
      if (alive && !error) setCount(c || 0);
    };
    load();
    const t = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);
  return count;
}

export default function AdminTopbar() {
  const pending = useOrdersToProcess();

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-end gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur sm:gap-6 sm:px-6 lg:px-8">
      <a
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
        title="Buka website toko di tab baru"
      >
        <Store className="h-4 w-4" />
        <span className="hidden sm:inline">Lihat Toko Live</span>
        <ExternalLink className="h-3.5 w-3.5 opacity-60" />
      </a>

      <Link
        href="/admin/pesanan"
        className="relative rounded-lg p-2 text-ink-2 transition-colors hover:bg-subtle hover:text-brand"
        aria-label={pending ? `${pending} pesanan perlu diproses` : "Tidak ada pesanan yang perlu diproses"}
        title={pending ? `${pending} pesanan sudah dibayar & perlu diproses` : "Belum ada pesanan baru untuk diproses"}
      >
        <Bell className="h-5 w-5" />
        {pending > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
            {pending > 99 ? "99+" : pending}
          </span>
        )}
      </Link>

    </header>
  );
}
