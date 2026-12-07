"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Package,
} from "lucide-react";

type InvoiceLineItem = {
  id: string;
  name: string;
  specText: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
};

type InvoiceData = {
  id: string;
  invoiceNumber: string;
  orderNumber: string;
  createdAtText: string;
  paymentStatus: string;
  paymentMethod: string;
  courier: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  courierNote: string;
  customerName: string;
  customerEmail: string;
  subtotal: number;
  shippingCost: number;
  discountAmount: number;
  voucherCode: string;
  serviceFee: number;
  totalAmount: number;
  items: InvoiceLineItem[];
};

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function buildInvoiceFromRow(
  row: Record<string, unknown>,
  customerName: string,
  customerEmail: string
): InvoiceData {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: InvoiceLineItem[] = rawItems.map(
    (it: Record<string, unknown>, idx: number) => ({
      id: String(it.id || `inv-item-${idx}`),
      name: String(it.name || "Mini Pashmina Modal Viscose"),
      specText: String(
        it.spec ||
          `${it.variant || "Varian Pilihan"} • Ukuran: 155 × 60 cm • Double Stitch`
      ),
      unitPrice: Number(it.price || 119000),
      quantity: Math.max(1, Number(it.quantity || 1)),
      imageUrl: String(it.image_url || it.imageUrl || ""),
    })
  );

  const subtotal = items.reduce(
    (sum, i) => sum + i.unitPrice * i.quantity,
    0
  );
  const shippingCost = Number(row.shipping_cost ?? 12000);
  const discountAmount = Number(row.discount_amount ?? 0);
  const serviceFee = Number(row.service_fee ?? 0);
  const totalAmount = Number(
    row.total_amount ??
      row.total ??
      subtotal + shippingCost - discountAmount + serviceFee
  );

  const orderNumber = String(
    row.order_number ||
      `#${String(row.id || "ORDER")
        .slice(0, 8)
        .toUpperCase()}`
  );
  const cleanCode = orderNumber.replace(/[^A-Za-z0-9]/g, "");

  return {
    id: String(row.id || ""),
    invoiceNumber: String(row.invoice_number || `INV-${cleanCode}`),
    orderNumber,
    createdAtText: row.created_at
      ? new Date(String(row.created_at)).toLocaleString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : new Date().toLocaleString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
    paymentStatus: String(row.payment_status || "LUNAS").toUpperCase(),
    paymentMethod: String(
      row.payment_method || "QRIS (Semua E-Wallet & Mobile Banking)"
    ),
    courier: String(row.courier || "Kurir"),
    recipientName: String(row.recipient_name || customerName),
    recipientPhone: String(row.recipient_phone || "-"),
    recipientAddress: String(row.shipping_address || "-"),
    courierNote: String(row.courier_note || ""),
    customerName,
    customerEmail,
    subtotal,
    shippingCost,
    discountAmount,
    voucherCode: String(row.voucher_code || ""),
    serviceFee,
    totalAmount,
    items,
  };
}

