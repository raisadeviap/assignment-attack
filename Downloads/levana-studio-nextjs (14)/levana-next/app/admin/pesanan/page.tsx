"use client";
import { statusLabel } from "@/lib/ui/status";

import React, { useState, useEffect, useCallback, useRef } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/lib/supabase";
import {
  ShoppingBag,
  Clock,
  Package,
  Truck,
  Search,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Send,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  MapPin,
  Phone,
  User,
  FileText,
  History,
  Printer,
} from "lucide-react";

type OrderTabKey =
  | "Semua"
  | "Menunggu Bayar"
  | "Perlu Diproses"
  | "Dikirim"
  | "Selesai"
  | "Dibatalkan";

type OrderRow = {
  id: string;
  orderCode: string;
  dateLabel: string;
  timeLabel: string;
  customerName: string;
  city: string;
  address: string;
  customerPhone: string;
  itemTitle: string;
  itemMeta: string;
  itemImage?: string | null;
  courierName: string;
  trackingCode: string;
  shippingCost: number;
  serviceFee: number;
  subtotalAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  statusSubtext: string;
  rawTimestamp: number;
};

// unpaid orders are closed after 24 hours (the server does it and returns the stock)
const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function classifyOrderTab(order: {
  status: string;
  paymentStatus: string;
}): Exclude<OrderTabKey, "Semua"> {
  const st = order.status.toLowerCase();
  const pay = order.paymentStatus.toLowerCase();

  if (
    st.includes("batal") ||
    st.includes("cancel") ||
    st.includes("gagal") ||
    st.includes("expired") ||
    pay.includes("gagal") ||
    pay.includes("expired") ||
    pay === "failed"
  ) {
    return "Dibatalkan";
  }

  if (
    st.includes("selesai") ||
    st.includes("diterima") ||
    st.includes("completed") ||
    st.includes("delivered")
  ) {
    return "Selesai";
  }

  if (
    st.includes("kirim") ||
    st.includes("shipped") ||
    st.includes("transit")
  ) {
    return "Dikirim";
  }

  if (
    st.includes("menunggu") ||
    st.includes("belum bayar") ||
    pay === "pending" ||
    pay.includes("menunggu")
  ) {
    return "Menunggu Bayar";
  }

  return "Perlu Diproses";
}

