"use client";
// Payment page — shows the QRIS code or Virtual Account number for an order and
// waits for the payment (polls /api/payment/status every 5 seconds).
//
// Reached from checkout ("Bayar sekarang") and from Pesanan saya for unpaid orders.
// Payment instructions created by checkout are passed via sessionStorage
// (`levana_pay_<orderNumber>`); otherwise the customer can create them here.

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import clsx from "clsx";
import QRCode from "qrcode";
import { AlertCircle, CheckCircle2, Clock, Copy, ExternalLink, Landmark, QrCode, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb, PageLoader, Spinner } from "@/components/public/ui";
import { rupiah } from "@/lib/public/catalog";
import { invalidateSessionSnapshot, usePublicSession } from "@/lib/public/session";

type PayInfo = {
  mode: "komerce" | "simulation" | "fallback";
  provider?: "payment" | "qrisly";
  method?: "qris" | "va";
  orderId: string;
  grossAmount: number;
  paymentId?: string;
  /** server-signed token tying paymentId to this order (required to confirm payment) */
  statusToken?: string;
  qrString?: string;
  vaNumber?: string;
  bankCode?: string;
  expiresAt?: string;
  paymentPageUrl?: string;
  gatewayMessage?: string;
  demo?: boolean;
};

type OrderRow = {
  id: string;
  total: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  title: string;
  image: string;
};

const BANKS = ["BCA", "MANDIRI", "BNI", "BRI", "PERMATA"];
const storageKey = (n: string) => `levana_pay_${n}`;
const isPaid = (o: OrderRow | null) => !!o && /lunas|paid|dibayar|settle/i.test(o.paymentStatus);
const isCancelled = (o: OrderRow | null) => !!o && /batal|cancel/i.test(o.status);

function readPayInfo(orderNumber: string): PayInfo | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(orderNumber));
    return raw ? (JSON.parse(raw) as PayInfo) : null;
  } catch {
    return null;
  }
}

export default function PayPage() {
  return (
    <PublicLayout>
      <PayRoute />
    </PublicLayout>
  );
}

function PayRoute() {
  const params = useParams<{ orderNumber: string }>();
  return <PayContent orderNumber={decodeURIComponent(String(params?.orderNumber || "")).replace(/^#/, "")} />;
}

function useCountdown(expiresAt?: string) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = expiresAt ? new Date(expiresAt).getTime() : NaN;
    if (Number.isNaN(end)) {
      setLeft(null);
      return;
    }
    const tick = () => setLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  return left;
}

const fmtLeft = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h} jam ${m} menit` : `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

