"use client";
// RajaOngkir building blocks for checkout.
//   <DestinationPicker>  — in "Alamat pengiriman": search kelurahan/kecamatan; the chosen
//                          destination fills city/province and postal code automatically.
//   <ShippingRates>      — in "Opsi pengiriman": lists couriers + cost for that destination.
// Both talk to /api/rajaongkir (demo data when RAJAONGKIR_API_KEY is not set).

import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Loader2, MapPin, Search, Truck, X } from "lucide-react";

export type DestinationOption = {
  id: number | string;
  label?: string;
  subdistrict_name?: string;
  district_name?: string;
  city_name?: string;
  province_name?: string;
  zip_code?: string;
};

export type ShippingRateOption = {
  name: string;
  code: string;
  service: string;
  description: string;
  cost: number;
  etd: string;
};

const FALLBACK_RATES: ShippingRateOption[] = [
  { name: "JNE", code: "jne", service: "REG", description: "Layanan Reguler", cost: 12000, etd: "2-3" },
  { name: "SiCepat", code: "sicepat", service: "BEST", description: "Besok Sampai Tujuan", cost: 18000, etd: "1" },
  { name: "J&T Express", code: "jnt", service: "EZ", description: "Layanan Reguler J&T", cost: 13000, etd: "2-3" },
];

