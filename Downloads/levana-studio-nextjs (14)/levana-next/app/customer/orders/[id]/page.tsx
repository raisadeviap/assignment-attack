"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
  ArrowLeft,
  Truck,
  Package,
  CheckCircle2,
  XCircle,
  FileText,
  Heart,
  ChevronRight,
  Check,
  Tag,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import { orderStatus, statusLabel, TONE_BADGE } from "@/lib/ui/status";
import AccountSidebar from "@/components/public/AccountSidebar";

type OrderItemDetail = {
  id: string;
  productName: string;
  variantName: string;
  sku: string;
  price: number;
  quantity: number;
  subtotal: number;
  imageUrl: string;
};

type PaymentDetail = {
  id: string;
  trxCode: string;
  paymentMethod: string;
  channelDetail: string;
  amount: number;
  adminFee: number;
  netAmount: number;
  paymentStatus: string;
  note: string;
  createdAt: string;
};

type ShippingDetail = {
  id: string;
  courier: string;
  service: string;
  trackingNumber: string;
  shippingStatus: string;
  shippedDate: string;
  deliveredDate: string;
};

type OrderDetailData = {
  id: string;
  orderCode: string;
  createdAt: string;
  status: string;
  statusSubtext: string;
  paymentStatus: string;
  paymentMethod: string;
  courierName: string;
  serviceType: string;
  trackingCode: string;
  shippingEta: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerNote: string;
  city: string;
  shippingAddress: string;
  subtotal: number;
  shippingCost: number;
  discountAmount: number;
  voucherCode: string;
  serviceFee: number;
  totalAmount: number;
  cancelReason: string;
  refundStatus: string;
  items: OrderItemDetail[];
  payment: PaymentDetail | null;
  shipping: ShippingDetail | null;
};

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

