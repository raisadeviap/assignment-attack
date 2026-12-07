"use client";

import { statusLabel } from "@/lib/ui/status";
import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ChevronDown,
  User,
  ClipboardList,
  LogOut,
  ShoppingBag,
  Search,
  MapPin,
  Mail,
  MessageCircle,
  ChevronRight,
  Heart,
  Truck,
  FileText,
  RotateCcw,
  Star,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  X,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import AccountSidebar from "@/components/public/AccountSidebar";

type OrderListItem = {
  id: string;
  productName: string;
  variantName: string;
  specText: string;
  price: number;
  quantity: number;
  imageUrl: string;
};

type CustomerOrderCard = {
  id: string;
  orderCode: string;
  createdAt: string;
  status: string;
  statusSubtext: string;
  paymentStatus: string;
  paymentMethod: string;
  courierName: string;
  trackingCode: string;
  shippingEta: string;
  customerName: string;
  shippingAddress: string;
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
  items: OrderListItem[];
};

type FilterTab =
  | "all"
  | "unpaid"
  | "processing"
  | "shipped"
  | "cancelled";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(val: string): boolean {
  return UUID_REGEX.test(val.trim());
}

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function formatDateTimeId(iso: string) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}


function normalizeStatusCategory(
  status: string,
  paymentStatus: string
): "unpaid" | "processing" | "shipped" | "delivered" | "cancelled" {
  const s = (status || "").trim().toLowerCase();
  const p = (paymentStatus || "").trim().toLowerCase();

  if (s === "cancelled" || s === "canceled" || s === "dibatalkan") {
    return "cancelled";
  }
  if (s === "delivered" || s === "completed" || s === "selesai") {
    return "delivered";
  }
  if (s === "shipped" || s === "dikirim" || s === "in_transit") {
    return "shipped";
  }
  // New orders from checkout are status "pending" + payment "Menunggu Pembayaran"
  const paid = /lunas|paid|dibayar|settle/.test(p);
  if (
    !paid &&
    (s === "pending" ||
      s === "unpaid" ||
      s === "pending_payment" ||
      s === "waiting_payment" ||
      p === "belum bayar" ||
      p === "unpaid" ||
      p === "pending" ||
      p.startsWith("menunggu"))
  ) {
    return "unpaid";
  }
  return "processing";
}

function getOrderHeaderBadge(
  category: "unpaid" | "processing" | "shipped" | "delivered" | "cancelled"
) {
  if (category === "shipped") {
    return {
      label: "Dikirim",
      className: "badge-info",
    };
  }
  if (category === "delivered") {
    return {
      label: "Selesai",
      className: "badge-success",
    };
  }
  if (category === "cancelled") {
    return {
      label: "Dibatalkan",
      className: "badge-danger",
    };
  }
  if (category === "unpaid") {
    return {
      label: "Menunggu pembayaran",
      className: "badge-warning",
    };
  }
  return {
    label: "Dikemas",
    className: "badge-info",
  };
}

