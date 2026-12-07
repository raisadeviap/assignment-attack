"use client";
// Customer order cancellation — only while the order is still unpaid.
// The rule is enforced on the server (/api/orders/cancel); this page explains it.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import clsx from "clsx";
import { supabase } from "@/lib/supabase";
import PublicLayout from "@/components/public/PublicLayout";
import AccountSidebar from "@/components/public/AccountSidebar";
import { Breadcrumb, PageLoader } from "@/components/public/ui";
import { rupiah } from "@/lib/public/catalog";
import { invalidateSessionSnapshot, usePublicSession } from "@/lib/public/session";
import { orderStatus, TONE_BADGE } from "@/lib/ui/status";

const REASONS = [
  "Ingin mengganti warna atau jumlah",
  "Alamat pengiriman salah",
  "Ingin mengganti metode pembayaran",
  "Ongkos kirim terlalu mahal",
  "Berubah pikiran",
  "Lainnya",
];

type OrderSummary = {
  id: string;
  code: string;
  status: string;
  paymentStatus: string;
  total: number;
  title: string;
  image: string;
  createdAt: string;
};

export default function CancelOrderPage() {
  return (
    <PublicLayout>
      <CancelRoute />
    </PublicLayout>
  );
}

function CancelRoute() {
  const params = useParams<{ id: string }>();
  return <CancelContent id={decodeURIComponent(String(params?.id || ""))} />;
}

function CancelContent({ id }: { id: string }) {
  const router = useRouter();
  const { ready, isLoggedIn, userId } = usePublicSession();
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!isLoggedIn || !userId) {
      router.replace(`/auth?redirect=${encodeURIComponent(`/customer/orders/${id}/cancel`)}`);
      return;
    }
    supabase
      .from("orders")
      .select("id, order_code, status, payment_status, total_amount, item_title, item_image, created_at")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setOrder({
            id: String(data.id),
            code: String(data.order_code || "").replace(/^#/, ""),
            status: String(data.status || ""),
            paymentStatus: String(data.payment_status || ""),
            total: Number(data.total_amount || 0),
            title: String(data.item_title || "Mini Pashmina"),
            image: String(data.item_image || "/images/product-burgundy.png"),
            createdAt: String(data.created_at || ""),
          });
        }
        setLoading(false);
      });
  }, [ready, isLoggedIn, userId, id, router]);

  if (!ready || loading) return <PageLoader />;

  const paid = order ? /lunas|paid|dibayar|settle/i.test(order.paymentStatus) : false;
  const cancelled = order ? /batal|cancel/i.test(order.status) : false;
  const unpaid = order ? ["pending", "unpaid", "waiting_payment"].includes(order.status.toLowerCase()) && !paid : false;
  const st = orderStatus(order?.status);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !reason) {
      setError("Pilih salah satu alasan pembatalan.");
      return;
    }
    setBusy(true);
    setError("");
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch("/api/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
      body: JSON.stringify({ orderId: order.id, reason: note.trim() ? `${reason} — ${note.trim()}` : reason }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "Pesanan belum bisa dibatalkan. Coba lagi.");
      return;
    }
    invalidateSessionSnapshot();
    setDone(json.cancelCode || "");
  };

  return (
    <div className="container-page pt-6 pb-20">
      <Breadcrumb items={[{ label: "Akun saya", href: "/customer/profile" }, { label: "Pesanan saya", href: "/customer/orders" }, { label: "Batalkan pesanan" }]} />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[216px_minmax(0,1fr)]">
        <AccountSidebar />
        <section className="min-w-0 max-w-2xl">
          <h1 className="title-page">Batalkan pesanan</h1>
          <p className="mt-2 text-sm text-ink-2">Pesanan hanya bisa dibatalkan selama belum dibayar.</p>

          {!order ? (
            <div className="card mt-6 p-6 text-sm text-ink-2">
              Pesanan tidak ditemukan. <Link href="/customer/orders" className="link">Kembali ke pesanan saya</Link>
            </div>
          ) : (
            <>
              <div className="card mt-6 flex items-center gap-4 p-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={order.image} alt="" className="size-16 rounded-sm object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="num text-sm font-medium text-brand">#{order.code}</p>
                  <p className="truncate text-sm text-ink">{order.title}</p>
                  <p className="num mt-0.5 text-sm text-ink-2">{rupiah(order.total)}</p>
                </div>
                <span className={TONE_BADGE[st.tone]}>{done ? "Dibatalkan" : st.label}</span>
              </div>

              {done ? (
                <div className="card mt-4 p-6">
                  <p className="flex items-center gap-2 text-base font-semibold text-success"><CheckCircle2 size={18} /> Pesanan berhasil dibatalkan</p>
                  <p className="mt-2 text-sm text-ink-2">
                    Kode pembatalan <span className="num font-medium text-ink">{done}</span>. Karena belum ada pembayaran, tidak ada dana yang perlu dikembalikan.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link href="/customer/orders" className="btn-primary">Lihat pesanan saya</Link>
                    <Link href="/shop" className="btn-secondary">Belanja lagi</Link>
                  </div>
                </div>
              ) : cancelled ? (
                <p className="mt-4 rounded-sm bg-subtle px-4 py-3 text-sm text-ink-2">Pesanan ini sudah dibatalkan.</p>
              ) : !unpaid ? (
                <div className="mt-4 rounded-xl border border-warning/25 bg-warning-soft p-5 text-sm text-ink-2">
                  <p className="flex items-center gap-2 font-medium text-warning"><AlertCircle size={16} /> Pesanan sudah dibayar</p>
                  <p className="mt-1.5">Pesanan yang sudah dibayar tidak bisa dibatalkan dari akun. Hubungi admin Levana lewat halaman Tentang Kami untuk bantuan pembatalan & refund.</p>
                  <Link href="/about#kontak" className="btn-secondary btn-sm mt-4">Hubungi admin</Link>
                </div>
              ) : (
                <form onSubmit={submit} className="card mt-4 p-6">
                  <fieldset>
                    <legend className="text-sm font-medium text-ink">Alasan pembatalan</legend>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {REASONS.map((r) => (
                        <label
                          key={r}
                          className={clsx(
                            "flex cursor-pointer items-center gap-3 rounded-sm border px-3.5 py-3 text-sm transition-colors",
                            reason === r ? "border-brand bg-brand-soft text-ink" : "border-line-strong text-ink-2 hover:border-ink-3",
                          )}
                        >
                          <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-4 accent-brand" />
                          {r}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="label mt-5" htmlFor="cancel-note">Catatan (opsional)</label>
                  <textarea id="cancel-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="input h-auto py-2.5" placeholder="Ceritakan lebih detail jika perlu" />
                  {error && <p className="field-error">{error}</p>}
                  <div className="mt-6 flex flex-wrap gap-2">
                    <button type="submit" className="btn-danger" disabled={busy || !reason}>{busy ? "Membatalkan…" : "Ya, batalkan pesanan"}</button>
                    <Link href={`/customer/orders/${encodeURIComponent(order.id)}`} className="btn-secondary">Kembali</Link>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
