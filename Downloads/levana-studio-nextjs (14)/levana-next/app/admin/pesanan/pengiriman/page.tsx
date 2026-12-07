"use client";
import { statusLabel } from "@/lib/ui/status";

import React, { useState, useEffect, useCallback } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/lib/supabase";
import {
  Truck,
  PackageCheck,
  Navigation,
  CheckCircle2,
  Search,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Save,
  MapPin,
} from "lucide-react";

type ShippingStatusKey =
  | "Perlu Resi"
  | "Dalam Perjalanan"
  | "Terkirim"
  | "Bermasalah";

type ShipmentRow = {
  id: string;
  rowNo: string;
  orderCode: string;
  serviceBadge: "Regular" | "Express";
  dateLabel: string;
  timeLabel: string;
  customerName: string;
  customerCampus: string;
  destinationCity: string;
  destinationAddress: string;
  courierName: string;
  courierCode: string;
  courierEta: string;
  shippingCost: number;
  trackingNumber: string;
  status: ShippingStatusKey;
  lastUpdateText: string;
  rawTimestamp: number;
};

const SHIPPING_STATUS_STYLE: Record<
  ShippingStatusKey,
  { pill: string; dot: string; textColor: string }
> = {
  "Perlu Resi": {
    pill: "bg-warning-soft text-warning border border-warning/25",
    dot: "bg-warning",
    textColor: "text-warning",
  },
  "Dalam Perjalanan": {
    pill: "bg-info-soft text-info border border-info/25",
    dot: "bg-info",
    textColor: "text-info",
  },
  Terkirim: {
    pill: "bg-success-soft text-success border border-success/25",
    dot: "bg-success",
    textColor: "text-success",
  },
  Bermasalah: {
    pill: "bg-danger-soft text-danger border border-danger/25",
    dot: "bg-danger",
    textColor: "text-danger",
  },
};

function isEligibleForShipping(row: {
  status?: string | null;
  payment_status?: string | null;
}): boolean {
  const st = String(row.status || "").toLowerCase();
  const pay = String(row.payment_status || "").toLowerCase();

  const isInvalidOrUnpaid =
    st.includes("batal") ||
    st.includes("cancel") ||
    st.includes("gagal") ||
    st.includes("expired") ||
    st.includes("menunggu") ||
    st.includes("belum bayar") ||
    pay.includes("gagal") ||
    pay.includes("expired") ||
    pay.includes("batal") ||
    pay === "failed" ||
    pay === "pending" ||
    pay.includes("menunggu");

  return !isInvalidOrUnpaid;
}

