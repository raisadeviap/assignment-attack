"use client";
import { statusLabel } from "@/lib/ui/status";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import AdminLayout from "@/components/admin/AdminLayout";
import { useActiveAdmin, normalizeRoleValue } from "@/components/admin/Sidebar";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "@/lib/escapeLike";
import {
  Search,
  ChevronDown,
  RefreshCw,
  History,
  UserX,
  UserCheck,
  ShieldCheck,
  X,
} from "lucide-react";

type CustomerDbRecord = {
  id: string;
  customer_code?: string | null;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  address?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type OrderRecord = {
  id: string;
  order_code?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  city?: string | null;
  shipping_address?: string | null;
  item_title?: string | null;
  courier?: string | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  tracking_code?: string | null;
  total_amount?: number | null;
  payment_status?: string | null;
  status?: string | null;
  status_subtext?: string | null;
  created_at?: string | null;
};

type CustomerOrderHistoryItem = {
  id: string;
  orderCode: string;
  itemTitle: string;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  tracking: string;
  createdAt: string;
};

type CustomerSegment = "transaksi" | "registrasi";

type CustomerRow = {
  key: string;
  customerId: string | null;
  orderIds: string[];
  code: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  segment: CustomerSegment;
  segmentLabel: string;
  hasRefundOrCancel: boolean;
  totalOrders: number;
  totalSpent: number;
  lastOrderCode: string;
  lastCourier: string;
  lastTracking: string;
  lastStatus: string;
  lastSubtext: string;
  isActive: boolean;
  history: CustomerOrderHistoryItem[];
};

type TableSectionMode = "keduanya" | "transaksi" | "registrasi";


function formatRupiah(amount: number) {
  const safe = amount ? Number(amount) : 0;
  return "Rp " + safe.toLocaleString("id-ID");
}

function classifyOrder(ord: OrderRecord): {
  isTransactionOrCheckout: boolean;
  isRefundOrCancel: boolean;
} {
  const payStat = String(ord.payment_status || "").toLowerCase();
  const ordStat = String(ord.status || "").toLowerCase();

  const isRefundOrCancel =
    payStat.includes("refund") ||
    ordStat.includes("refund") ||
    ordStat.includes("cancel") ||
    ordStat.includes("batal");

  const isTransactionOrCheckout =
    isRefundOrCancel ||
    payStat === "paid" ||
    payStat === "pending" ||
    payStat === "unpaid" ||
    ordStat === "paid" ||
    ordStat === "checkout" ||
    ordStat === "pending" ||
    ordStat === "processing" ||
    ordStat === "shipped" ||
    ordStat === "delivered" ||
    ordStat === "completed" ||
    ordStat === "nonaktif" ||
    ordStat === "inactive" ||
    Boolean(ord.order_code && ord.order_code.trim()) ||
    Number(ord.total_amount || 0) > 0;

  return { isTransactionOrCheckout, isRefundOrCancel };
}

export default function ManajemenCustomerPage() {
  const router = useRouter();
  const activeAdmin = useActiveAdmin();
  const [storedRole, setStoredRole] = useState<"owner" | "staff" | null>(null);
  const [sessionVerified, setSessionVerified] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyAdminSession() {
      if (typeof window === "undefined") return;

      // Access itself is enforced by AdminRouteGuard (AdminLayout). Here we only read
      // the admin's role — by auth id first, then by email (same lookup as the guard).
      try {
        const { data: userData } = await supabase.auth.getUser();
        const authUser = userData?.user;
        let role: string | null = null;
        if (authUser) {
          const byId = await supabase.from("admins").select("role").eq("auth_user_id", authUser.id).maybeSingle();
          role = byId.data?.role ?? null;
          if (!role && authUser.email) {
            const byEmail = await supabase.from("admins").select("role").ilike("email", escapeLike(authUser.email)).maybeSingle();
            role = byEmail.data?.role ?? null;
          }
        }
        if (active) {
          setStoredRole(role ? normalizeRoleValue(role) : null);
          setSessionVerified(true);
        }
      } catch {
        if (active) {
          setStoredRole(null);
          setSessionVerified(true);
        }
      }
    }

    verifyAdminSession();
    return () => {
      active = false;
    };
  }, [router]);

  const effectiveRole: "owner" | "staff" =
    storedRole ?? activeAdmin.role ?? "staff";
  const isOwner = effectiveRole === "owner";

  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [tableDropdown, setTableDropdown] =
    useState<TableSectionMode>("keduanya");
  const [statusFilter, setStatusFilter] = useState<
    "semua" | "aktif" | "nonaktif"
  >("semua");
  const [sortBy, setSortBy] = useState("transaksi_terbanyak");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(
    null
  );
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  const loadCustomersData = useCallback(async () => {
    setLoading(true);
    try {
      const [customersRes, ordersRes] = await Promise.all([
        supabase
          .from("customers")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

      const dbCustomers = (customersRes.data || []) as CustomerDbRecord[];
      const orderRows = (ordersRes.data || []) as OrderRecord[];

      const map = new Map<string, CustomerRow>();
      const idToKey = new Map<string, string>();
      const phoneToKey = new Map<string, string>();
      const nameToKey = new Map<string, string>();

      dbCustomers.forEach((cust, idx) => {
        const name =
          cust.full_name && cust.full_name.trim()
            ? cust.full_name.trim()
            : cust.email || "Customer Levana";
        const email =
          cust.email && cust.email.trim() ? cust.email.trim() : "-";
        const phone =
          cust.phone && cust.phone.trim() ? cust.phone.trim() : "-";
        const city =
          cust.city && cust.city.trim() ? cust.city.trim() : "-";
        const address =
          cust.address && cust.address.trim() ? cust.address.trim() : "-";
        const code =
          cust.customer_code && cust.customer_code.trim()
            ? cust.customer_code.trim()
            : `CUST-${String(idx + 1).padStart(3, "0")}`;

        const rowKey = cust.id ? `id:${cust.id}` : `cust:${idx}`;
        const statusLower = String(cust.status || "active").toLowerCase();
        const isActive =
          statusLower !== "nonaktif" && statusLower !== "inactive";

        const row: CustomerRow = {
          key: rowKey,
          customerId: cust.id || null,
          orderIds: [],
          code,
          name,
          email,
          phone,
          city,
          address,
          segment: "registrasi",
          segmentLabel: "Hanya Registrasi",
          hasRefundOrCancel: false,
          totalOrders: 0,
          totalSpent: 0,
          lastOrderCode: "-",
          lastCourier: "JNE REG",
          lastTracking: "",
          lastStatus: isActive ? "Terdaftar (Belum Belanja)" : "Nonaktif",
          lastSubtext: email !== "-" ? email : "",
          isActive,
          history: [],
        };

        map.set(rowKey, row);
        if (cust.id) idToKey.set(String(cust.id), rowKey);
        if (phone && phone !== "-") phoneToKey.set(phone.toLowerCase(), rowKey);
        nameToKey.set(name.toLowerCase(), rowKey);
      });

      orderRows.forEach((ord, index) => {
        const { isTransactionOrCheckout, isRefundOrCancel } =
          classifyOrder(ord);
        if (!isTransactionOrCheckout) return;

        const name =
          ord.customer_name && ord.customer_name.trim()
            ? ord.customer_name.trim()
            : "Customer Levana";
        const phone =
          ord.customer_phone && ord.customer_phone.trim()
            ? ord.customer_phone.trim()
            : "-";
        const city =
          ord.city && ord.city.trim() ? ord.city.trim() : "-";
        const address =
          ord.shipping_address && ord.shipping_address.trim()
            ? ord.shipping_address.trim()
            : "-";

        const matchedKey =
          (ord.customer_id && idToKey.get(String(ord.customer_id))) ||
          (phone !== "-" && phoneToKey.get(phone.toLowerCase())) ||
          nameToKey.get(name.toLowerCase());

        const amount = ord.total_amount ? Number(ord.total_amount) : 0;
        const tracking =
          ord.tracking_number && ord.tracking_number.trim()
            ? ord.tracking_number.trim()
            : ord.tracking_code && ord.tracking_code.trim()
            ? ord.tracking_code.trim()
            : "";
        const courier =
          ord.courier && ord.courier.trim()
            ? ord.courier.trim()
            : ord.courier_name && ord.courier_name.trim()
            ? ord.courier_name.trim()
            : "JNE REG";
        const orderCode =
          ord.order_code && ord.order_code.trim()
            ? ord.order_code.trim()
            : `ORD-${String(index + 1).padStart(2, "0")}`;

        const historyItem: CustomerOrderHistoryItem = {
          id: String(ord.id),
          orderCode,
          itemTitle: ord.item_title || "-",
          totalAmount: amount,
          status: ord.status || "checkout",
          paymentStatus: ord.payment_status || "-",
          tracking,
          createdAt: ord.created_at
            ? new Date(ord.created_at).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
            : "-",
        };

        const ordStat = String(ord.status || "").toLowerCase();
        const isRowInactive =
          ordStat === "nonaktif" || ordStat === "inactive";

        if (matchedKey && map.has(matchedKey)) {
          const existing = map.get(matchedKey)!;
          existing.orderIds.push(String(ord.id));
          existing.totalOrders += 1;
          existing.totalSpent += amount;
          existing.segment = "transaksi";
          existing.segmentLabel = "Pernah Transaksi / Checkout";
          if (isRefundOrCancel) existing.hasRefundOrCancel = true;

          if (phone !== "-" && existing.phone === "-") existing.phone = phone;
          if (city !== "-" && existing.city === "-") existing.city = city;
          if (address !== "-" && existing.address === "-")
            existing.address = address;
          if (tracking) existing.lastTracking = tracking;
          if (courier) existing.lastCourier = courier;
          if (ord.status) existing.lastStatus = ord.status;
          if (ord.status_subtext) existing.lastSubtext = ord.status_subtext;
          if (orderCode) existing.lastOrderCode = orderCode;
          if (isRowInactive) existing.isActive = false;
          existing.history.push(historyItem);
        } else {
          const groupKey = `ord:${name.toLowerCase()}|${phone.toLowerCase()}`;
          map.set(groupKey, {
            key: groupKey,
            customerId: ord.customer_id ? String(ord.customer_id) : null,
            orderIds: [String(ord.id)],
            code: `CUST-${String(map.size + 1).padStart(3, "0")}`,
            name,
            email: "-",
            phone,
            city,
            address,
            segment: "transaksi",
            segmentLabel: "Pernah Transaksi / Checkout",
            hasRefundOrCancel: isRefundOrCancel,
            totalOrders: 1,
            totalSpent: amount,
            lastOrderCode: orderCode,
            lastCourier: courier,
            lastTracking: tracking,
            lastStatus: ord.status || "checkout",
            lastSubtext: ord.status_subtext || "",
            isActive: !isRowInactive,
            history: [historyItem],
          });
        }
      });

      setCustomers(Array.from(map.values()));
    } catch {
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionVerified) return;
    loadCustomersData();
  }, [sessionVerified, loadCustomersData]);

  const handleToggleCustomerActive = async (customer: CustomerRow) => {
    if (!isOwner) return;
    setUpdatingKey(customer.key);
    const nextActive = !customer.isActive;
    const nextStatusText = nextActive ? "processing" : "nonaktif";

    setCustomers((prev) =>
      prev.map((item) =>
        item.key === customer.key
          ? {
              ...item,
              isActive: nextActive,
              lastStatus:
                item.segment === "registrasi"
                  ? nextActive
                    ? "Terdaftar (Belum Belanja)"
                    : "Nonaktif"
                  : item.lastStatus,
            }
          : item
      )
    );

    if (customer.customerId) {
      await supabase
        .from("customers")
        .update({ status: nextActive ? "active" : "inactive" })
        .eq("id", customer.customerId);
    }

    if (customer.orderIds.length > 0) {
      await supabase
        .from("orders")
        .update({ status: nextStatusText })
        .in("id", customer.orderIds);
    }

    setUpdatingKey(null);
  };

  const applyFiltersAndSort = useCallback(
    (rows: CustomerRow[]) => {
      const q = searchQuery.trim().toLowerCase();
      return rows
        .filter((c) => {
          const matchSearch =
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.city.toLowerCase().includes(q) ||
            c.address.toLowerCase().includes(q) ||
            c.lastTracking.toLowerCase().includes(q) ||
            c.lastOrderCode.toLowerCase().includes(q) ||
            c.code.toLowerCase().includes(q);

          const matchStatus =
            statusFilter === "semua" ||
            (statusFilter === "aktif" && c.isActive) ||
            (statusFilter === "nonaktif" && !c.isActive);

          return matchSearch && matchStatus;
        })
        .sort((a, b) => {
          if (sortBy === "order_terbanyak") return b.totalOrders - a.totalOrders;
          if (sortBy === "terbaru") return 0;
          return b.totalSpent - a.totalSpent;
        });
    },
    [searchQuery, statusFilter, sortBy]
  );

  const transaksiRows = applyFiltersAndSort(
    customers.filter((c) => c.segment === "transaksi")
  );
  const registrasiRows = applyFiltersAndSort(
    customers.filter((c) => c.segment === "registrasi")
  );

  const showTransaksiTable =
    tableDropdown === "keduanya" || tableDropdown === "transaksi";
  const showRegistrasiTable =
    tableDropdown === "keduanya" || tableDropdown === "registrasi";

  const renderCustomerTable = (
    title: string,
    subtitle: string,
    rows: CustomerRow[],
    mode: CustomerSegment
  ) => {
    const isTransaksi = mode === "transaksi";
    // ID, nama, [total belanja], [info pendaftaran], [status], aksi
    const colCount = 3 + (isOwner && isTransaksi ? 1 : 0) + (isTransaksi ? 0 : 1) + (isOwner ? 1 : 0);

    return (
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-medium text-ink">
                {title}
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-2xs font-semibold ${
                  isTransaksi
                    ? "border border-warning/25 bg-warning-soft text-warning"
                    : "border border-info/25 bg-info-soft text-info"
                }`}
              >
                {rows.length} Akun
              </span>
            </div>
            <p className="text-xs text-ink-2">{subtitle}</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface/70 text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                <th className="px-4 py-3">CUSTOMER ID</th>
                <th className="px-4 py-3">NAMA, KONTAK &amp; ALAMAT</th>
                {isOwner && isTransaksi && (
                  <th className="px-4 py-3">TOTAL BELANJA</th>
                )}
                {!isTransaksi && <th className="px-4 py-3">INFO PENDAFTARAN</th>}
                {isOwner && <th className="px-4 py-3">STATUS</th>}
                <th className="px-4 py-3 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={colCount}
                    className="py-10 text-center text-xs text-ink-3"
                  >
                    Memuat data customer...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={colCount}
                    className="py-10 text-center text-xs text-ink-3"
                  >
                    {isTransaksi
                      ? "Belum ada customer yang melakukan transaksi / checkout."
                      : "Belum ada customer yang hanya registrasi."}
                  </td>
                </tr>
              ) : (
                rows.map((c) => {
                  const isUpdating = updatingKey === c.key;

                  return (
                    <tr
                      key={c.key}
                      className="border-b border-line last:border-0 hover:bg-surface"
                    >
                      <td className="px-4 py-3.5 num text-xs font-semibold text-ink-2">
                        <p>{c.code}</p>
                        {isTransaksi && (
                          <p className="text-2xs text-ink-3">
                            Order: {c.lastOrderCode}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">{c.name}</p>
                        <p className="text-xs font-medium text-ink-2">
                          {c.email !== "-" ? `${c.email} • ` : ""}
                          {c.phone}
                          {c.city !== "-" ? ` • ${c.city}` : ""}
                        </p>
                        {c.address !== "-" && (
                          <p className="mt-0.5 line-clamp-2 max-w-xs text-xs text-ink-2">
                            {c.address}
                          </p>
                        )}

                      </td>

                      {isOwner && isTransaksi && (
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ink">
                            {formatRupiah(c.totalSpent)}
                          </p>
                          <p className="text-xs text-ink-2">
                            {c.totalOrders}x Order/Checkout
                          </p>
                        </td>
                      )}

                      {!isTransaksi && (
                        <td className="px-4 py-3.5">
                          <span className="text-xs text-ink-3">
                            Akun terdaftar • Belum pernah checkout / transaksi
                          </span>
                        </td>
                      )}

                      {isOwner && (
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`rounded-md px-2.5 py-1 text-2xs font-semibold ${
                              c.isActive
                                ? "bg-success-soft text-success"
                                : "bg-subtle text-ink-2"
                            }`}
                          >
                            {c.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                      )}

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="ml-auto flex w-[136px] flex-col items-stretch gap-1.5">
                          {isOwner && (
                            <>
                              {isTransaksi && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedCustomer(c)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                                >
                                  <History className="h-3.5 w-3.5" />
                                  <span>Riwayat</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleToggleCustomerActive(c)}
                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                                  c.isActive
                                    ? "border-danger/25 bg-danger-soft text-danger hover:bg-danger-soft"
                                    : "border-success/25 bg-success-soft text-success hover:bg-success-soft"
                                }`}
                              >
                                {c.isActive ? (
                                  <>
                                    <UserX className="h-3.5 w-3.5" />
                                    <span>Nonaktifkan</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3.5 w-3.5" />
                                    <span>Aktifkan</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
              MANAJEMEN CUSTOMER /{" "}
              <span className="text-brand">DAFTAR PELANGGAN</span>
            </p>
            <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
              Manajemen Customer
            </h1>
            <p className="mt-1 text-xs text-ink-2">
              {isOwner
                ? "Dipisah menjadi dua tabel dalam satu halaman: Pernah Transaksi/Checkout dan Hanya Registrasi."
                : "Lihat daftar pelanggan berdasarkan riwayat transaksi/pengiriman dan pendaftaran akun."}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {!isOwner && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-2">
                <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                <span>Mode Layanan &amp; Pengiriman (Staf)</span>
              </span>
            )}

            <button
              type="button"
              onClick={loadCustomersData}
              className="btn-secondary btn-sm"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Filter & Dropdown Bagian Tabel */}
        <section className="rounded-xl border border-line bg-surface p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div
              className={`relative ${
                isOwner ? "md:col-span-5" : "md:col-span-8"
              }`}
            >
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, nomor HP, alamat, atau kota..."
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3 pl-9 text-ink"
              />
            </div>

            <div className="relative md:col-span-3">
              <select
                value={tableDropdown}
                onChange={(e) =>
                  setTableDropdown(e.target.value as TableSectionMode)
                }
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-8 pl-3 font-medium text-ink"
              >
                <option value="keduanya">Semua Kategori</option>
                <option value="transaksi">Pernah Transaksi / Checkout</option>
                <option value="registrasi">Hanya Registrasi</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
            </div>

            <div className="relative md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "semua" | "aktif" | "nonaktif"
                  )
                }
                className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-8 pl-3 font-medium text-ink"
              >
                <option value="semua">Status: Semua</option>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
            </div>

            {isOwner && (
              <div className="relative md:col-span-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full appearance-none pr-8 pl-3 font-medium text-ink"
                >
                  <option value="transaksi_terbanyak">Belanja Tertinggi</option>
                  <option value="order_terbanyak">Order Terbanyak</option>
                  <option value="terbaru">Terbaru</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
              </div>
            )}
          </div>
        </section>

        {/* Tabel 1: Pernah Transaksi / Checkout */}
        {showTransaksiTable &&
          renderCustomerTable(
            "1. Customer Pernah Transaksi / Checkout",
            "Customer yang sudah pernah checkout atau bertransaksi.",
            transaksiRows,
            "transaksi"
          )}

        {/* Tabel 2: Hanya Registrasi */}
        {showRegistrasiTable &&
          renderCustomerTable(
            "2. Customer Hanya Registrasi",
            "Akun yang sudah terdaftar di database customer tetapi belum pernah melakukan transaksi atau checkout.",
            registrasiRows,
            "registrasi"
          )}
      </div>

      {/* Modal Riwayat Transaksi Pelanggan (Khusus Owner) */}
      {isOwner && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3.5">
              <div>
                <h2 className="text-lg font-medium text-ink">
                  Riwayat Transaksi — {selectedCustomer.name}
                </h2>
                <p className="text-xs text-ink-2">
                  Total Belanja:{" "}
                  <strong>{formatRupiah(selectedCustomer.totalSpent)}</strong> (
                  {selectedCustomer.totalOrders}x order/checkout)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg p-1 text-ink-3 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto text-xs">
              {selectedCustomer.history.length === 0 ? (
                <p className="rounded-xl border border-line bg-surface p-4 text-center text-ink-2">
                  Pelanggan ini baru melakukan registrasi dan belum pernah
                  checkout atau transaksi.
                </p>
              ) : (
                selectedCustomer.history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-line bg-surface p-3"
                  >
                    <div>
                      <p className="num text-xs font-semibold text-brand">
                        {item.orderCode} • {item.createdAt}
                      </p>
                      <p className="mt-0.5 font-semibold text-ink">
                        {item.itemTitle}
                      </p>
                      <p className="text-xs text-ink-2">
                        Status: {statusLabel(item.status)} (Bayar: {statusLabel(item.paymentStatus)})
                        
                      </p>
                    </div>
                    <p className="font-semibold text-ink">
                      {formatRupiah(item.totalAmount)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}