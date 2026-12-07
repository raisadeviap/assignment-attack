"use client";
import { orderStatus, TONE_BADGE, TONE_DOT } from "@/lib/ui/status";

import React, { useState, useEffect, useCallback } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/lib/supabase";
import {
  ShoppingBag,
  Banknote,
  Users,
  Package,
  AlertTriangle,
  TrendingUp,
  ListFilter,
  ChevronDown,
} from "lucide-react";

type OrderItemRow = {
  id: string;
  order_code: string;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_note?: string | null;
  item_title: string;
  total_amount: number;
  status: string;
  created_at?: string | null;
};

type DailyChartPoint = {
  label: string;
  value: number;
};

type VariantStat = {
  name: string;
  qty: number;
  percent: number;
  dotClass: string;
  barClass: string;
};

const VARIANT_PALETTE = [
  { dotClass: "bg-brand", barClass: "bg-brand" },
  { dotClass: "bg-[#3d231c]", barClass: "bg-[#3d231c]" },
  { dotClass: "bg-[#d4a59a]", barClass: "bg-[#d4a59a]" },
  { dotClass: "bg-[#7c9a82]", barClass: "bg-[#7c9a82]" },
  { dotClass: "bg-[#d6a85c]", barClass: "bg-[#d6a85c]" },
];

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function formatAxisCurrency(val: number) {
  if (val <= 0) return "0";
  if (val >= 1_000_000) {
    const jt = val / 1_000_000;
    return `${Number.isInteger(jt) ? jt : jt.toFixed(1)} jt`;
  }
  const rb = Math.round(val / 1_000);
  return `${rb} rb`;
}

function getStatusBadgeStyle(status: string) {
  const { label, tone } = orderStatus(status);
  return { pill: TONE_BADGE[tone], dot: TONE_DOT[tone], label };
}

function getCustomerUniqueKey(ord: {
  id?: string;
  customer_name?: string | null;
}): string {
  const name = (ord.customer_name || "").trim().toLowerCase();
  if (name) return `name:${name}`;
  return ord.id ? `order:${ord.id}` : "";
}

function getJakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getJakartaShortLabel(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  }).format(date);
}