function normalizeShippingStatus(
  raw?: string,
  hasResi?: boolean
): ShippingStatusKey {
  if (!raw) return hasResi ? "Dalam Perjalanan" : "Perlu Resi";
  const lower = raw.toLowerCase();
  if (
    lower.includes("terkirim") ||
    lower.includes("selesai") ||
    lower.includes("delivered")
  ) {
    return "Terkirim";
  }
  if (
    lower.includes("masalah") ||
    lower.includes("retur") ||
    lower.includes("gagal") ||
    lower.includes("kendala")
  ) {
    return "Bermasalah";
  }
  if (
    lower.includes("kirim") ||
    lower.includes("jalan") ||
    lower.includes("transit")
  ) {
    return "Dalam Perjalanan";
  }
  return "Perlu Resi";
}

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export default function PengirimanLogistikPage(): React.JSX.Element {
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [resiDrafts, setResiDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [courierFilter, setCourierFilter] = useState<string>("Semua");
  const [activeTab, setActiveTab] = useState<string>("Semua");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("Semua");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setNowTick(Date.now());
  }, []);

  const syncDrafts = (rows: ShipmentRow[]) => {
    const nextDrafts: Record<string, string> = {};
    rows.forEach((r) => {
      nextDrafts[r.id] = r.trackingNumber;
    });
    setResiDrafts(nextDrafts);
  };

  const fetchShipments = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        const eligibleRows = data.filter((row) => isEligibleForShipping(row));

        const mapped: ShipmentRow[] = eligibleRows.map((row, idx) => {
          const created = row.created_at ? new Date(row.created_at) : null;
          const createdMs =
            created && !Number.isNaN(created.getTime()) ? created.getTime() : 0;
          const tracking = row.tracking_code || row.resi || "";
          const courierName =
            row.courier_name || row.shipping_courier || "JNE Reguler";
          const courierCode = courierName.toLowerCase().includes("sicepat")
            ? "SCP"
            : courierName.toLowerCase().includes("j&t") ||
              courierName.toLowerCase().includes("jnt")
            ? "JNT"
            : "JNE";
          const status = normalizeShippingStatus(
            row.shipping_status || row.status,
            Boolean(tracking)
          );

          return {
            id: String(row.id),
            rowNo: String(idx + 1).padStart(2, "0"),
            orderCode: row.order_code || `#LVN-${idx + 1}`,
            serviceBadge: row.service_type === "Express" ? "Express" : "Regular",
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
            customerCampus: row.customer_note || "",
            destinationCity: row.city || "-",
            destinationAddress: row.shipping_address || "-",
            courierName,
            courierCode,
            courierEta: row.courier_eta || "Estimasi 1–2 hari kerja",
            shippingCost: Number(row.shipping_cost ?? 0),
            trackingNumber: tracking,
            status,
            lastUpdateText:
              row.status_subtext ||
              (tracking
                ? `Resi aktif: ${tracking}`
                : "Menunggu input nomor resi"),
            rawTimestamp: createdMs,
          };
        });

        setShipments(mapped);
        syncDrafts(mapped);
      } else {
        setShipments([]);
      }
    } catch {
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  // Hanya pengiriman aktif: Perlu Resi, Dalam Perjalanan, Terkirim
  const activeShipments = shipments.filter((s) =>
    ["Perlu Resi", "Dalam Perjalanan", "Terkirim"].includes(s.status)
  );

  const totalShipments = activeShipments.length;
  const needResiCount = activeShipments.filter(
    (s) => s.status === "Perlu Resi"
  ).length;
  const inTransitCount = activeShipments.filter(
    (s) => s.status === "Dalam Perjalanan"
  ).length;
  const deliveredCount = activeShipments.filter(
    (s) => s.status === "Terkirim"
  ).length;

  const filteredShipments = activeShipments.filter((row) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      row.orderCode.toLowerCase().includes(q) ||
      row.trackingNumber.toLowerCase().includes(q) ||
      row.customerName.toLowerCase().includes(q) ||
      row.destinationCity.toLowerCase().includes(q);

    const matchesCourier =
      courierFilter === "Semua" || row.courierName === courierFilter;

    const matchesTab = activeTab === "Semua" || row.status === activeTab;

    const dayMs = 24 * 60 * 60 * 1000;
    const referenceNow = nowTick > 0 ? nowTick : row.rawTimestamp;
    const elapsed =
      row.rawTimestamp > 0 ? Math.max(0, referenceNow - row.rawTimestamp) : 0;
    const matchesDate =
      dateRangeFilter === "Semua" ||
      row.rawTimestamp === 0 ||
      (dateRangeFilter === "7d" && elapsed <= 7 * dayMs) ||
      (dateRangeFilter === "1m" && elapsed <= 30 * dayMs) ||
      (dateRangeFilter === "2m" && elapsed <= 60 * dayMs) ||
      (dateRangeFilter === "3m" && elapsed <= 90 * dayMs) ||
      (dateRangeFilter === "6m" && elapsed <= 180 * dayMs) ||
      (dateRangeFilter === "1y" && elapsed <= 365 * dayMs);

    return matchesSearch && matchesCourier && matchesTab && matchesDate;
  });

  const totalPages = Math.max(1, Math.ceil(filteredShipments.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleShipments = filteredShipments.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleSaveResi = async (rowId: string) => {
    const nextResi = (resiDrafts[rowId] ?? "").trim();
    setSavingId(rowId);
    setSavedId(null);

    const { error } = await supabase
      .from("orders")
      .update({
        tracking_code: nextResi,
        tracking_number: nextResi,
        status: nextResi ? "Dikirim" : "Sedang dikemas",
      })
      .eq("id", rowId);

    if (!error) {
      setShipments((prev) =>
        prev.map((item) =>
          item.id === rowId
            ? {
                ...item,
                trackingNumber: nextResi,
                status: nextResi ? "Dalam Perjalanan" : "Perlu Resi",
                lastUpdateText: nextResi
                  ? `Resi diperbarui: ${nextResi}`
                  : "Menunggu input nomor resi",
              }
            : item
        )
      );
      setSavedId(rowId);
      setTimeout(() => {
        setSavedId((curr) => (curr === rowId ? null : curr));
      }, 2000);
    }

    setSavingId(null);
  };

  const handleCopyResi = (id: string, resi: string) => {
    if (!resi) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(resi).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  const statusTabs: {
    key: string;
    label: string;
    count: number;
    pillClass: string;
  }[] = [
    {
      key: "Semua",
      label: `Semua Pengiriman (${totalShipments})`,
      count: totalShipments,
      pillClass: "bg-surface/20 text-white",
    },
    {
      key: "Perlu Resi",
      label: "Perlu Resi",
      count: needResiCount,
      pillClass: "bg-warning-soft text-warning",
    },
    {
      key: "Dalam Perjalanan",
      label: "Dalam Perjalanan",
      count: inTransitCount,
      pillClass: "bg-info-soft text-info",
    },
    {
      key: "Terkirim",
      label: "Terkirim",
      count: deliveredCount,
      pillClass: "bg-success-soft text-success",
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div>
          <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
            PESANAN /{" "}
            <span className="text-brand">PENGIRIMAN (LOGISTIK)</span>
          </p>
          <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
            Pengiriman (Logistik)
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Kelola penugasan kurir, input nomor resi, dan pantau status
            pengiriman pesanan.
          </p>
        </div>

        {/* 4 Kartu Ringkasan Logistik */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-start justify-between">
              <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase leading-snug">
                TOTAL PAKET
                <br />
                LOGISTIK
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-brand">
                <Truck className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-xl font-medium text-ink">
              {totalShipments} Paket
            </p>
            <p className="mt-1.5 text-xs text-ink-2">
              - Terhubung ke tabel orders
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                PERLU INPUT
                <br />
                NOMOR RESI
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <PackageCheck className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-xl font-medium text-ink">
              {needResiCount} Paket
            </p>
            <p className="mt-1.5 text-xs text-warning">
              - Siap di-input resi kurir
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                DALAM
                <br />
                PERJALANAN
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <Navigation className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-xl font-medium text-ink">
              {inTransitCount} Paket
            </p>
            <p className="mt-1.5 text-xs text-info">
              - Sedang dalam rute ekspedisi
            </p>
          </div>

          <div className="rounded-xl border border-success/80 bg-success-soft p-4">
            <div className="flex items-start justify-between">
              <span className="label-caps leading-snug">
                TERKIRIM KE
                <br />
                CUSTOMER
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink-2">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-xl font-medium text-ink">
              {deliveredCount} Paket
            </p>
            <p className="mt-1.5 text-xs text-success">
              - Diterima dengan baik
            </p>
          </div>
        </div>

        {/* Filter Bar + Tab Status */}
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
                placeholder="Cari no. resi, kode pesanan (#LVN-...), nama customer, atau kota tujuan..."
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3.5 pl-10 text-ink"
              />
            </div>

            <div className="relative md:w-48">
              <select
                value={courierFilter}
                onChange={(e) => {
                  setCourierFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-8 pl-3.5 font-medium text-ink"
              >
                <option value="Semua">Kurir: Semua</option>
                <option value="JNE Reguler">JNE Reguler</option>
                <option value="JNE Express">JNE Express</option>
                <option value="SiCepat Reguler">SiCepat Reguler</option>
                <option value="J&T Reguler">J&amp;T Reguler</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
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
            {statusTabs.map((tab) => {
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
                  <span>{tab.label}</span>
                  {tab.key !== "Semua" && (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-semibold ${
                        isSelected ? "bg-surface/20 text-white" : tab.pillClass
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

        {/* Tabel Pengiriman */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  <th className="px-4 py-3.5">NO. &amp; PESANAN</th>
                  <th className="px-4 py-3.5">PENERIMA &amp; TUJUAN</th>
                  <th className="px-4 py-3.5">KURIR &amp; ONGKIR</th>
                  <th className="px-4 py-3.5">NOMOR RESI</th>
                  <th className="px-4 py-3.5">STATUS PENGIRIMAN</th>
                  <th className="px-4 py-3.5 text-right">AKSI</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Memuat data pengiriman dari Supabase...
                    </td>
                  </tr>
                ) : visibleShipments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-12 text-center text-xs text-ink-3"
                    >
                      Belum ada paket pengiriman aktif. Pesanan yang sudah
                      terbayar akan tampil di sini.
                    </td>
                  </tr>
                ) : (
                  visibleShipments.map((row) => {
                    const style = SHIPPING_STATUS_STYLE[row.status];
                    const draftVal = resiDrafts[row.id] ?? row.trackingNumber;
                    const isSaving = savingId === row.id;
                    const isSaved = savedId === row.id;

                    return (
                      <tr
                        key={row.id}
                        className="border-b border-line last:border-0 bg-surface transition-colors hover:bg-surface"
                      >
                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <div className="flex items-start gap-2">
                            <span className="text-xs font-medium text-ink-3">
                              {row.rowNo}
                            </span>
                            <div>
                              <p className="font-semibold text-brand">
                                {row.orderCode}
                              </p>
                              <span className="mt-1 inline-block rounded border border-line bg-surface px-1.5 py-0.5 text-2xs text-ink-2">
                                {row.serviceBadge}
                              </span>
                              <p className="mt-1 text-xs text-ink-3">
                                {row.dateLabel} • {row.timeLabel}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <p className="font-semibold text-ink">
                            {row.customerName}
                          </p>
                          {row.customerCampus && (
                            <p className="text-xs text-ink-3">
                              {row.customerCampus}
                            </p>
                          )}
                          <div className="mt-1 flex items-start gap-1 text-xs text-ink-2">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-brand" />
                            <div>
                              <p className="font-medium text-ink">
                                {row.destinationCity}
                              </p>
                              <p className="text-ink-3 line-clamp-1">
                                {row.destinationAddress}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-9 items-center justify-center rounded border border-line bg-surface text-2xs font-semibold text-brand">
                              {row.courierCode}
                            </span>
                            <div>
                              <p className="font-semibold text-ink">
                                {row.courierName}
                              </p>
                              <p className="text-xs text-ink-3">
                                {row.courierEta}
                              </p>
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs font-semibold text-ink">
                            Ongkir: {formatRupiah(row.shippingCost)}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draftVal}
                              onChange={(e) =>
                                setResiDrafts((prev) => ({
                                  ...prev,
                                  [row.id]: e.target.value,
                                }))
                              }
                              placeholder="Input no. resi..."
                              className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-40 px-2.5 num text-ink"
                            />
                            {row.trackingNumber && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyResi(row.id, row.trackingNumber)
                                }
                                title="Salin nomor resi"
                                className="rounded-lg border border-line bg-surface p-1.5 text-ink-2 hover:bg-subtle"
                              >
                                {copiedId === row.id ? (
                                  <Check className="h-3.5 w-3.5 text-success" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                          {isSaved && (
                            <p className="mt-1 text-2xs font-semibold text-success">
                              Resi tersimpan
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${style.pill}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                            />
                            <span>{statusLabel(row.status)}</span>
                          </span>
                          <p
                            className={`mt-1.5 text-xs font-medium ${style.textColor}`}
                          >
                            {row.lastUpdateText}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleSaveResi(row.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                          >
                            <Save className="h-3 w-3" />
                            <span>
                              {isSaving ? "Menyimpan..." : "Simpan Resi"}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Pagination & Jumlah Pengiriman Aktif */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-ink-2">
              <p>
                Menampilkan{" "}
                <strong className="font-semibold text-ink">
                  {filteredShipments.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                </strong>{" "}
                –{" "}
                <strong className="font-semibold text-ink">
                  {Math.min(currentPage * pageSize, filteredShipments.length)}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-ink">
                  {filteredShipments.length}
                </strong>{" "}
                pengiriman aktif
              </p>

              <label className="inline-flex items-center gap-1.5">
                <span className="text-xs text-ink-2">Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  aria-label="Jumlah pengiriman aktif per halaman"
                  className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-2.5 font-semibold text-ink"
                >
                  <option value={10}>10 data</option>
                  <option value={50}>50 data</option>
                  <option value={100}>100 data</option>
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
    </AdminLayout>
  );
}