function CustomerOrderInvoiceContent(): React.JSX.Element {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const rawParamId = decodeURIComponent(String(params?.id || ""));

  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function loadInvoice() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (!active) return;

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("name, email, role")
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

      const candidates: Record<string, unknown>[] = [];

      const { data: dbOrders } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", authUser.id);

      if (Array.isArray(dbOrders)) {
        for (const r of dbOrders) {
          candidates.push(r as Record<string, unknown>);
        }
      }

      if (typeof window !== "undefined") {
        const localRaw = window.localStorage.getItem(
          `levana_orders_${authUser.id}`
        );
        if (localRaw) {
          try {
            const parsed = JSON.parse(localRaw);
            if (Array.isArray(parsed)) {
              for (const r of parsed) {
                candidates.push(r as Record<string, unknown>);
              }
            }
          } catch {
            // abaikan format tidak valid
          }
        }
      }

      const target = rawParamId.replace(/^#/, "").toLowerCase();
      const matched = candidates.find((r) => {
        const cleanId = String(r.id || "").toLowerCase();
        const cleanNum = String(r.order_number || "")
          .replace(/^#/, "")
          .toLowerCase();
        return cleanId === target || cleanNum === target;
      });

      if (active) {
        setInvoice(
          matched
            ? buildInvoiceFromRow(matched, resolvedName, resolvedEmail)
            : null
        );
        setLoading(false);
      }
    }

    loadInvoice();
    return () => {
      active = false;
    };
  }, [router, rawParamId]);

  const handlePrintPdf = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="levana-public min-h-screen bg-subtle text-ink print:bg-surface">
      <style jsx global>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
          }
          .invoice-sheet {
            box-shadow: none !important;
            border: 1px solid #e5ddd1 !important;
            margin: 0 !important;
            max-width: 100% !important;
          }
        }
      `}</style>

      {/* Top Action Bar (Disembunyikan saat print) */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-subtle/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href={`/customer/orders/${encodeURIComponent(rawParamId)}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2 hover:text-brand"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Detail Pesanan</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/customer/orders"
              className="btn-secondary btn-sm"
            >
              Pesanan saya
            </Link>
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={!invoice}
              className="btn-primary btn-sm"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak / simpan PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Lembar Faktur */}
      <div className="container-page max-w-4xl py-8">
        {loading ? (
          <div className="rounded-xl border border-line bg-surface p-12 text-center text-xs text-ink-2">
            Menyiapkan dokumen faktur...
          </div>
        ) : !invoice ? (
          <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
            <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
              FAKTUR TIDAK DITEMUKAN
            </p>
            <h1 className="mt-1 text-xl font-medium text-ink">
              Data Faktur Pesanan Tidak Tersedia
            </h1>
            <p className="mx-auto mt-1.5 max-w-md text-xs text-ink-2">
              Pastikan nomor pesanan valid atau kembali ke halaman Pesanan Saya.
            </p>
            <Link
              href="/customer/orders"
              className="btn-primary btn-sm mt-5"
            >
              Kembali ke pesanan saya
            </Link>
          </div>
        ) : (
          <article className="invoice-sheet rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
            {/* Kop Brand & Status Faktur */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
              <div>
                <div className="leading-none">
                  <span className="text-2xl font-semibold tracking-caps text-brand">
                    LEVANA
                  </span>
                  <span className="ml-1.5 text-xs font-semibold tracking-caps text-ink-2 uppercase">
                    • STUDIO
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-2">
                  Studio Jakarta Selatan, DKI Jakarta, Indonesia
                  <br />
                  Instagram: @levanastudio.co
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
                  FAKTUR PEMBELIAN RESMI
                </p>
                <h1 className="mt-1 text-xl font-medium text-ink">
                  {invoice.invoiceNumber}
                </h1>
                <p className="mt-0.5 text-xs text-ink-2">
                  No. Pesanan:{" "}
                  <strong className="text-ink">
                    {invoice.orderNumber}
                  </strong>
                </p>
                <p className="text-xs text-ink-2">
                  Tanggal: {invoice.createdAtText}
                </p>

                <span className="mt-2 inline-flex items-center gap-1 rounded bg-success-soft px-2.5 py-0.5 text-2xs font-semibold tracking-caps text-success uppercase">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{invoice.paymentStatus}</span>
                </span>
              </div>
            </div>

            {/* Informasi Pembeli & Pengiriman */}
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-line bg-subtle p-4 text-xs">
                <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  DITAGIHKAN KEPADA
                </p>
                <p className="mt-1.5 font-semibold text-ink">
                  {invoice.customerName}
                </p>
                <p className="mt-0.5 text-xs text-ink-2">
                  {invoice.customerEmail || "-"}
                </p>
                <p className="mt-2 text-xs text-ink-2">
                  Metode Pembayaran:{" "}
                  <strong className="font-semibold text-ink">
                    {invoice.paymentMethod}
                  </strong>
                </p>
              </div>

              <div className="rounded-xl border border-line bg-subtle p-4 text-xs">
                <p className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  TUJUAN PENGIRIMAN
                </p>
                <p className="mt-1.5 font-semibold text-ink">
                  {invoice.recipientName} ({invoice.recipientPhone})
                </p>
                <p className="mt-1 leading-relaxed text-xs text-ink-2">
                  {invoice.recipientAddress}
                </p>
                <p className="mt-1.5 text-xs text-ink-2">
                  Kurir:{" "}
                  <strong className="font-semibold text-ink">
                    {invoice.courier}
                  </strong>
                </p>
                {invoice.courierNote && (
                  <p className="mt-1 text-2xs italic text-ink-2">
                    Catatan: &ldquo;{invoice.courierNote}&rdquo;
                  </p>
                )}
              </div>
            </div>

            {/* Tabel Rincian Item */}
            <div className="mt-6 overflow-x-auto rounded-xl border border-line">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    <th className="px-4 py-3">PRODUK</th>
                    <th className="px-4 py-3 text-right">HARGA SATUAN</th>
                    <th className="px-4 py-3 text-center">JUMLAH</th>
                    <th className="px-4 py-3 text-right">SUBTOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invoice.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-subtle">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-4 w-4 text-ink-3" />
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-medium text-ink">
                              {item.name}
                            </p>
                            <p className="text-2xs text-ink-2">
                              {item.specText}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-ink-2">
                        {formatRupiah(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3.5 text-center font-semibold text-ink">
                        {item.quantity}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-ink">
                        {formatRupiah(item.unitPrice * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Ringkasan Biaya Akhir */}
            <div className="mt-6 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="space-y-1 text-xs text-ink-2">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-brand" />
                  <span>Dikirim dari Studio Jakarta Selatan</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5 text-brand" />
                  <span>Bantuan pesanan: DM Instagram @levanastudio.co</span>
                </p>
              </div>

              <div className="w-full space-y-2 rounded-xl border border-line bg-subtle p-4 text-xs sm:w-80">
                <div className="flex justify-between text-ink-2">
                  <span>Subtotal Produk</span>
                  <span className="font-semibold text-ink">
                    {formatRupiah(invoice.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-ink-2">
                  <span>Ongkos Kirim ({invoice.courier})</span>
                  <span className="font-semibold text-ink">
                    {formatRupiah(invoice.shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between text-brand">
                  <span>Diskon voucher{invoice.voucherCode ? ` (${invoice.voucherCode})` : ""}</span>
                  <span className="font-semibold">
                    -{formatRupiah(invoice.discountAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-ink-2">
                  <span>Biaya Layanan</span>
                  <span className="font-semibold text-ink">
                    {formatRupiah(invoice.serviceFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
                  <span>Total Pembayaran</span>
                  <span className="text-brand">
                    {formatRupiah(invoice.totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Catatan Kaki Faktur */}
            <div className="mt-6 border-t border-line pt-4 text-center text-2xs text-ink-2">
              Terima kasih telah berbelanja di Levana Studio. Faktur ini
              merupakan bukti transaksi sah yang diterbitkan secara digital.
            </div>
          </article>
        )}
      </div>
    </div>
  );
}

export default function CustomerOrderInvoicePage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-subtle px-4 py-12 text-center text-xs text-ink-2">
          Memuat halaman faktur...
        </div>
      }
    >
      <CustomerOrderInvoiceContent />
    </Suspense>
  );
}