const COURIER_NAMES: Record<string, string> = { jne: "JNE", sicepat: "SiCepat", jnt: "J&T Express", pos: "POS Indonesia", tiki: "TIKI", anteraja: "AnterAja" };
const titleCase = (s?: string) => (s || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** "Kel. Cileungsi, Kec. Cileungsi, Kab. Bogor, Jawa Barat" — without the postal code. */
export function destinationArea(d: DestinationOption): string {
  const parts = [d.subdistrict_name, d.district_name, d.city_name, d.province_name].filter(Boolean).map(titleCase);
  if (parts.length) {
    const [kel, kec, ...rest] = parts;
    const out = [];
    if (kel && kec && kel !== kec) out.push(`Kel. ${kel}`, `Kec. ${kec}`);
    else if (kec || kel) out.push(`Kec. ${kec || kel}`);
    return [...out, ...rest].join(", ");
  }
  // demo / label-only results
  return titleCase((d.label || "").replace(/,?\s*\d{5}\s*$/, ""));
}

export function destinationZip(d: DestinationOption): string {
  if (d.zip_code && /^\d{5}$/.test(String(d.zip_code).trim())) return String(d.zip_code).trim();
  const m = (d.label || "").match(/(\d{5})\s*$/);
  return m ? m[1] : "";
}

/* ─────────────────────────── Destination search ─────────────────────────── */

export function DestinationPicker({
  value,
  onChange,
  invalid,
}: {
  value: DestinationOption | null;
  onChange: (d: DestinationOption | null) => void;
  invalid?: boolean;
}) {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<DestinationOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value || keyword.trim().length < 3) {
      setResults([]);
      setSearched(false);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/rajaongkir?search=${encodeURIComponent(keyword.trim())}`);
        const json = await res.json();
        setResults(Array.isArray(json?.data) ? json.data : []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
        setSearched(true);
        setOpen(true);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [keyword, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => boxRef.current && !boxRef.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (value) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-sm border border-line-strong bg-surface px-3.5 py-2.5">
        <span className="flex items-start gap-2.5 text-sm text-ink">
          <MapPin size={16} className="mt-0.5 shrink-0 text-brand" />
          <span>{destinationArea(value)}</span>
        </span>
        <button type="button" onClick={() => { onChange(null); setKeyword(""); }} className="shrink-0 text-xs font-medium text-brand hover:underline">
          Ubah
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={boxRef}>
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
      <input
        type="text"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        placeholder="Ketik kelurahan atau kecamatan, mis. Cileungsi"
        aria-invalid={invalid || undefined}
        aria-autocomplete="list"
        className={clsx("input pr-9 pl-10", invalid && "input-error")}
      />
      {loading ? (
        <Loader2 size={15} className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-brand" />
      ) : keyword ? (
        <button type="button" aria-label="Hapus" onClick={() => setKeyword("")} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-3 hover:text-ink">
          <X size={15} />
        </button>
      ) : null}

      {open && searched && keyword.trim().length >= 3 && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-md">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-ink-3">Tidak ditemukan. Coba nama kecamatan lain.</li>
          ) : (
            results.map((item) => (
              <li key={String(item.id)}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-sm px-3 py-2.5 text-left text-sm text-ink hover:bg-subtle"
                >
                  <span>{destinationArea(item)}</span>
                  {destinationZip(item) && <span className="num shrink-0 text-xs text-ink-3">{destinationZip(item)}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/* ───────────────────────────── Courier list ───────────────────────────── */

export function ShippingRates({
  destination,
  totalItems,
  selectShippingAction,
}: {
  destination: DestinationOption | null;
  totalItems: number;
  selectShippingAction: (rate: ShippingRateOption | null) => void;
}) {
  const [rates, setRates] = useState<ShippingRateOption[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const weight = Math.max(150, totalItems * 150);
  const destId = destination ? String(destination.id) : "";

  useEffect(() => {
    if (!destId) {
      setRates([]);
      setSelectedKey("");
      setNote(null);
      selectShippingAction(null);
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      setNote(null);
      try {
        const res = await fetch("/api/rajaongkir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destination: destId, weight, courier: "jne:sicepat:jnt" }),
        });
        const json = await res.json();
        if (!active) return;
        const list: ShippingRateOption[] = Array.isArray(json?.data) ? json.data : [];
        const final = list.length ? list : FALLBACK_RATES;
        if (!res.ok || !list.length) setNote(json?.error || "Tarif RajaOngkir belum tersedia, menampilkan tarif taksiran.");
        setRates(final);
        setSelectedKey(`${final[0].code}-${final[0].service}`);
        selectShippingAction(final[0]);
      } catch {
        if (!active) return;
        setNote("Tidak bisa terhubung ke RajaOngkir, menampilkan tarif taksiran.");
        setRates(FALLBACK_RATES);
        setSelectedKey(`${FALLBACK_RATES[0].code}-${FALLBACK_RATES[0].service}`);
        selectShippingAction(FALLBACK_RATES[0]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [destId, weight, selectShippingAction]);

  if (!destination) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-5 text-sm text-ink-3">
        <Truck size={18} className="shrink-0" />
        Pilih kelurahan / kecamatan tujuan di bagian Alamat pengiriman untuk melihat pilihan kurir dan ongkirnya.
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span>Dari Studio Jakarta Selatan ke {titleCase(destination.city_name) || "alamatmu"}</span>
        <span className="num">Berat {weight} gr</span>
      </p>
      {loading ? (
        <div className="flex items-center gap-2 py-3 text-sm text-ink-2">
          <Loader2 size={15} className="animate-spin text-brand" /> Menghitung ongkir…
        </div>
      ) : (
        <div role="radiogroup" aria-label="Pilihan kurir" className="space-y-2">
          {rates.map((rate) => {
            const key = `${rate.code}-${rate.service}`;
            const on = selectedKey === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setSelectedKey(key);
                  selectShippingAction(rate);
                }}
                className={clsx("flex w-full items-center justify-between gap-3 rounded-sm border px-4 py-3 text-left transition-colors", on ? "border-brand bg-brand-soft" : "border-line-strong hover:border-ink-3")}
              >
                <span className="flex items-center gap-3">
                  <span className={clsx("flex size-4 shrink-0 items-center justify-center rounded-full border", on ? "border-brand bg-brand text-white" : "border-line-strong")}>
                    {on && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-ink">
                      {COURIER_NAMES[rate.code?.toLowerCase()] || rate.name || rate.code?.toUpperCase()} {rate.service}
                    </span>
                    <span className="block text-xs text-ink-3">
                      {rate.description} · {rate.etd ? `${String(rate.etd).replace(/\s*(hari|day)s?$/i, "")} hari` : "1–3 hari"}
                    </span>
                  </span>
                </span>
                <span className="num shrink-0 text-sm font-medium text-ink">Rp {Number(rate.cost || 0).toLocaleString("id-ID")}</span>
              </button>
            );
          })}
        </div>
      )}
      {note && <p className="mt-3 text-xs text-warning">{note}</p>}
    </div>
  );
}

/** Legacy all-in-one component (search + rates), kept for compatibility. */
export function ShippingEstimator({ totalItems, selectShippingAction }: { totalItems: number; selectShippingAction: (rate: ShippingRateOption | null) => void }) {
  const [dest, setDest] = useState<DestinationOption | null>(null);
  return (
    <div className="space-y-4">
      <DestinationPicker value={dest} onChange={setDest} />
      <ShippingRates destination={dest} totalItems={totalItems} selectShippingAction={selectShippingAction} />
    </div>
  );
}

export default ShippingEstimator;