function PayContent({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const { ready, isLoggedIn, userId, toast } = usePublicSession();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<PayInfo | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [method, setMethod] = useState<"qris" | "va">("qris");
  const [bank, setBank] = useState("BCA");
  const [creating, setCreating] = useState(false);
  const [needPhone, setNeedPhone] = useState(false);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [expired, setExpired] = useState(false);
  // Komerce hosted payment page, opened as a popup so we can close it once paid
  const payWindow = useRef<Window | null>(null);
  const [windowOpen, setWindowOpen] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const left = useCountdown(info?.expiresAt);

  // 1. Order + any instructions created at checkout
  useEffect(() => {
    if (!ready) return;
    if (!isLoggedIn || !userId) {
      router.replace(`/auth?redirect=${encodeURIComponent(`/customer/pay/${orderNumber}`)}`);
      return;
    }
    supabase
      .from("orders")
      .select("id, total_amount, status, payment_status, payment_method, item_title, item_image")
      .eq("order_code", `#${orderNumber}`)
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const row: OrderRow = {
            id: String(data.id),
            total: Number(data.total_amount || 0),
            status: String(data.status || ""),
            paymentStatus: String(data.payment_status || ""),
            paymentMethod: String(data.payment_method || ""),
            title: String(data.item_title || "Mini Pashmina"),
            image: String(data.item_image || "/images/product-burgundy.png"),
          };
          setOrder(row);
          setPaid(isPaid(row));
          // reuse what the customer chose at checkout (QRIS, or VA + bank)
          if (/virtual|va\b|transfer/i.test(row.paymentMethod)) {
            setMethod("va");
            const chosenBank = BANKS.find((b) => new RegExp(`\\b${b}\\b`, "i").test(row.paymentMethod));
            if (chosenBank) setBank(chosenBank);
          }
        }
        setInfo(readPayInfo(orderNumber));
        setLoading(false);
      });
  }, [ready, isLoggedIn, userId, orderNumber, router]);

  // 2. QR image from the QRIS string
  useEffect(() => {
    if (!info?.qrString) {
      setQrImage("");
      return;
    }
    QRCode.toDataURL(info.qrString, { width: 560, margin: 1, color: { dark: "#1c1916", light: "#ffffff" } })
      .then(setQrImage)
      .catch(() => setQrImage(""));
  }, [info?.qrString]);

  const markPaid = useCallback(() => {
    setPaid(true);
    const win = payWindow.current;
    if (win && !win.closed) {
      // let the customer see Komerce's own "success" for a moment, then come back here
      setTimeout(() => {
        try {
          win.close();
        } catch {
          /* ignore */
        }
        window.focus();
      }, 2500);
    }
    if (pollRef.current) clearInterval(pollRef.current);
    try {
      window.sessionStorage.removeItem(storageKey(orderNumber));
    } catch {
      /* ignore */
    }
    invalidateSessionSnapshot();
  }, [orderNumber]);

  // 3. Wait for the payment
  useEffect(() => {
    if (paid || !info || info.mode !== "komerce" || !info.paymentId) return;
    const check = async () => {
      try {
        const q = new URLSearchParams({ payment_id: info.paymentId!, order_id: orderNumber, provider: info.provider || "payment", token: info.statusToken || "" });
        const res = await fetch(`/api/payment/status?${q}`, { cache: "no-store" });
        const json = await res.json();
        if (json.status === "PAID") markPaid();
        else if (json.status === "EXPIRED") {
          setExpired(true);
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch {
        /* keep polling */
      }
    };
    check();
    pollRef.current = setInterval(check, windowOpen ? 3500 : 5000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [info, paid, orderNumber, markPaid, windowOpen]);

  const createInstructions = async () => {
    if (!order) return;
    setCreating(true);
    setError("");
    setExpired(false);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch("/api/payment/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
        // customer name / e-mail / phone are read from the order on the server
        body: JSON.stringify({ orderId: orderNumber, grossAmount: order.total, paymentMethod: method, bankCode: bank, customerPhone: phone }),
      });
      const json = (await res.json()) as PayInfo & { error?: string; needPhone?: boolean };
      if (json.needPhone) setNeedPhone(true);
      if (!res.ok || json.error) throw new Error(json.error || "Gagal membuat instruksi pembayaran");
      setNeedPhone(false);
      window.sessionStorage.setItem(storageKey(orderNumber), JSON.stringify(json));
      setInfo(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat instruksi pembayaran");
    } finally {
      setCreating(false);
    }
  };

  // No code yet (e.g. the gateway call at checkout failed): create it right away with the
  // method chosen at checkout — once, so an error doesn't cause a retry loop.
  const autoTried = useRef(false);
  useEffect(() => {
    if (loading || !order || info || paid || autoTried.current) return;
    if (!/pending|menunggu/i.test(`${order.status} ${order.paymentStatus}`)) return;
    const t = window.setTimeout(() => {
      autoTried.current = true;
      createInstructions();
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, order, info, paid]);

  const simulatePayment = async () => {
    setCreating(true);
    setError("");
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch("/api/payment/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
      body: JSON.stringify({ orderId: orderNumber }),
    });
    const json = await res.json().catch(() => ({}));
    setCreating(false);
    if (res.ok) markPaid();
    else setError(json.error || "Simulasi pembayaran gagal");
  };

  const openPaymentWindow = () => {
    if (!info?.paymentPageUrl) return;
    const w = 480;
    const h = 760;
    const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
    const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
    if (!/^https:\/\//i.test(info.paymentPageUrl || "")) return;
    const win = window.open(info.paymentPageUrl, "levana-komerce", `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
    if (!win) {
      // popup blocked: fall back to a new tab (it cannot be closed automatically)
      window.open(info.paymentPageUrl, "_blank", "noopener");
      return;
    }
    payWindow.current = win;
    setWindowOpen(true);
    win.focus();
  };

  // notice when the customer closes the Komerce window by hand
  useEffect(() => {
    if (!windowOpen) return;
    const t = setInterval(() => {
      if (payWindow.current?.closed) {
        payWindow.current = null;
        setWindowOpen(false);
      }
    }, 800);
    return () => clearInterval(t);
  }, [windowOpen]);

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => toast(`${label} disalin`));
  };

  if (!ready || loading) return <PageLoader />;

  const amount = info?.grossAmount || order?.total || 0;
  const expiredNow = expired || left === 0;

  return (
    <div className="container-page pt-6 pb-20">
      <Breadcrumb items={[{ label: "Pesanan saya", href: "/customer/orders" }, { label: "Pembayaran" }]} />
      <div className="mx-auto mt-8 max-w-xl">
        {!order ? (
          <div className="card p-6 text-sm text-ink-2">
            Pesanan <span className="num">#{orderNumber}</span> tidak ditemukan. <Link href="/customer/orders" className="link">Lihat pesanan saya</Link>
          </div>
        ) : paid ? (
          <div className="card p-8 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success-soft text-success"><CheckCircle2 size={28} /></span>
            <h1 className="title-section mt-5">Pembayaran berhasil</h1>
            <p className="mt-2 text-sm text-ink-2">
              Terima kasih! Pesanan <span className="num font-medium text-ink">#{orderNumber}</span> sedang kami siapkan dan akan segera dikirim.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link href={`/customer/orders/${encodeURIComponent(order.id)}`} className="btn-primary">Lihat pesanan</Link>
              <Link href="/shop" className="btn-secondary">Belanja lagi</Link>
            </div>
          </div>
        ) : isCancelled(order) ? (
          <div className="card p-6 text-sm text-ink-2">
            Pesanan ini sudah dibatalkan. <Link href="/shop" className="link">Belanja lagi</Link>
          </div>
        ) : (
          <>
            {/* Summary */}
            <div className="text-center">
              <p className="text-sm text-ink-3">Total pembayaran</p>
              <p className="num mt-1 text-4xl font-medium text-ink">{rupiah(amount)}</p>
              <button onClick={() => copy(String(amount), "Nominal")} className="mt-1 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink">
                <Copy size={12} /> Salin nominal
              </button>
              <p className="mt-3 text-sm text-ink-2">
                Pesanan <span className="num font-medium text-brand">#{orderNumber}</span> · {order.title}
              </p>
              {info?.mode === "komerce" && left !== null && !expiredNow && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-xs font-medium text-warning">
                  <Clock size={13} /> Bayar dalam <span className="num">{fmtLeft(left)}</span>
                </p>
              )}
            </div>

            {/* Instructions */}
            <div className="card mt-6 p-6">
              {info?.mode === "komerce" && !expiredNow ? (
                <>
                  {info.qrString ? (
                    <div className="text-center">
                      <p className="flex items-center justify-center gap-2 text-sm font-medium text-ink"><QrCode size={16} /> Scan QRIS</p>
                      <div className="mx-auto mt-4 flex size-64 items-center justify-center rounded-xl border border-line bg-surface p-3">
                        {qrImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={qrImage} alt="Kode QRIS pembayaran" className="size-full" />
                        ) : (
                          <Spinner />
                        )}
                      </div>
                      <p className="mt-4 text-sm text-ink-2">Buka aplikasi m-banking atau e-wallet (GoPay, OVO, DANA, ShopeePay), pilih Scan QR, lalu bayar sesuai nominal.</p>
                      {qrImage && (
                        <a href={qrImage} download={`QRIS-${orderNumber}.png`} className="btn-secondary btn-sm mt-4">Unduh kode QR</a>
                      )}
                    </div>
                  ) : info.vaNumber ? (
                    <div>
                      <p className="flex items-center gap-2 text-sm font-medium text-ink"><Landmark size={16} /> Virtual Account {info.bankCode}</p>
                      <div className="mt-4 flex items-center justify-between gap-3 rounded-sm bg-subtle px-4 py-4">
                        <span className="num text-2xl font-medium tracking-wide text-ink">{info.vaNumber}</span>
                        <button onClick={() => copy(info.vaNumber!, "Nomor VA")} className="btn-secondary btn-sm"><Copy size={14} /> Salin</button>
                      </div>
                      <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
                        <li>Buka m-banking / ATM {info.bankCode}, pilih Transfer → Virtual Account.</li>
                        <li>Masukkan nomor Virtual Account di atas.</li>
                        <li>Pastikan nominal sesuai, lalu konfirmasi pembayaran.</li>
                      </ol>
                    </div>
                  ) : null}
                  {info.paymentPageUrl && (
                    windowOpen ? (
                      <div className="mt-5 rounded-sm bg-subtle px-4 py-4 text-center text-sm text-ink-2">
                        <p className="flex items-center justify-center gap-2 font-medium text-ink">
                          <Spinner size={15} /> Selesaikan pembayaran di jendela Komerce
                        </p>
                        <p className="mt-1">Jendela itu tertutup otomatis setelah pembayaran berhasil.</p>
                        <button type="button" onClick={() => payWindow.current?.focus()} className="link mt-2 text-sm">
                          Tampilkan jendela pembayaran
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={openPaymentWindow} className="btn-primary btn-lg mt-5 w-full">
                        Bayar di halaman Komerce <ExternalLink size={15} />
                      </button>
                    )
                  )}
                  <p className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-3">
                    <Spinner size={12} /> Status dicek otomatis — halaman ini berubah sendiri setelah lunas.
                  </p>
                </>
              ) : info && info.mode !== "komerce" && !expiredNow ? (
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium text-warning"><AlertCircle size={16} /> Payment gateway belum aktif</p>
                  <p className="mt-2 text-sm text-ink-2">
                    {info.mode === "simulation"
                      ? "Pesananmu sudah tersimpan dengan status Menunggu pembayaran, tetapi kunci API payment gateway (Komerce) belum diisi di server, jadi kode QRIS / Virtual Account belum bisa dibuat."
                      : `Payment gateway belum mengembalikan instruksi pembayaran${info.gatewayMessage ? `: ${info.gatewayMessage}` : "."}`}
                  </p>
                  <p className="mt-2 text-xs text-ink-3">Untuk pemilik toko: isi KOMERCE_PAYMENT_API_KEY di .env.local (lihat README).</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button onClick={createInstructions} disabled={creating} className="btn-secondary"><RefreshCw size={14} /> Coba lagi</button>
                    {info.demo && (
                      <button onClick={simulatePayment} disabled={creating} className="btn-primary">Simulasikan pembayaran (demo)</button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  {expiredNow && (
                    <p className="mb-4 rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">Batas waktu pembayaran sudah habis. Buat kode pembayaran baru di bawah.</p>
                  )}
                  <p className="text-sm text-ink-2">Metode pembayaran</p>
                  <div className="mt-2 flex items-center gap-3 rounded-sm border border-line-strong bg-subtle px-4 py-3 text-sm text-ink">
                    {method === "va" ? <Landmark size={16} /> : <QrCode size={16} />}
                    <span className="font-medium">{method === "va" ? `Virtual Account ${bank}` : "QRIS"}</span>
                    <span className="ml-auto text-xs text-ink-3">dipilih saat checkout</span>
                  </div>
                  {needPhone && (
                    <div className="mt-4">
                      <label className="label" htmlFor="pay-phone">No. WhatsApp aktif</label>
                      <input
                        id="pay-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0812 3456 7890"
                        className="input"
                      />
                      <p className="field-help">Wajib untuk membuat kode pembayaran. Disimpan ke pesanan ini.</p>
                    </div>
                  )}
                  <button onClick={createInstructions} disabled={creating || (needPhone && phone.replace(/\D/g, "").length < 10)} className="btn-primary btn-lg mt-5 w-full">
                    {creating ? "Menyiapkan…" : "Tampilkan kode pembayaran"}
                  </button>
                </div>
              )}
              {error && <p className="field-error">{error}</p>}
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
              <Link href={`/customer/orders/${encodeURIComponent(order.id)}`} className="text-ink-2 hover:text-ink">Lihat detail pesanan</Link>
              <Link href={`/customer/orders/${encodeURIComponent(order.id)}/cancel`} className="text-ink-2 hover:text-ink">Batalkan pesanan</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