function CustomerOrdersInner(): React.JSX.Element {
  const router = useRouter();

  const [loading, setLoading] = useState<boolean>(true);
  const [userId, setUserId] = useState<string>("");
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [cartQty, setCartQty] = useState<number>(0);
  const [orders, setOrders] = useState<CustomerOrderCard[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(
    null
  );

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (active) {
        setUserId(authUser.id);
      }

      // close own unpaid orders older than 24 h (server re-checks and returns the stock)
      await fetch("/api/orders/expire", {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionData?.session?.access_token || ""}` },
      }).catch(() => undefined);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profileRow?.role === "owner" || profileRow?.role === "staff") {
        router.replace("/admin");
        return;
      }

      const meta = authUser.user_metadata || {};
      const resolvedName = String(
        profileRow?.name ||
          meta.name ||
          authUser.email?.split("@")[0] ||
          "Member Levana"
      );
      const resolvedEmail = String(profileRow?.email || authUser.email || "");

      if (active) {
        setFullName(resolvedName);
        setEmail(resolvedEmail);
        if (profileRow?.avatar_url || meta.avatar_url) {
          setAvatarUrl(String(profileRow?.avatar_url || meta.avatar_url));
        }
      }

      const { data: cartRow } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (cartRow?.id) {
        const { data: cItems } = await supabase
          .from("cart_items")
          .select("quantity")
          .eq("cart_id", cartRow.id);
        if (Array.isArray(cItems) && active) {
          setCartQty(
            cItems.reduce(
              (sum, r) => sum + Math.max(1, Number(r.quantity || 1)),
              0
            )
          );
        }
      }

      const collected: CustomerOrderCard[] = [];
      const seenKeys = new Set<string>();

      const { data: dbOrders } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", authUser.id)
        .order("created_at", { ascending: false });

      if (Array.isArray(dbOrders) && dbOrders.length > 0) {
        const orderIds = dbOrders
          .map((o) => String(o.id || ""))
          .filter(Boolean);

        const itemsByOrder = new Map<string, OrderListItem[]>();
        const trackingByOrder = new Map<string, string>();

        if (orderIds.length > 0) {
          const { data: dbItems } = await supabase
            .from("order_items")
            .select(
              "id, order_id, product_name, variant_name, price, quantity"
            )
            .in("order_id", orderIds);

          if (Array.isArray(dbItems)) {
            for (const ir of dbItems) {
              const oid = String(ir.order_id || "");
              const list = itemsByOrder.get(oid) || [];
              list.push({
                id: String(ir.id),
                productName: String(
                  ir.product_name || "Mini Pashmina"
                ),
                variantName: String(ir.variant_name || "Burgundy"),
                specText: "Ukuran: 155×60 cm",
                price: Number(ir.price || 119000),
                quantity: Math.max(1, Number(ir.quantity || 1)),
                imageUrl: "/images/product-burgundy.png",
              });
              itemsByOrder.set(oid, list);
            }
          }

          const { data: dbShippings } = await supabase
            .from("shippings")
            .select("order_id, tracking_number")
            .in("order_id", orderIds);

          if (Array.isArray(dbShippings)) {
            for (const sr of dbShippings) {
              const oid = String(sr.order_id || "");
              const trk = String(sr.tracking_number || "").trim();
              if (oid && trk) {
                trackingByOrder.set(oid, trk);
              }
            }
          }
        }

        for (const row of dbOrders) {
          const rec = row as Record<string, unknown>;
          const id = String(rec.id || "");
          const rawCode = String(rec.order_code || id);
          const orderCode = rawCode.startsWith("#") ? rawCode : `#${rawCode}`;
          const dedupKey = id || orderCode;
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          let mappedItems = itemsByOrder.get(id) || [];
          const fallbackImg = String(
            rec.item_image || "/images/product-burgundy.png"
          );

          if (mappedItems.length > 0) {
            mappedItems = mappedItems.map((it, idx) => ({
              ...it,
              imageUrl: idx === 0 ? fallbackImg : it.imageUrl,
            }));
          } else {
            mappedItems = [
              {
                id: `${id}-summary`,
                productName: String(
                  rec.item_title || "Mini Pashmina"
                ),
                variantName: String(rec.item_meta || "Modal Viscose (100% viscose) by AirTechnology"),
                specText: "Ukuran: 155×60 cm",
                price: Number(rec.subtotal || rec.total_amount || 119000),
                quantity: 1,
                imageUrl: fallbackImg,
              },
            ];
          }

          const trackingVal = String(
            rec.tracking_number ||
              rec.tracking_code ||
              trackingByOrder.get(id) ||
              ""
          ).trim();

          collected.push({
            id,
            orderCode,
            createdAt: String(rec.created_at || new Date().toISOString()),
            status: String(rec.status || "processing"),
            statusSubtext: String(
              rec.status_subtext || ""
            ),
            paymentStatus: String(rec.payment_status || "Lunas"),
            paymentMethod: String(rec.payment_method || "QRIS Dinamis"),
            courierName: String(
              rec.courier_name || rec.courier || "Kurir"
            ),
            trackingCode: trackingVal,
            shippingEta: String(
              rec.shipping_eta || rec.courier_eta || ""
            ),
            customerName: String(rec.customer_name || resolvedName),
            shippingAddress: String(rec.shipping_address || "-"),
            subtotal: Number(rec.subtotal || rec.total_amount || 0),
            shippingCost: Number(rec.shipping_cost || 0),
            totalAmount: Number(rec.total_amount || 0),
            items: mappedItems,
          });
        }
      }

      if (typeof window !== "undefined") {
        const rawLocal = window.localStorage.getItem(
          `levana_orders_${authUser.id}`
        );
        if (rawLocal) {
          try {
            const parsed = JSON.parse(rawLocal);
            if (Array.isArray(parsed)) {
              for (const entry of parsed) {
                const rec = entry as Record<string, unknown>;
                const id = String(rec.id || rec.order_number || "");
                const rawCode = String(
                  rec.order_code || rec.order_number || id
                );
                const orderCode = rawCode.startsWith("#")
                  ? rawCode
                  : `#${rawCode}`;
                const dedupKey = id || orderCode;
                if (!dedupKey || seenKeys.has(dedupKey)) continue;
                seenKeys.add(dedupKey);

                const rawItems = Array.isArray(rec.items)
                  ? (rec.items as Record<string, unknown>[])
                  : [];

                const mappedItems: OrderListItem[] =
                  rawItems.length > 0
                    ? rawItems.map((it, idx) => ({
                        id: String(it.id || `${dedupKey}-it-${idx}`),
                        productName: String(
                          it.name || "Mini Pashmina"
                        ),
                        variantName: String(it.variant || "Burgundy"),
                        specText: String(it.spec || "Ukuran: 155×60 cm"),
                        price: Number(it.price || 119000),
                        quantity: Math.max(1, Number(it.quantity || 1)),
                        imageUrl: String(
                          it.imageUrl ||
                            it.image_url ||
                            "/images/product-burgundy.png"
                        ),
                      }))
                    : [
                        {
                          id: `${dedupKey}-sum`,
                          productName: String(
                            rec.item_title || "Mini Pashmina"
                          ),
                          variantName: String(
                            rec.item_meta || "Modal Viscose (100% viscose) by AirTechnology"
                          ),
                          specText: "Ukuran: 155×60 cm",
                          price: Number(
                            rec.subtotal || rec.total_amount || 119000
                          ),
                          quantity: 1,
                          imageUrl: String(
                            rec.item_image || "/images/product-burgundy.png"
                          ),
                        },
                      ];

                collected.push({
                  id: id || orderCode,
                  orderCode,
                  createdAt: String(
                    rec.created_at || new Date().toISOString()
                  ),
                  status: String(rec.status || "processing"),
                  statusSubtext: String(
                    rec.status_subtext || ""
                  ),
                  paymentStatus: String(rec.payment_status || "Lunas"),
                  paymentMethod: String(rec.payment_method || "QRIS Dinamis"),
                  courierName: String(
                    rec.courier_name || rec.courier || "Kurir"
                  ),
                  trackingCode: String(
                    rec.tracking_number || rec.tracking_code || ""
                  ).trim(),
                  shippingEta: String(
                    rec.shipping_eta ||
                      rec.courier_eta ||
                      ""
                  ),
                  customerName: String(rec.customer_name || resolvedName),
                  shippingAddress: String(rec.shipping_address || "-"),
                  subtotal: Number(rec.subtotal || rec.total_amount || 0),
                  shippingCost: Number(rec.shipping_cost || 0),
                  totalAmount: Number(rec.total_amount || 0),
                  items: mappedItems,
                });
              }
            }
          } catch {
            // abaikan JSON tidak valid
          }
        }
      }

      if (active) {
        setOrders(collected);
        setLoading(false);
      }
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, [router]);

  const handleConfirmPackageReceived = async (ord: CustomerOrderCard) => {
    setConfirmingOrderId(ord.id);
    const nowIso = new Date().toISOString();
    const nextSubtext = "Pesanan telah diterima oleh pembeli";

    if (isValidUuid(ord.id)) {
      // confirmed on the server (customers have no write access to orders)
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch("/api/orders/received", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
        body: JSON.stringify({ orderId: ord.id }),
      });
      if (!res.ok) {
        setConfirmingOrderId(null);
        return;
      }
    }

    if (typeof window !== "undefined" && userId) {
      const ordersKey = `levana_orders_${userId}`;
      const rawLocal = window.localStorage.getItem(ordersKey);
      if (rawLocal) {
        try {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed)) {
            const updated = parsed.map((entry) => {
              if (!entry || typeof entry !== "object") return entry;
              const rec = entry as Record<string, unknown>;
              if (
                String(rec.id || "") === ord.id ||
                String(rec.order_code || "") === ord.orderCode
              ) {
                return {
                  ...rec,
                  status: "delivered",
                  status_badge: "SELESAI",
                  status_subtext: nextSubtext,
                };
              }
              return entry;
            });
            window.localStorage.setItem(ordersKey, JSON.stringify(updated));
          }
        } catch {
          // abaikan jika JSON tidak valid
        }
      }
    }

    setOrders((prev) =>
      prev.map((item) =>
        item.id === ord.id
          ? {
              ...item,
              status: "delivered",
              statusSubtext: nextSubtext,
            }
          : item
      )
    );

    setConfirmingOrderId(null);
  };

  const handleCopyTracking = async (orderId: string, code: string) => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTrackingId(orderId);
      setTimeout(() => {
        setCopiedTrackingId((prev) => (prev === orderId ? null : prev));
      }, 1800);
    } catch {
      // abaikan jika clipboard diblokir
    }
  };

  const handleBuyAgainOrder = (ord: CustomerOrderCard) => {
    if (typeof window !== "undefined") {
      try {
        const rawFallback = window.localStorage.getItem("levana_fallback_cart");
        const existing = rawFallback ? JSON.parse(rawFallback) : [];
        const nextList = Array.isArray(existing) ? existing : [];

        for (const it of ord.items) {
          nextList.push({
            id: it.id,
            name: it.productName,
            variant: it.variantName,
            spec: it.specText || "Ukuran: 155×60 cm",
            price: it.price,
            quantity: it.quantity || 1,
            imageUrl: it.imageUrl || "/images/product-burgundy.png",
          });
        }

        window.localStorage.setItem(
          "levana_fallback_cart",
          JSON.stringify(nextList)
        );
      } catch {
        // abaikan jika storage penuh
      }
    }
    router.push("/customer/cart");
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  const firstName =
    fullName.trim().split(/\s+/)[0] ||
    (email ? email.split("@")[0] : "Member");

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "AS";

  const counts = {
    all: orders.length,
    unpaid: orders.filter(
      (o) => normalizeStatusCategory(o.status, o.paymentStatus) === "unpaid"
    ).length,
    processing: orders.filter(
      (o) => normalizeStatusCategory(o.status, o.paymentStatus) === "processing"
    ).length,
    shipped: orders.filter(
      (o) => normalizeStatusCategory(o.status, o.paymentStatus) === "shipped"
    ).length,
    cancelled: orders.filter(
      (o) => normalizeStatusCategory(o.status, o.paymentStatus) === "cancelled"
    ).length,
  };

  const activeOrdersCount = counts.unpaid + counts.processing + counts.shipped;

  const filteredOrders = orders.filter((ord) => {
    const cat = normalizeStatusCategory(ord.status, ord.paymentStatus);
    if (activeTab !== "all" && cat !== activeTab) {
      return false;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    const matchCode = ord.orderCode.toLowerCase().includes(q);
    const matchTracking = ord.trackingCode.toLowerCase().includes(q);
    const matchItem = ord.items.some(
      (it) =>
        it.productName.toLowerCase().includes(q) ||
        it.variantName.toLowerCase().includes(q)
    );

    return matchCode || matchTracking || matchItem;
  });

  const tabs: { key: FilterTab; label: string; count: number; dot?: boolean }[] =
    [
      { key: "all", label: "Semua", count: counts.all },
      { key: "unpaid", label: "Belum Bayar", count: counts.unpaid },
      {
        key: "processing",
        label: "Sedang Dikemas",
        count: counts.processing,
      },
      {
        key: "shipped",
        label: "Dikirim",
        count: counts.shipped,
        dot: counts.shipped > 0,
      },
      { key: "cancelled", label: "Dibatalkan", count: counts.cancelled },
    ];

  return (
    <PublicLayout>
      <div className="text-ink">

      <div className="container-page pt-6 pb-20">
        {/* Breadcrumb */}
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Akun saya", href: "/customer/profile" }, { label: "Pesanan saya" }]} />


        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <AccountSidebar className="lg:col-span-3" />

          {/* Main Column */}
          <div className="space-y-4 lg:col-span-9">
            {/* Search & Status Tabs Bar */}
            <section className="rounded-2xl border border-line bg-surface p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari No. Resi / Produk.."
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3.5 pl-9 text-ink"
                />
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                {tabs.map((t) => {
                  const isActive = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "bg-brand text-white"
                          : "border border-line bg-subtle text-ink-2 hover:border-line-strong"
                      }`}
                    >
                      <span>
                        {t.label} ({t.count})
                      </span>
                      {t.dot && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isActive ? "bg-warning-soft" : "bg-brand"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Orders List */}
            {loading ? (
              <div className="rounded-2xl border border-line bg-surface p-10 text-center text-xs text-ink-2">
                Memuat daftar pesananmu…
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-line bg-surface p-10 text-center">
                <p className="text-lg font-medium text-ink">
                  Belum ada pesanan yang cocok
                </p>
                <p className="mt-1 text-xs text-ink-2">
                  Coba ubah filter tab status, hapus kata kunci pencarian, atau
                  mulai belanja koleksi Mini Pashmina Levana Studio.
                </p>
                <Link
                  href="/shop"
                  className="btn-primary btn-sm mt-4"
                >
                  Belanja sekarang
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((ord) => {
                  const cat = normalizeStatusCategory(
                    ord.status,
                    ord.paymentStatus
                  );
                  const headerBadge = getOrderHeaderBadge(cat);
                  const totalQty = ord.items.reduce(
                    (acc, it) => acc + it.quantity,
                    0
                  );
                  const isActiveShippingOrProcessing =
                    cat === "shipped" || cat === "processing" || cat === "unpaid";

                  return (
                    <article
                      key={ord.id}
                      className="rounded-2xl border border-line bg-surface p-5"
                    >
                      {/* Top Meta Line */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-brand">
                            {ord.orderCode}
                          </span>
                          <span
                            className={headerBadge.className}
                          >
                            {headerBadge.label}
                          </span>
                          <span className="text-xs text-ink-2">
                            • {formatDateTimeId(ord.createdAt)} WIB
                          </span>
                        </div>

                        <p className="text-xs text-ink-2">
                          Metode:{" "}
                          <strong className="font-semibold text-ink">
                            {ord.paymentMethod}
                          </strong>{" "}
                          ({statusLabel(ord.paymentStatus)})
                        </p>
                      </div>

                      {/* Items Rows */}
                      <div className="divide-y divide-line">
                        {ord.items.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-start justify-between gap-4 py-3.5"
                          >
                            <div className="flex items-start gap-3.5">
                              <img
                                src={
                                  it.imageUrl || "/images/product-burgundy.png"
                                }
                                alt={it.productName}
                                className="h-16 w-14 shrink-0 rounded-lg border border-line bg-subtle object-cover"
                              />
                              <div>
                                <p className="text-xs font-medium text-ink sm:text-sm">
                                  {it.productName}
                                </p>
                                <p className="mt-0.5 text-2xs text-ink-2">
                                  {it.specText || "Ukuran: 155×60 cm"} •{" "}
                                  {it.quantity} pcs • {formatRupiah(it.price)}
                                </p>
                                <p className="text-2xs text-ink-2">
                                  Modal Viscose
                                </p>
                              </div>
                            </div>

                            <span className="shrink-0 text-xs font-medium text-ink sm:text-sm">
                              {formatRupiah(it.price * it.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Tracking / Delivery Summary Box */}
                      {isActiveShippingOrProcessing ? (
                        <div className="mt-1 flex flex-col justify-between gap-2 rounded-xl border border-line bg-subtle px-4 py-3 sm:flex-row sm:items-center">
                          <div className="flex items-start gap-2.5">
                            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                            <div className="text-xs">
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                                <span>{ord.courierName}:</span>
                                <span className="num font-semibold text-ink">
                                  {ord.trackingCode ||
                                    "Resi belum tersedia"}
                                </span>
                                {ord.trackingCode && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyTracking(
                                        ord.id,
                                        ord.trackingCode
                                      )
                                    }
                                    title="Salin nomor resi"
                                    className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-2xs text-brand hover:bg-subtle"
                                  >
                                    {copiedTrackingId === ord.id ? (
                                      <Check className="h-3 w-3 text-success" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                              <p className="mt-0.5 text-ink-2">
                                {ord.statusSubtext ||
                                  (cat === "unpaid"
                                    ? "Menunggu pembayaran"
                                    : cat === "processing"
                                    ? "Sedang dikemas di studio"
                                    : "Dalam perjalanan")}
                                {ord.shippingEta && cat !== "unpaid" && (
                                  <>
                                    {" "}•{" "}
                                    <strong className="font-semibold text-brand">{ord.shippingEta}</strong>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="text-left sm:text-right">
                            <span className="block text-2xs text-ink-2">
                              Total Tagihan ({totalQty} Barang):
                            </span>
                            <span className="text-base font-medium text-brand">
                              {formatRupiah(ord.totalAmount)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 flex flex-col justify-between gap-2 rounded-xl border border-line bg-subtle px-4 py-3 sm:flex-row sm:items-center">
                          <div className="text-xs text-ink-2">
                            <p>
                              Total Tagihan (Termasuk Ongkir{" "}
                              {formatRupiah(ord.shippingCost)})
                            </p>
                            <p className="mt-0.5">
                              {cat === "cancelled"
                                ? "Pesanan dibatalkan sebelum pengiriman."
                                : "Pesanan selesai. Terima kasih sudah belanja di Levana!"}
                            </p>
                          </div>

                          <span className="text-base font-medium text-ink">
                            {formatRupiah(ord.totalAmount)}
                          </span>
                        </div>
                      )}

                      {/* Footer Action Bar */}
                      <div className="mt-3.5 flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-brand">
                          {isActiveShippingOrProcessing ? (
                            <>
                              <Clock className="h-3.5 w-3.5" />
                              <span>
                                {cat === "unpaid"
                                  ? "Selesaikan pembayaran agar pesanan diproses"
                                  : cat === "processing"
                                  ? "Sedang dikemas — resi muncul setelah paket diserahkan ke kurir"
                                  : "Paket sedang dalam perjalanan"}
                              </span>
                            </>
                          ) : (
                            <span className="text-ink-2">
                              No. Pesanan {ord.orderCode}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {cat === "unpaid" ? (
                            <>
                              <Link
                                href={`/customer/pay/${encodeURIComponent(ord.orderCode.replace(/^#/, ""))}`}
                                className="btn-primary btn-sm"
                              >
                                Bayar sekarang
                              </Link>
                              <Link
                                href={`/customer/orders/${encodeURIComponent(ord.id)}`}
                                className="btn-secondary btn-sm"
                              >
                                Lihat rincian
                              </Link>
                              <Link
                                href={`/customer/orders/${encodeURIComponent(ord.id)}/cancel`}
                                className="btn-ghost btn-sm"
                              >
                                Batalkan
                              </Link>
                            </>
                          ) : cat === "shipped" ? (
                            <>
                              <button
                                type="button"
                                disabled={confirmingOrderId === ord.id}
                                onClick={() =>
                                  handleConfirmPackageReceived(ord)
                                }
                                className="btn-primary btn-sm"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>
                                  {confirmingOrderId === ord.id
                                    ? "Menyimpan…"
                                    : "Paket diterima"}
                                </span>
                              </button>

                              <Link
                                href={`/customer/orders/${encodeURIComponent(
                                  ord.id
                                )}`}
                                className="btn-secondary btn-sm"
                              >
                                Lihat rincian
                              </Link>

                              <Link
                                href={`/customer/orders/${encodeURIComponent(
                                  ord.id
                                )}`}
                                className="btn-secondary btn-sm"
                              >
                                <FileText className="h-3 w-3 text-brand" />
                                <span>Faktur</span>
                              </Link>
                            </>
                          ) : cat === "processing" ? (
                            <>
                              <span className="self-center text-xs text-ink-3">Menunggu resi dari penjual</span>
                              <Link
                                href={`/customer/orders/${encodeURIComponent(ord.id)}`}
                                className="btn-secondary btn-sm"
                              >
                                Lihat rincian
                              </Link>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBuyAgainOrder(ord)}
                                className="btn-primary btn-sm"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Beli lagi</span>
                              </button>

                              <Link
                                href={`/customer/orders/${encodeURIComponent(
                                  ord.id
                                )}`}
                                className="btn-secondary btn-sm"
                              >
                                Lihat rincian
                              </Link>

                                <Link
                                  href={`/customer/orders/${encodeURIComponent(
                                    ord.id
                                  )}`}
                                  className="btn-secondary btn-sm"
                                >
                                  Unduh invoice
                                </Link>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>


      </div>
    </PublicLayout>
  );
}

export default function CustomerOrdersPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
          Memuat daftar pesanan...
        </div>
      }
    >
      <CustomerOrdersInner />
    </Suspense>
  );
}