export default function DaftarPesananPage(): React.JSX.Element {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [nowTick, setNowTick] = useState<number>(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [resiInput, setResiInput] = useState<string>("");
  const [savingResi, setSavingResi] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("Semua");
  const [activeTab, setActiveTab] = useState<OrderTabKey>("Semua");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const syncedOrderIdsRef = useRef<Set<string>>(new Set());

  const openDetailModal = (order: OrderRow) => {
    setSelectedOrder(order);
    setResiInput(order.trackingCode || "");
    setResiHint("");
  };

  // Closing an expired order is done on the server (/api/orders/expire): it re-checks the
  // time, cancels the order once and puts its stock back.
  const syncExpiredOrder = useCallback(
    async (orderId: string, _orderCode: string) => {
      void _orderCode;
      if (syncedOrderIdsRef.current.has(orderId)) return;
      syncedOrderIdsRef.current.add(orderId);
      const { data: sess } = await supabase.auth.getSession();
      await fetch("/api/orders/expire", {
        method: "POST",
        headers: { Authorization: `Bearer ${sess?.session?.access_token || ""}` },
      }).catch(() => undefined);
    },
    []
  );

  useEffect(() => {
    setNowTick(Date.now());
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        const currentNow = Date.now();
        const mapped: OrderRow[] = data.map((row, idx) => {
          const created = row.created_at ? new Date(row.created_at) : null;
          const createdMs =
            created && !Number.isNaN(created.getTime()) ? created.getTime() : 0;

          const rawStatus = String(row.status || "Menunggu Pembayaran");
          const rawPayStatus = String(row.payment_status || "pending");
          const lowerSt = rawStatus.toLowerCase();
          const lowerPay = rawPayStatus.toLowerCase();

          const isWaiting =
            (lowerSt.includes("menunggu") ||
              lowerSt.includes("belum bayar") ||
              lowerPay === "pending" ||
              lowerPay.includes("menunggu")) &&
            !lowerSt.includes("batal") &&
            !lowerPay.includes("gagal") &&
            !lowerPay.includes("expired") &&
            lowerPay !== "failed";

          const isExpired =
            isWaiting &&
            createdMs > 0 &&
            currentNow - createdMs >= EXPIRE_AFTER_MS;

          const orderCode = row.order_code || `LVN-${idx + 1}`;
          const totalAmount = Number(row.total_amount ?? 0);
          const shippingCost = Number(row.shipping_cost ?? row.ongkir ?? 0);
          const serviceFee = Number(row.service_fee ?? 0);
          const subtotalAmount = Number(
            row.subtotal ?? Math.max(0, totalAmount - shippingCost - serviceFee)
          );

          if (isExpired && row.id) {
            void syncExpiredOrder(String(row.id), orderCode);
          }

          return {
            id: String(row.id),
            orderCode,
            dateLabel: createdMs
              ? new Date(createdMs).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "-",
            timeLabel: createdMs
              ? `${new Date(createdMs).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })} WIB`
              : "-",
            customerName: row.customer_name || "Pelanggan Levana",
            city: row.city || "-",
            address: row.address || row.shipping_address || row.city || "-",
            customerPhone: row.customer_phone || "-",
            itemTitle: row.item_title || "Produk Levana Studio",
            itemMeta: row.item_meta || "-",
            itemImage: row.item_image || row.image_url || null,
            courierName: row.courier_name || row.courier || "JNE REG",
            trackingCode: row.tracking_number || row.tracking_code || "",
            shippingCost,
            serviceFee,
            subtotalAmount,
            totalAmount,
            paymentMethod: row.payment_method || "QRIS / Transfer Bank",
            paymentStatus: isExpired
              ? "Gagal / Expired"
              : rawPayStatus.toLowerCase() === "paid" ||
                rawPayStatus.toLowerCase().includes("lunas")
              ? `Lunas (${row.payment_method || "QRIS / Transfer Bank"})`
              : rawPayStatus,
            status: isExpired ? "Dibatalkan" : rawStatus,
            statusSubtext: isExpired
              ? "Pembayaran tidak diselesaikan dalam 24 jam"
              : row.status_subtext || "",
            rawTimestamp: createdMs,
          };
        });

        setOrders(mapped);
      } else {
        setOrders([]);
      }
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [syncExpiredOrder]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    if (nowTick === 0) return;
    orders.forEach((order) => {
      const tab = classifyOrderTab(order);
      if (
        tab === "Menunggu Bayar" &&
        order.rawTimestamp > 0 &&
        nowTick - order.rawTimestamp >= EXPIRE_AFTER_MS
      ) {
        void syncExpiredOrder(order.id, order.orderCode);
      }
    });
  }, [nowTick, orders, syncExpiredOrder]);

  const evaluatedOrders: OrderRow[] = orders.map((order) => {
    const tab = classifyOrderTab(order);
    if (
      nowTick > 0 &&
      tab === "Menunggu Bayar" &&
      order.rawTimestamp > 0 &&
      nowTick - order.rawTimestamp >= EXPIRE_AFTER_MS
    ) {
      return {
        ...order,
        status: "Dibatalkan",
        paymentStatus: "Gagal / Expired",
        statusSubtext: "Pembayaran tidak diselesaikan dalam 24 jam",
      };
    }
    return order;
  });

  const waitingCount = evaluatedOrders.filter(
    (o) => classifyOrderTab(o) === "Menunggu Bayar"
  ).length;
  const toProcessCount = evaluatedOrders.filter(
    (o) => classifyOrderTab(o) === "Perlu Diproses"
  ).length;
  const shippedCount = evaluatedOrders.filter(
    (o) => classifyOrderTab(o) === "Dikirim"
  ).length;
  const completedCount = evaluatedOrders.filter(
    (o) => classifyOrderTab(o) === "Selesai"
  ).length;
  const cancelledCount = evaluatedOrders.filter(
    (o) => classifyOrderTab(o) === "Dibatalkan"
  ).length;

  const filteredOrders = evaluatedOrders.filter((order) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      order.orderCode.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.trackingCode.toLowerCase().includes(q) ||
      order.itemTitle.toLowerCase().includes(q);

    const matchesTab =
      activeTab === "Semua" || classifyOrderTab(order) === activeTab;

    const dayMs = 24 * 60 * 60 * 1000;
    const referenceNow = nowTick > 0 ? nowTick : order.rawTimestamp;
    const elapsed =
      order.rawTimestamp > 0
        ? Math.max(0, referenceNow - order.rawTimestamp)
        : 0;
    const matchesDate =
      dateRangeFilter === "Semua" ||
      order.rawTimestamp === 0 ||
      (dateRangeFilter === "7d" && elapsed <= 7 * dayMs) ||
      (dateRangeFilter === "1m" && elapsed <= 30 * dayMs) ||
      (dateRangeFilter === "2m" && elapsed <= 60 * dayMs) ||
      (dateRangeFilter === "3m" && elapsed <= 90 * dayMs) ||
      (dateRangeFilter === "6m" && elapsed <= 180 * dayMs) ||
      (dateRangeFilter === "1y" && elapsed <= 365 * dayMs);

    return matchesSearch && matchesTab && matchesDate;
  });

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleOrders = filteredOrders.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Resi selalu diisi admin dari kurir — tidak ada nomor resi buatan sistem.
  const [resiHint, setResiHint] = useState<string>("");

  const applyResi = async (order: OrderRow, resi: string) => {
    const nowIso = new Date().toISOString();
    const subtext = "Paket sedang dalam pengiriman kurir";
    const { error } = await supabase
      .from("orders")
      .update({ status: "shipped", tracking_number: resi, tracking_code: resi, status_subtext: subtext })
      .eq("id", order.id);
    if (error) return error;
    // simpan juga di tabel pengiriman (dibaca halaman pesanan customer)
    await supabase
      .from("shippings")
      .update({ tracking_number: resi, shipping_status: "Dikirim", shipped_date: nowIso, updated_at: nowIso })
      .eq("order_id", order.id);
    const patch = { status: "shipped", trackingCode: resi, statusSubtext: subtext };
    setOrders((prev) => prev.map((item) => (item.id === order.id ? { ...item, ...patch } : item)));
    setSelectedOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...patch } : prev));
    return null;
  };

  const handleShipOrder = async (order: OrderRow) => {
    const resi = (order.trackingCode || "").trim();
    if (!resi) {
      // belum ada resi → buka detail & minta admin mengisi resi dari kurir
      openDetailModal(order);
      setResiHint("Isi nomor resi dari kurir dulu, lalu klik “Simpan & kirim”. Status berubah jadi Dikirim setelah resi tersimpan.");
      setTimeout(() => document.getElementById("resi-kurir-input")?.focus(), 150);
      return;
    }
    setProcessingId(order.id);
    await applyResi(order, resi);
    setProcessingId(null);
  };

  const handleSaveResi = async (order: OrderRow) => {
    const cleanResi = resiInput.trim();
    if (!cleanResi) {
      setResiHint("Nomor resi belum diisi.");
      return;
    }
    setSavingResi(true);
    const error = await applyResi(order, cleanResi);
    setResiHint(error ? `Gagal menyimpan resi: ${error.message}` : `Resi ${cleanResi} tersimpan — status pesanan sekarang Dikirim.`);
    setSavingResi(false);
  };

  const tabs: {
    key: OrderTabKey;
    label: string;
    count?: number;
    showDot?: boolean;
  }[] = [
    { key: "Semua", label: `Semua Pesanan (${evaluatedOrders.length})` },
    { key: "Menunggu Bayar", label: "Menunggu Bayar", count: waitingCount },
    {
      key: "Perlu Diproses",
      label: "Perlu Diproses",
      count: toProcessCount,
      showDot: true,
    },
    { key: "Dikirim", label: `Dikirim (${shippedCount})` },
    { key: "Selesai", label: `Selesai (${completedCount})` },
    { key: "Dibatalkan", label: `Dibatalkan (${cancelledCount})` },
  ];

  return (
    <AdminLayout>
      <div className="space-y-5">
        {/* 4 Kartu Ringkasan */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-start justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase leading-snug">
                TOTAL SELURUH
                <br />
                PESANAN
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <ShoppingBag className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {evaluatedOrders.length} Pesanan
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                MENUNGGU
                <br />
                PEMBAYARAN
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {waitingCount} Pesanan
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                PERLU DIPROSES
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {toProcessCount} Pesanan
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                DALAM PENGIRIMAN
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <Truck className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {shippedCount} Pesanan
            </p>
          </div>
        </div>

        {/* Filter & Tab Status */}
        <section className="rounded-xl border border-line bg-surface p-4 space-y-3.5">
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nomor pesanan, resi, atau nama customer..."
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3.5 pl-10 text-ink"
              />
            </div>

            <div className="relative md:w-52">
              <Calendar className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
              <select
                value={dateRangeFilter}
                onChange={(e) => {
                  setDateRangeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-7 pl-9 font-medium text-ink"
              >
                <option value="Semua">Semua Tanggal</option>
                <option value="7d">7 Hari Terakhir</option>
                <option value="1m">1 Bulan Terakhir</option>
                <option value="2m">2 Bulan Terakhir</option>
                <option value="3m">3 Bulan Terakhir</option>
                <option value="6m">6 Bulan Terakhir</option>
                <option value="1y">1 Tahun Terakhir</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.key);
                    setPage(1);
                  }}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-brand font-semibold text-white"
                      : "bg-subtle text-ink-2 hover:bg-subtle"
                  }`}
                >
                  {tab.showDot && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-surface" : "bg-info"
                      }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span
                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-2xs font-semibold ${
                        isSelected
                          ? "bg-surface/20 text-white"
                          : tab.key === "Menunggu Bayar"
                          ? "bg-warning-soft text-warning"
                          : "bg-info-soft text-info"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Tabel Daftar Pesanan */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <th className="px-4 py-3.5">ID PESANAN</th>
                  <th className="px-4 py-3.5">TANGGAL &amp; WAKTU</th>
                  <th className="px-4 py-3.5">NAMA CUSTOMER</th>
                  <th className="px-4 py-3.5">ITEM PRODUK</th>
                  <th className="px-4 py-3.5">PENGIRIMAN &amp; RESI</th>
                  <th className="px-4 py-3.5">TOTAL PEMBAYARAN</th>
                  <th className="px-4 py-3.5">STATUS PESANAN</th>
                  <th className="px-4 py-3.5 text-right">AKSI</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Memuat daftar pesanan dari Supabase...
                    </td>
                  </tr>
                ) : visibleOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Tidak ada pesanan yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((order) => {
                    const tabCategory = classifyOrderTab(order);
                    const isBusy = processingId === order.id;

                    const badgeStyle =
                      tabCategory === "Dibatalkan"
                        ? "border-danger/25 bg-danger-soft text-danger"
                        : tabCategory === "Selesai"
                        ? "border-success/25 bg-success-soft text-success"
                        : tabCategory === "Dikirim"
                        ? "border-info/25 bg-info-soft text-info"
                        : tabCategory === "Menunggu Bayar"
                        ? "border-warning/25 bg-warning-soft text-warning"
                        : "border-info/25 bg-info-soft text-info";

                    const dotStyle =
                      tabCategory === "Dibatalkan"
                        ? "bg-danger"
                        : tabCategory === "Selesai"
                        ? "bg-success"
                        : tabCategory === "Dikirim"
                        ? "bg-info"
                        : tabCategory === "Menunggu Bayar"
                        ? "bg-warning"
                        : "bg-info";

                    return (
                      <tr
                        key={order.id}
                        className="border-b border-line last:border-0 bg-surface hover:bg-surface"
                      >
                        <td className="px-4 py-4 align-top num font-semibold text-brand whitespace-nowrap">
                          {order.orderCode}
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <p className="font-semibold text-ink">
                            {order.dateLabel}
                          </p>
                          <p className="text-xs text-ink-3">
                            {order.timeLabel}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <p className="font-semibold text-ink">
                            {order.customerName}
                          </p>
                          <p className="text-xs text-ink-2">
                            {order.city}
                          </p>
                          <p className="text-xs text-ink-3">
                            {order.customerPhone}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top max-w-[230px]">
                          <p className="font-semibold text-ink">
                            {order.itemTitle}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-2">
                            {order.itemMeta}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <p className="font-semibold text-ink">
                            {order.courierName}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-3">
                            {order.trackingCode || "Resi otomatis saat kirim"}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <p className="font-semibold text-ink">
                            {formatRupiah(order.totalAmount)}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-2">
                            {order.paymentMethod}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${badgeStyle}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${dotStyle}`}
                            />
                            <span>
                              {tabCategory === "Dibatalkan"
                                ? "Dibatalkan"
                                : statusLabel(order.status)}
                            </span>
                          </span>
                          {order.statusSubtext && (
                            <p className="mt-1 max-w-[190px] text-xs text-ink-2">
                              {order.statusSubtext}
                            </p>
                          )}
                        </td>

                        {/* Tombol Atas-Bawah: Kirim & Detail */}
                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-stretch gap-1.5">
                            {tabCategory === "Perlu Diproses" ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleShipOrder(order)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                              >
                                <Send className="h-3 w-3" />
                                <span>
                                  {isBusy ? "Memproses..." : "Kirim"}
                                </span>
                              </button>
                            ) : tabCategory === "Dibatalkan" ? (
                              <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-danger/25 bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">
                                <XCircle className="h-3 w-3" />
                                <span>Gagal / Batal</span>
                              </span>
                            ) : tabCategory === "Selesai" ? (
                              <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-success/25 bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Tuntas</span>
                              </span>
                            ) : (
                              <span className="inline-block rounded-lg border border-line bg-surface px-2.5 py-1 text-center text-xs font-medium text-ink-3">
                                {tabCategory}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => openDetailModal(order)}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                            >
                              <Eye className="h-3 w-3 text-ink-2" />
                              <span>Detail</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination + Pilihan 10 / 25 / 50 / 100 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-ink-2">
                Menampilkan{" "}
                <strong className="font-semibold text-ink">
                  {filteredOrders.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                </strong>{" "}
                –{" "}
                <strong className="font-semibold text-ink">
                  {Math.min(currentPage * pageSize, filteredOrders.length)}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-ink">
                  {filteredOrders.length}
                </strong>{" "}
                pesanan
              </p>

              <label className="inline-flex items-center gap-1.5 text-ink-2">
                <span>Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-2.5 font-semibold text-ink"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .slice(0, 5)
                .map((pNum) => (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setPage(pNum)}
                    className={`h-7 min-w-[28px] rounded-lg px-2 text-xs ${
                      currentPage === pNum
                        ? "bg-brand font-semibold text-white"
                        : "border border-line bg-surface font-medium text-ink hover:bg-subtle"
                    }`}
                  >
                    {pNum}
                  </button>
                ))}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Modal Detail Pesanan (Desain sesuai referensi) */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
            {/* Header Krem */}
            <div className="border-b border-line bg-subtle px-6 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                      RINCIAN TRANSAKSI
                    </span>
                    <span className="rounded bg-brand-soft px-2 py-0.5 num text-2xs font-semibold text-brand">
                      #{selectedOrder.orderCode.replace(/^#/, "")}
                    </span>
                  </div>
                  <h2 className="mt-1 font-serif text-2xl text-ink font-medium">
                    Detail Pesanan
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="rounded-lg p-1.5 text-ink-2 hover:bg-subtle"
                  aria-label="Tutup detail pesanan"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Isi Scrollable */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
              {/* Status Pesanan & Pembayaran */}
              <div className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-surface p-4">
                <div>
                  <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                    STATUS PESANAN
                  </span>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-info/25 bg-info-soft px-2.5 py-1 text-xs font-semibold text-info">
                      <span className="h-1.5 w-1.5 rounded-full bg-info" />
                      <span>
                        {classifyOrderTab(selectedOrder) === "Dibatalkan"
                          ? "Dibatalkan"
                          : statusLabel(selectedOrder.status)}
                      </span>
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                    STATUS PEMBAYARAN
                  </span>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      <span>{selectedOrder.paymentStatus}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Informasi Pembeli & Pengiriman */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <User className="h-3.5 w-3.5 text-brand" />
                  <span>INFORMASI PEMBELI &amp; PENGIRIMAN</span>
                </div>
                <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
                  <p className="text-sm font-semibold text-ink">
                    {selectedOrder.customerName}
                  </p>
                  <p className="flex items-center gap-2 text-xs text-ink-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                    <span>{selectedOrder.customerPhone}</span>
                  </p>
                  <p className="flex items-start gap-2 text-xs text-ink-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-3" />
                    <span>
                      {selectedOrder.address}
                      {selectedOrder.city && selectedOrder.city !== "-"
                        ? `, ${selectedOrder.city}`
                        : ""}
                    </span>
                  </p>
                </div>
              </div>

              {/* Kurir & Ekspedisi */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <Truck className="h-3.5 w-3.5 text-brand" />
                  <span>KURIR &amp; EKSPEDISI</span>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-2xs font-semibold text-ink">
                        {selectedOrder.courierName.split(" ")[0] || "JNE"}
                      </div>
                      <div>
                        <p className="font-semibold text-ink">
                          {selectedOrder.courierName}
                        </p>
                        <p className="text-xs text-ink-3">
                          Estimasi 1–2 hari kerja
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-ink-2">
                      Ongkir: {formatRupiah(selectedOrder.shippingCost)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor="resi-kurir-input"
                      className="block text-xs font-semibold text-ink-2"
                    >
                      Input / Perbarui Nomor Resi Kurir
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        id="resi-kurir-input"
                        type="text"
                        value={resiInput}
                        onChange={(e) => setResiInput(e.target.value)}
                        placeholder="Nomor resi dari kurir"
                        className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 flex-1 px-3 num text-ink"
                      />
                      <button
                        type="button"
                        disabled={savingResi}
                        onClick={() => void handleSaveResi(selectedOrder)}
                        className="shrink-0 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                      >
                        {savingResi ? "Menyimpan..." : "Simpan & kirim"}
                      </button>
                    </div>
                    {resiHint && <p className="mt-1.5 text-xs text-brand" role="status">{resiHint}</p>}
                  </div>
                </div>
              </div>

              {/* Rincian Produk & Pembayaran */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <FileText className="h-3.5 w-3.5 text-brand" />
                  <span>RINCIAN PRODUK &amp; PEMBAYARAN</span>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
                    <div className="flex items-start gap-3">
                      {selectedOrder.itemImage ? (
                        <img
                          src={selectedOrder.itemImage}
                          alt={selectedOrder.itemTitle}
                          className="h-11 w-11 shrink-0 rounded-lg border border-line object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-brand">
                          <Package className="h-4 w-4" />
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-ink">
                          {selectedOrder.itemTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-2">
                          {selectedOrder.itemMeta}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-ink whitespace-nowrap">
                      {formatRupiah(selectedOrder.subtotalAmount)}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-ink-2">
                      <span>Subtotal Produk</span>
                      <span>{formatRupiah(selectedOrder.subtotalAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between text-ink-2">
                      <span>Biaya Pengiriman ({selectedOrder.courierName})</span>
                      <span>{formatRupiah(selectedOrder.shippingCost)}</span>
                    </div>
                    <div className="flex items-center justify-between text-ink-2">
                      <span>Biaya Layanan Payment Gateway</span>
                      <span>
                        {selectedOrder.serviceFee === 0
                          ? "Rp 0 (Gratis)"
                          : formatRupiah(selectedOrder.serviceFee)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-xs font-semibold text-ink">
                      Total Pesanan
                    </span>
                    <span className="text-lg font-medium text-brand">
                      {formatRupiah(selectedOrder.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Log Aktivitas Pemesanan */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <History className="h-3.5 w-3.5 text-brand" />
                  <span>LOG AKTIVITAS PEMESANAN</span>
                </div>
                <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-success" />
                    <div>
                      <p className="font-semibold text-ink">
                        Status Pembayaran: {selectedOrder.paymentStatus}
                      </p>
                      <p className="text-xs text-ink-2">
                        {selectedOrder.dateLabel}, {selectedOrder.timeLabel} •{" "}
                        {selectedOrder.paymentMethod}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-info" />
                    <div>
                      <p className="font-semibold text-ink">
                        Status Pesanan: {statusLabel(selectedOrder.status)}
                      </p>
                      <p className="text-xs text-ink-2">
                        {selectedOrder.dateLabel}, {selectedOrder.timeLabel} •
                        Sistem Levana Studio
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-ink-2" />
                    <div>
                      <p className="font-semibold text-ink">
                        Pesanan Dibuat oleh Pembeli
                      </p>
                      <p className="text-xs text-ink-2">
                        {selectedOrder.dateLabel}, {selectedOrder.timeLabel} •
                        Web Checkout Store
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Modal: Cetak Invoice PDF & Tutup */}
            <div className="flex items-center justify-between gap-2.5 border-t border-line bg-surface px-6 py-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                <Printer className="h-3.5 w-3.5 text-ink-2" />
                <span>Cetak Invoice PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}