function formatShortDateId(iso: string) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function formatEtaDateId(iso: string, fallbackText: string) {
  const d = new Date(iso || Date.now());
  if (!Number.isNaN(d.getTime())) {
    const target = new Date(d.getTime() + 2 * 24 * 60 * 60 * 1000);
    return target.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  return fallbackText || "Estimasi 2–3 hari kerja";
}

function getStatusBadge(status: string) {
  const { label, tone } = orderStatus(status);
  return { label, className: TONE_BADGE[tone] };
}

function CustomerOrderDetailInner(): React.JSX.Element {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const rawId = decodeURIComponent(String(params?.id || ""));

  const [loading, setLoading] = useState<boolean>(true);
  const [userId, setUserId] = useState<string>("");
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [cartQty, setCartQty] = useState<number>(0);
  const [order, setOrder] = useState<OrderDetailData | null>(null);
  const [confirming, setConfirming] = useState<boolean>(false);
  const [buyingAgainId, setBuyingAgainId] = useState<string | null>(null);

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

    async function loadDetail() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (!active) return;
      setUserId(authUser.id);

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
      if (active) {
        setFullName(
          String(
            profileRow?.name ||
              meta.name ||
              authUser.email?.split("@")[0] ||
              "Member Levana"
          )
        );
        setEmail(String(profileRow?.email || authUser.email || ""));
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

      let foundOrder: Record<string, unknown> | null = null;

      if (isValidUuid(rawId)) {
        const { data } = await supabase
          .from("orders")
          .select("*")
          .eq("id", rawId)
          .maybeSingle();
        if (data) foundOrder = data as Record<string, unknown>;
      }

      // order codes only contain letters, digits, "#" and "-" (no filter syntax from the URL)
      if (!foundOrder && /^#?[A-Za-z0-9-]{3,40}$/.test(rawId)) {
        const bare = rawId.replace(/^#/, "");
        const { data } = await supabase
          .from("orders")
          .select("*")
          .in("order_code", [bare, `#${bare}`])
          .limit(1)
          .maybeSingle();
        if (data) foundOrder = data as Record<string, unknown>;
      }

      if (!foundOrder && typeof window !== "undefined") {
        const rawLocal = window.localStorage.getItem(
          `levana_orders_${authUser.id}`
        );
        if (rawLocal) {
          try {
            const arr = JSON.parse(rawLocal);
            if (Array.isArray(arr)) {
              const matched = arr.find((item) => {
                const rec = item as Record<string, unknown>;
                return (
                  String(rec.id || "") === rawId ||
                  String(rec.order_code || "") === rawId ||
                  String(rec.order_number || "") === rawId
                );
              });
              if (matched) foundOrder = matched as Record<string, unknown>;
            }
          } catch {
            // abaikan jika JSON tidak valid
          }
        }
      }

      if (!foundOrder) {
        if (active) {
          setOrder(null);
          setLoading(false);
        }
        return;
      }

      const resolvedDbId = String(foundOrder.id || "");
      let mappedItems: OrderItemDetail[] = [];
      let mappedPayment: PaymentDetail | null = null;
      let mappedShipping: ShippingDetail | null = null;

      if (isValidUuid(resolvedDbId)) {
        const { data: itemRows } = await supabase
          .from("order_items")
          .select(
            "id, product_name, variant_name, sku, price, quantity, subtotal"
          )
          .eq("order_id", resolvedDbId);

        if (Array.isArray(itemRows) && itemRows.length > 0) {
          mappedItems = itemRows.map((ir) => ({
            id: String(ir.id),
            productName: String(ir.product_name || "Mini Pashmina"),
            variantName: String(ir.variant_name || "BURGUNDY ELEGAN"),
            sku: String(ir.sku || "-"),
            price: Number(ir.price || 0),
            quantity: Number(ir.quantity || 1),
            subtotal: Number(ir.subtotal || 0),
            imageUrl: String(
              foundOrder?.item_image || "/images/product-burgundy.png"
            ),
          }));
        }

        const { data: payRow } = await supabase
          .from("payments")
          .select(
            "id, trx_code, payment_method, channel_detail, amount, admin_fee, net_amount, payment_status, note, created_at"
          )
          .eq("order_id", resolvedDbId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (payRow) {
          mappedPayment = {
            id: String(payRow.id),
            trxCode: String(payRow.trx_code || "-"),
            paymentMethod: String(payRow.payment_method || "QRIS Dinamis"),
            channelDetail: String(payRow.channel_detail || "-"),
            amount: Number(payRow.amount || 0),
            adminFee: Number(payRow.admin_fee || 0),
            netAmount: Number(payRow.net_amount || 0),
            paymentStatus: String(payRow.payment_status || "Lunas"),
            note: String(payRow.note || ""),
            createdAt: String(payRow.created_at || ""),
          };
        }

        const { data: shipRow } = await supabase
          .from("shippings")
          .select(
            "id, courier, service, tracking_number, shipping_status, shipped_date, delivered_date"
          )
          .eq("order_id", resolvedDbId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (shipRow) {
          mappedShipping = {
            id: String(shipRow.id),
            courier: String(shipRow.courier || "Kurir"),
            service: String(shipRow.service || "REG"),
            trackingNumber: String(shipRow.tracking_number || ""),
            shippingStatus: String(shipRow.shipping_status || "Sedang Dikemas"),
            shippedDate: String(shipRow.shipped_date || ""),
            deliveredDate: String(shipRow.delivered_date || ""),
          };
        }
      }

      if (mappedItems.length === 0 && Array.isArray(foundOrder.items)) {
        mappedItems = (foundOrder.items as Record<string, unknown>[]).map(
          (it, idx) => {
            const qty = Math.max(1, Number(it.quantity || 1));
            const price = Number(it.price || 119000);
            return {
              id: String(it.id || `item-${idx}`),
              productName: String(it.name || "Mini Pashmina"),
              variantName: String(it.variant || "BURGUNDY ELEGAN"),
              sku: String(it.id || "-"),
              price,
              quantity: qty,
              subtotal: price * qty,
              imageUrl: String(it.imageUrl || "/images/product-burgundy.png"),
            };
          }
        );
      }

      if (mappedItems.length === 0) {
        const sub = Number(foundOrder.subtotal || foundOrder.total_amount || 0);
        mappedItems = [
          {
            id: "summary-item",
            productName: String(
              foundOrder.item_title || "Mini Pashmina"
            ),
            variantName: String(foundOrder.item_meta || "Modal Viscose (100% viscose) by AirTechnology"),
            sku: "-",
            price: sub,
            quantity: 1,
            subtotal: sub,
            imageUrl: String(
              foundOrder.item_image || "/images/product-burgundy.png"
            ),
          },
        ];
      }

      const rawCode = String(
        foundOrder.order_code || foundOrder.order_number || rawId
      );

      if (active) {
        setOrder({
          id: resolvedDbId || rawId,
          orderCode: rawCode.startsWith("#") ? rawCode : `#${rawCode}`,
          createdAt: String(foundOrder.created_at || new Date().toISOString()),
          status: String(foundOrder.status || "processing"),
          statusSubtext: String(
            foundOrder.status_subtext || "Pesanan sedang diproses"
          ),
          paymentStatus: String(foundOrder.payment_status || "Lunas"),
          paymentMethod: String(foundOrder.payment_method || "QRIS Dinamis"),
          courierName: String(
            foundOrder.courier_name ||
              foundOrder.courier ||
              mappedShipping?.courier ||
              "Kurir"
          ),
          serviceType: String(
            foundOrder.service_type || mappedShipping?.service || "REG"
          ),
          trackingCode: String(
            foundOrder.tracking_number ||
              foundOrder.tracking_code ||
              mappedShipping?.trackingNumber ||
              ""
          ),
          shippingEta: String(
            foundOrder.shipping_eta ||
              foundOrder.courier_eta ||
              ""
          ),
          customerName: String(
            foundOrder.customer_name || foundOrder.recipient_name || ""
          ),
          customerPhone: String(
            foundOrder.customer_phone || foundOrder.recipient_phone || "-"
          ),
          customerEmail: String(foundOrder.customer_email || ""),
          customerNote: String(
            foundOrder.customer_note || foundOrder.courier_note || ""
          ),
          city: String(foundOrder.city || ""),
          shippingAddress: String(foundOrder.shipping_address || "-"),
          subtotal: Number(
            foundOrder.subtotal ||
              mappedItems.reduce((acc, item) => acc + item.subtotal, 0)
          ),
          shippingCost: Number(foundOrder.shipping_cost || 0),
          discountAmount: Number(foundOrder.discount_amount || 0),
          voucherCode: String(foundOrder.voucher_code || ""),
          serviceFee: Number(foundOrder.service_fee ?? 0),
          totalAmount: Number(foundOrder.total_amount || 0),
          cancelReason: String(foundOrder.cancel_reason || ""),
          refundStatus: String(foundOrder.refund_status || "none"),
          items: mappedItems,
          payment: mappedPayment,
          shipping: mappedShipping,
        });
        setLoading(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
    };
  }, [rawId, router]);

  const handleMarkReceived = async () => {
    if (!order) return;
    setConfirming(true);
    const nowIso = new Date().toISOString();

    if (isValidUuid(order.id)) {
      // confirmed on the server (customers have no write access to orders)
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch("/api/orders/received", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
        body: JSON.stringify({ orderId: order.id }),
      });
      if (!res.ok) {
        setConfirming(false);
        return;
      }
    }

    setOrder((prev) =>
      prev
        ? {
            ...prev,
            status: "delivered",
            statusSubtext: "Pesanan telah diterima oleh pembeli",
          }
        : prev
    );
    setConfirming(false);
  };

  const handleBuyAgain = async (item: OrderItemDetail) => {
    setBuyingAgainId(item.id);
    if (typeof window !== "undefined") {
      try {
        const rawFallback = window.localStorage.getItem("levana_fallback_cart");
        const currentArr = rawFallback ? JSON.parse(rawFallback) : [];
        const nextArr = Array.isArray(currentArr) ? currentArr : [];
        nextArr.push({
          id: item.sku && item.sku !== "-" ? item.sku : item.id,
          name: item.productName,
          variant: item.variantName,
          spec: "Ukuran: 155 × 60 cm • Double Stitch",
          price: item.price,
          quantity: item.quantity || 1,
          imageUrl: item.imageUrl || "/images/product-burgundy.png",
        });
        window.localStorage.setItem(
          "levana_fallback_cart",
          JSON.stringify(nextArr)
        );
      } catch {
        // abaikan jika storage penuh
      }
    }
    setBuyingAgainId(null);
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

  const badge = getStatusBadge(order?.status || "processing");
  const stLower = (order?.status || "").toLowerCase();
  const isDelivered =
    stLower === "delivered" || stLower === "completed" || stLower === "selesai";
  const isShipped = stLower === "shipped" || stLower === "dikirim";
  const isCancelled =
    stLower === "cancelled" || stLower === "canceled" || stLower === "dibatalkan";

  // Paket baru bisa dikonfirmasi diterima setelah admin mengirim (ada resi / status Dikirim)
  const canConfirmReceived = isShipped;
  // Only unpaid orders can be cancelled by the customer (paid orders: contact admin)
  const isUnpaid =
    ["pending", "unpaid", "waiting_payment"].includes(stLower) &&
    !/lunas|paid|dibayar|settle/i.test(order?.paymentStatus || "");
  const canCancel = isUnpaid;
  const payHref = order ? `/customer/pay/${encodeURIComponent(order.orderCode.replace(/^#/, ""))}` : "";

  const totalItemsQty = order
    ? order.items.reduce((acc, item) => acc + item.quantity, 0)
    : 0;

  return (
    <PublicLayout>
      <div className="text-ink">

      <div className="container-page pt-6 pb-20">
        {/* Breadcrumb & Back Link */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
          <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Akun saya", href: "/customer/profile" }, { label: "Pesanan saya", href: "/customer/orders" }, { label: `Detail ${order?.orderCode || rawId || "PESANAN"}` }]} />

          <Link
            href="/customer/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 normal-case hover:text-brand"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Daftar Pesanan</span>
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-10 text-center text-xs text-ink-2">
            Memuat detail pesanan...
          </div>
        ) : !order ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-10 text-center">
            <p className="text-lg font-medium text-ink">
              Detail pesanan tidak ditemukan
            </p>
            <p className="mt-1 text-xs text-ink-2">
              ID atau kode pesanan &ldquo;{rawId}&rdquo; tidak ditemukan pada akun{" "}
              {userId ? "kamu" : "ini"}.
            </p>
            <Link
              href="/customer/orders"
              className="btn-primary btn-sm mt-4"
            >
              <span>Lihat pesanan saya</span>
            </Link>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <AccountSidebar className="lg:col-span-3" />

            {/* Main Content Column */}
            <div className="space-y-5 lg:col-span-9">
              {/* Order Header Card */}
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-serif text-xl text-ink sm:text-2xl font-medium">
                        Detail Pesanan {order.orderCode}
                      </h1>
                      <span
                        className={badge.className}
                      >
                        • {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-2">
                      Waktu Pemesanan:{" "}
                      <strong className="font-semibold text-ink">
                        {formatDateTimeId(order.createdAt)} WIB
                      </strong>{" "}
                      • Pembayaran{" "}
                      {order.payment?.paymentMethod || order.paymentMethod}{" "}
                      {order.payment?.paymentStatus || order.paymentStatus}
                    </p>
                    {order.trackingCode && (
                      <p className="mt-0.5 text-xs text-ink-2">
                        No. Resi ({order.courierName}):{" "}
                        <strong className="num text-brand">
                          {order.trackingCode}
                        </strong>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-subtle px-3 py-2 text-2xs font-semibold tracking-caps text-ink uppercase transition hover:border-brand hover:text-brand"
                    >
                      <FileText className="h-3.5 w-3.5 text-brand" />
                      <span>Unduh faktur / invoice</span>
                    </button>
                  </div>
                </div>

                {order.cancelReason && (
                  <div className="mt-3.5 rounded-xl border border-brand/20 bg-brand-soft p-3 text-xs text-brand">
                    <strong>Alasan Pembatalan:</strong> {order.cancelReason}
                    {order.refundStatus && order.refundStatus !== "none"
                      ? ` • Status Refund: ${order.refundStatus}`
                      : ""}
                  </div>
                )}

                {(canConfirmReceived || canCancel) && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                    {isUnpaid && (
                      <Link href={payHref} className="btn-primary btn-sm">
                        Bayar sekarang
                      </Link>
                    )}
                    {canConfirmReceived && (
                      <button
                        type="button"
                        disabled={confirming}
                        onClick={handleMarkReceived}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-1.5 text-xs font-medium text-white hover:bg-success disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Konfirmasi diterima</span>
                      </button>
                    )}
                    {canCancel && (
                      <Link
                        href={`/customer/orders/${encodeURIComponent(
                          order.id
                        )}/cancel`}
                        className="btn-secondary btn-sm"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Batalkan pesanan</span>
                      </Link>
                    )}
                  </div>
                )}
              </section>

              {/* Status Pemrosesan Pesanan (4-Step Timeline) */}
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
                      STATUS PROGRES
                    </p>
                    <h2 className="mt-0.5 text-base font-medium text-ink">
                      Status Pemrosesan Pesanan
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                      ESTIMASI SAMPAI
                    </p>
                    <p className="text-xs font-medium text-ink">
                      {formatEtaDateId(order.createdAt, order.shippingEta)}
                    </p>
                  </div>
                </div>

                {(() => {
                  const step1Done = true;
                  const step2Done =
                    isShipped || isDelivered || stLower === "processing";
                  const step3Active = isShipped;
                  const step3Done = isDelivered;
                  const step4Done = isDelivered;

                  return (
                    <div className="relative mt-6 grid grid-cols-4 gap-2 text-center">
                      <div className="flex flex-col items-center">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            step1Done
                              ? "bg-brand text-white"
                              : "border border-line-strong bg-subtle text-ink-2"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </div>
                        <p className="mt-2 text-xs font-semibold text-ink">
                          1. Belum Bayar
                        </p>
                        <p className="mt-0.5 text-2xs text-brand">
                          {order.paymentStatus} ({formatShortDateId(order.createdAt)})
                        </p>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            step2Done
                              ? "bg-brand text-white"
                              : "border border-line-strong bg-subtle text-ink-2"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </div>
                        <p className="mt-2 text-xs font-semibold text-ink">
                          2. Sedang Dikemas
                        </p>
                        <p className="mt-0.5 text-2xs text-brand">
                          {isShipped || isDelivered
                            ? `Selesai (${formatShortDateId(order.createdAt)})`
                            : "Sedang Diproses"}
                        </p>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            step3Done
                              ? "bg-brand text-white"
                              : step3Active
                              ? "border-2 border-brand bg-brand-soft text-brand"
                              : "border border-line-strong bg-subtle text-ink-2"
                          }`}
                        >
                          <Truck className="h-4 w-4" />
                        </div>
                        <p className="mt-2 text-xs font-semibold text-ink">
                          3. Dikirim
                        </p>
                        <p className="mt-0.5 text-2xs text-brand">
                          {step3Active
                            ? "Dalam Perjalanan"
                            : step3Done
                            ? "Telah Dikirim"
                            : "Menunggu Jadwal"}
                        </p>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            step4Done
                              ? "bg-success text-white"
                              : "border border-line-strong bg-subtle text-ink-3"
                          }`}
                        >
                          <Package className="h-4 w-4" />
                        </div>
                        <p className="mt-2 text-xs font-semibold text-ink-2">
                          4. Selesai
                        </p>
                        <p className="mt-0.5 text-2xs text-ink-3">
                          {step4Done
                            ? "Pesanan Diterima"
                            : "Menunggu Penerimaan"}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* Daftar Produk */}
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3.5">
                  <div>
                    <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
                      KOLEKSI TERPILIH
                    </p>
                    <h2 className="mt-0.5 text-base font-medium text-ink">
                      Daftar Produk ({totalItemsQty} Barang)
                    </h2>
                  </div>
                  <span className="text-2xs text-ink-2">
                    Modal Viscose
                  </span>
                </div>

                <div className="space-y-3">
                  {order.items.map((it, idx) => (
                    <div
                      key={it.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-subtle p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3.5">
                        <img
                          src={it.imageUrl || "/images/product-burgundy.png"}
                          alt={it.productName}
                          className="h-20 w-16 shrink-0 rounded-lg border border-line bg-surface object-cover"
                        />
                        <div>
                          <p className="text-xs font-medium text-ink sm:text-sm">
                            {it.productName}
                          </p>
                          <p className="mt-0.5 text-2xs text-ink-2">
                            {it.variantName} • Ukuran: 155 × 60 cm • Double Stitch
                          </p>
                          <p className="text-2xs text-ink-2">
                            Bahan: Modal Viscose (100% viscose) by AirTechnology
                          </p>
                          <p className="mt-1.5 text-xs text-ink">
                            <strong className="font-semibold">
                              {formatRupiah(it.price)}
                            </strong>{" "}
                            <span className="text-ink-2">
                              × {it.quantity} pcs
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center">
                        <span className="text-sm font-medium text-ink">
                          {formatRupiah(it.subtotal)}
                        </span>
                        <button
                          type="button"
                          disabled={buyingAgainId === it.id}
                          onClick={() => handleBuyAgain(it)}
                          className="rounded border border-line-strong bg-surface px-2.5 py-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase transition hover:border-brand hover:text-brand disabled:opacity-60"
                        >
                          Beli lagi
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Informasi Pengiriman & Penerima */}
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center gap-2 pb-3.5">
                  <MapPin className="h-4 w-4 text-brand" />
                  <h2 className="text-base font-medium text-ink">
                    Informasi Pengiriman &amp; Penerima
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-line bg-subtle p-4">
                    <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                      ALAMAT PENERIMA
                    </p>
                    <p className="mt-1.5 text-xs font-semibold text-ink">
                      {order.customerName || fullName}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-2">
                      {order.customerPhone}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-ink-2">
                      {order.shippingAddress}
                    </p>
                  </div>

                  <div className="rounded-xl border border-line bg-subtle p-4">
                    <p className="text-sm font-medium text-ink">Catatan untuk kurir</p>
                    {order.customerNote?.trim() ? (
                      <p className="mt-2 rounded-sm border border-line bg-surface p-3 text-sm text-ink-2">
                        {order.customerNote}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-ink-3">Tidak ada catatan.</p>
                    )}
                  </div>
                </div>
              </section>

              {/* Ringkasan Pembayaran */}
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <h2 className="text-base font-medium text-ink">
                    Ringkasan Pembayaran
                  </h2>
                  <span className="rounded bg-success-soft px-2 py-0.5 text-2xs font-semibold tracking-caps text-success uppercase">
                    {order.payment?.paymentStatus || order.paymentStatus}
                  </span>
                </div>

                <div className="mt-3.5 space-y-2 text-xs">
                  <div className="flex justify-between text-ink-2">
                    <span>Subtotal Produk ({totalItemsQty} barang)</span>
                    <span className="text-ink">
                      {formatRupiah(order.subtotal)}
                    </span>
                  </div>

                  <div className="flex justify-between text-ink-2">
                    <span>
                      Ongkos Kirim ({order.courierName} • {order.serviceType})
                    </span>
                    <span className="text-ink">
                      {formatRupiah(order.shippingCost)}
                    </span>
                  </div>

                  {order.discountAmount > 0 && (
                    <div className="flex justify-between text-brand">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        <span>
                          Diskon voucher{order.voucherCode ? ` (${order.voucherCode})` : ""}
                        </span>
                      </span>
                      <span className="font-semibold">
                        -{formatRupiah(order.discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-ink-2">
                    <span>Biaya Layanan</span>
                    <span className="text-ink">
                      {formatRupiah(order.serviceFee)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-line pt-3">
                    <span className="text-sm font-medium text-ink">
                      Total Tagihan
                    </span>
                    <span className="text-lg font-medium text-brand">
                      {formatRupiah(order.totalAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs text-ink-2">
                    <span>Metode Pembayaran</span>
                    <span className="font-medium text-ink">
                      •{" "}
                      {order.payment?.paymentMethod || order.paymentMethod}{" "}
                      ({statusLabel(order.payment?.paymentStatus || order.paymentStatus)})
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      </div>
    </PublicLayout>
  );
}

export default function CustomerOrderDetailPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
          Memuat detail pesanan...
        </div>
      }
    >
      <CustomerOrderDetailInner />
    </Suspense>
  );
}