export default function DashboardOverviewPage(): React.JSX.Element {
  const [periodFilter, setPeriodFilter] = useState<string>("7_hari");
  const [sortOrder, setSortOrder] = useState<string>("terbaru");
  const [loading, setLoading] = useState<boolean>(true);

  const [orders, setOrders] = useState<OrderItemRow[]>([]);
  const [customersTableCount, setCustomersTableCount] = useState<number>(0);
  const [activeProductsCount, setActiveProductsCount] = useState<number>(0);
  const [lowStockCount, setLowStockCount] = useState<number>(0);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, customersRes, productsRes] = await Promise.all([
        supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("customers").select("id", { count: "exact", head: true }),
        supabase.from("menus").select("*"),
      ]);

      if (!ordersRes.error && ordersRes.data) {
        const mappedOrders: OrderItemRow[] = ordersRes.data.map((row, idx) => ({
          id: String(row.id ?? idx + 1),
          order_code: row.order_code || `#LVN-${idx + 1}`,
          customer_name: row.customer_name || "Pelanggan Levana",
          customer_phone: row.customer_phone || row.phone || null,
          customer_email: row.customer_email || row.email || null,
          customer_note: row.customer_note || row.city || "",
          item_title: row.item_title || "-",
          total_amount: Number(row.total_amount ?? row.total_price ?? 0),
          status: row.status || "Menunggu Bayar",
          created_at: row.created_at || null,
        }));
        setOrders(mappedOrders);
      } else {
        setOrders([]);
      }

      if (!customersRes.error && typeof customersRes.count === "number") {
        setCustomersTableCount(customersRes.count);
      } else {
        setCustomersTableCount(0);
      }

      if (!productsRes.error && productsRes.data) {
        setActiveProductsCount(productsRes.data.length);
        const low = productsRes.data.filter(
          (p) => Number(p.stock ?? p.stok ?? 99) <= 5
        ).length;
        setLowStockCount(low);
      } else {
        setActiveProductsCount(0);
        setLowStockCount(0);
      }
    } catch {
      setOrders([]);
      setCustomersTableCount(0);
      setActiveProductsCount(0);
      setLowStockCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Filter pesanan berdasarkan rentang waktu
  const filteredOrders = orders.filter((ord) => {
    if (periodFilter === "semua" || !ord.created_at) return true;
    const createdTime = new Date(ord.created_at).getTime();
    if (Number.isNaN(createdTime)) return true;

    const days =
      periodFilter === "7_hari" ? 7 : periodFilter === "14_hari" ? 14 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return createdTime >= cutoff;
  });

  const validOrders = filteredOrders.filter(
    (o) => !(o.status || "").toLowerCase().includes("batal")
  );

  // Hitung customer unik dari pesanan (konsisten dengan Manajemen Customer)
  const uniqueOrderCustomers = new Set(
    orders.map((ord) => getCustomerUniqueKey(ord)).filter(Boolean)
  ).size;
  const totalCustomers = Math.max(uniqueOrderCustomers, customersTableCount);

  const totalOrdersCount = validOrders.length;
  const totalSalesAmount = validOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );

  // Susun data grafik harian dari transaksi real-time (WIB)
  const chartPoints: DailyChartPoint[] = (() => {
    const mapByDate = new Map<string, { label: string; value: number }>();

    [...validOrders]
      .sort((a, b) => {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return ta - tb;
      })
      .forEach((ord) => {
        const parsed = ord.created_at ? new Date(ord.created_at) : new Date();
        const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
        const key = getJakartaDateKey(safeDate);
        const label = getJakartaShortLabel(safeDate);
        const prev = mapByDate.get(key) || { label, value: 0 };
        prev.value += Number(ord.total_amount || 0);
        mapByDate.set(key, prev);
      });

    return Array.from(mapByDate.values());
  })();

  const highestPointValue = Math.max(0, ...chartPoints.map((p) => p.value));
  const maxChartVal =
    highestPointValue <= 0
      ? 100_000
      : highestPointValue <= 100_000
      ? 150_000
      : Math.ceil((highestPointValue * 1.25) / 50_000) * 50_000;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => maxChartVal * ratio);

  // Hitung distribusi varian terjual dari item_title pesanan
  const variantStats: VariantStat[] = (() => {
    const counts = new Map<string, number>();

    validOrders.forEach((ord) => {
      const title = (ord.item_title || "").trim();
      if (!title || title === "-") return;

      const qtyMatch = title.match(/\((\d+)\s*pcs\)/i);
      const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
      const cleanName = title.replace(/\s*\(\d+\s*pcs\)/i, "").trim();

      counts.set(cleanName, (counts.get(cleanName) || 0) + qty);
    });

    const entries = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const totalQty = entries.reduce((acc, [, q]) => acc + q, 0);

    return entries.map(([name, qty], idx) => {
      const palette = VARIANT_PALETTE[idx % VARIANT_PALETTE.length];
      const percent = totalQty > 0 ? Math.round((qty / totalQty) * 100) : 0;
      return {
        name,
        qty,
        percent,
        dotClass: palette.dotClass,
        barClass: palette.barClass,
      };
    });
  })();

  const totalSoldItems = variantStats.reduce((sum, v) => sum + v.qty, 0);

  // Urutkan transaksi terakhir
  const sortedRecentOrders = [...filteredOrders]
    .sort((a, b) => {
      if (sortOrder === "nominal_tertinggi") {
        return b.total_amount - a.total_amount;
      }
      if (sortOrder === "nominal_terendah") {
        return a.total_amount - b.total_amount;
      }
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    })
    .slice(0, 5);

  // Hitung koordinat SVG polyline & marker grafik
  const svgWidth = 720;
  const svgHeight = 200;
  const plotBottom = svgHeight - 20;
  const plotTop = 18;
  const plotHeight = plotBottom - plotTop;

  const coordinates = chartPoints.map((pt, i) => {
    const x =
      chartPoints.length === 1
        ? svgWidth / 2
        : (i / (chartPoints.length - 1)) * (svgWidth - 48) + 24;
    const ratio = Math.max(0, Math.min(1, pt.value / maxChartVal));
    const y = plotBottom - ratio * plotHeight;
    return { x, y, label: pt.label, value: pt.value };
  });

  const svgPoints = coordinates.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPoints =
    coordinates.length > 0
      ? `${coordinates[0].x},${plotBottom} ${svgPoints} ${
          coordinates[coordinates.length - 1].x
        },${plotBottom}`
      : "";

  return (
    <AdminLayout>
      <div className="space-y-5">
        {/* Header + Filter Periode */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-serif text-3xl text-ink font-medium">
              Dashboard Overview
            </h1>
            <p className="mt-1 text-xs text-ink-2">
              Selamat datang kembali di Levana Studio.
            </p>
          </div>

          <div className="relative self-start sm:self-auto">
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 appearance-none pr-8 pl-3.5 font-medium text-ink"
            >
              <option value="7_hari">7 Hari Terakhir</option>
              <option value="14_hari">14 Hari Terakhir</option>
              <option value="30_hari">30 Hari Terakhir</option>
              <option value="semua">Semua Waktu</option>
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
          </div>
        </div>

        {/* 4 Kartu Ringkasan KPI */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-2">
                Total Pesanan
              </span>
              <ShoppingBag className="h-4 w-4 text-brand" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {loading ? "..." : totalOrdersCount}
            </p>
            <p className="mt-1.5 text-xs font-medium text-success">
              Data real-time dari Supabase
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-2">
                Total Penjualan
              </span>
              <Banknote className="h-4 w-4 text-success" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {loading ? "..." : formatRupiah(totalSalesAmount)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-success">
              Akumulasi pesanan aktif
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-2">
                Total Customer
              </span>
              <Users className="h-4 w-4 text-brand" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {loading ? "..." : totalCustomers}
            </p>
            <p className="mt-1.5 text-xs font-medium text-success">
              Terdaftar di sistem penjualan
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-2">
                Produk Aktif
              </span>
              <Package className="h-4 w-4 text-ink-2" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-ink">
              {loading ? "..." : activeProductsCount}
            </p>
            <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-warning">
              <AlertTriangle className="h-3 w-3" />
              <span>{lowStockCount} produk stok hampir habis</span>
            </p>
          </div>
        </div>

        {/* Grafik Laporan Penjualan & Top Varian Terjual */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Laporan Penjualan */}
          <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-ink-2">
                  Laporan Penjualan Periode Terpilih
                </p>
                <p className="mt-1 text-2xl font-semibold text-ink">
                  {formatRupiah(totalSalesAmount)}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Live DB</span>
              </span>
            </div>

            {chartPoints.length === 0 ? (
              <div className="mt-6 flex h-52 items-center justify-center rounded-lg border border-dashed border-line bg-surface text-xs text-ink-3">
                Belum ada data transaksi penjualan pada periode ini.
              </div>
            ) : (
              <div className="mt-6">
                <div className="flex gap-3">
                  <div className="flex h-52 w-12 shrink-0 flex-col justify-between text-right text-2xs text-ink-3">
                    {[...yTicks].reverse().map((tick, idx) => (
                      <span key={idx}>{formatAxisCurrency(tick)}</span>
                    ))}
                  </div>

                  <div className="relative h-52 flex-1 rounded-tr-md border-b border-l border-line bg-surface">
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="h-full w-full overflow-visible"
                    >
                      {[0.25, 0.5, 0.75].map((ratio, idx) => {
                        const gridY = plotBottom - ratio * plotHeight;
                        return (
                          <line
                            key={idx}
                            x1="0"
                            y1={gridY}
                            x2={svgWidth}
                            y2={gridY}
                            stroke="var(--color-line)"
                            strokeDasharray="4 4"
                            strokeWidth="1"
                          />
                        );
                      })}

                      {areaPoints && (
                        <polygon
                          fill="var(--color-brand)"
                          fillOpacity="0.08"
                          points={areaPoints}
                        />
                      )}

                      <polyline
                        fill="none"
                        stroke="var(--color-brand)"
                        strokeWidth="2.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={svgPoints}
                      />

                      {coordinates.map((pt, i) => (
                        <g key={`${pt.label}-${i}`}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="5"
                            fill="var(--color-brand)"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          <text
                            x={pt.x}
                            y={Math.max(12, pt.y - 10)}
                            textAnchor="middle"
                            fill="var(--color-ink)"
                            fontSize="11"
                            fontWeight="600"
                          >
                            {formatAxisCurrency(pt.value)}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>

                <div className="mt-2 ml-15 flex items-center justify-between text-2xs font-medium text-ink-2">
                  {chartPoints.map((pt, idx) => (
                    <span key={idx}>{pt.label}</span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Top Varian Terjual */}
          <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-4">
            <h2 className="text-lg font-medium text-ink">
              Top Varian Terjual
            </h2>
            <p className="mt-0.5 text-xs text-ink-2">
              Ringkasan produk dari pesanan masuk
            </p>

            <div className="mt-5 flex items-center justify-between border-b border-line pb-2 text-xs">
              <span className="font-medium text-ink-2">Varian Produk</span>
              <span className="font-semibold text-ink">
                Total: {totalSoldItems} pcs
              </span>
            </div>

            {variantStats.length === 0 ? (
              <div className="mt-6 py-10 text-center text-xs text-ink-3">
                Belum ada penjualan varian produk.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {variantStats.map((v) => (
                  <div key={v.name}>
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${v.dotClass}`}
                        />
                        <span className="font-semibold text-ink">
                          {v.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-ink-2">
                          {v.qty} pcs
                        </span>
                        <span className="text-xs font-semibold text-ink">
                          {v.percent}%
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-full rounded-full ${v.barClass}`}
                        style={{ width: `${Math.min(100, v.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Transaksi Terakhir */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-medium text-ink">
                Transaksi Terakhir
              </h2>
              <span className="rounded-md bg-subtle px-2 py-0.5 text-xs font-medium text-ink-2">
                {sortedRecentOrders.length} Pesanan Terbaru
              </span>
            </div>

            <div className="relative">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 appearance-none pr-8 pl-3 font-medium text-ink"
              >
                <option value="terbaru">Urutkan</option>
                <option value="nominal_tertinggi">Nominal Tertinggi</option>
                <option value="nominal_terendah">Nominal Terendah</option>
              </select>
              <ListFilter className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-ink-3">
                  <th className="px-5 py-3">ID Pesanan</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3">Varian Produk</th>
                  <th className="px-5 py-3">Total Harga</th>
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-ink-3"
                    >
                      Memuat transaksi terbaru dari Supabase...
                    </td>
                  </tr>
                ) : sortedRecentOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-ink-3"
                    >
                      Belum ada transaksi masuk dari sistem penjualan.
                    </td>
                  </tr>
                ) : (
                  sortedRecentOrders.map((ord, idx) => {
                    const badge = getStatusBadgeStyle(ord.status);
                    const dotPalette =
                      VARIANT_PALETTE[idx % VARIANT_PALETTE.length].dotClass;
                    const dateText = ord.created_at
                      ? new Date(ord.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-";

                    return (
                      <tr
                        key={ord.id}
                        className="border-b border-line last:border-0 hover:bg-surface"
                      >
                        <td className="px-5 py-3.5 num text-xs font-semibold text-brand">
                          {ord.order_code}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-ink">
                            {ord.customer_name}
                          </p>
                          {ord.customer_note && (
                            <p className="text-xs text-ink-3">
                              {ord.customer_note}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${dotPalette}`}
                            />
                            <span className="font-medium text-ink">
                              {ord.item_title}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-ink">
                          {formatRupiah(ord.total_amount)}
                        </td>
                        <td className="px-5 py-3.5 text-ink-2">
                          {dateText}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.pill}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                            />
                            <span>{badge.label}</span>
                          </span>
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
    </AdminLayout>
  );
}