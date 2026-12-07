import { NextRequest, NextResponse } from "next/server";
import { quoteShipping, sanitizeCouriers } from "@/lib/server/shipping";

// Dipanggil oleh components/ShippingEstimator.tsx
//   GET  /api/rajaongkir?search=bekasi        -> cari kota/kecamatan tujuan
//   POST /api/rajaongkir {destination, weight, courier} -> hitung ongkir
//
// Mode:
// - Ada RAJAONGKIR_API_KEY (+ RAJAONGKIR_ORIGIN_ID untuk hitung tarif): memanggil
//   API RajaOngkir (Komerce).
// - Tanpa key: mode DEMO (daftar kota contoh + tarif taksiran) supaya checkout
//   tetap bisa dicoba tanpa akun RajaOngkir.

const BASE_URL =
  process.env.RAJAONGKIR_BASE_URL || "https://rajaongkir.komerce.id/api/v1";

// Demo data (no API key): same shape as RajaOngkir's destination search,
// including zip_code so checkout can fill the postal code automatically.
const DEMO_DESTINATIONS = (
  [
    ["CILEUNGSI", "CILEUNGSI", "BOGOR", "JAWA BARAT", "16820"],
    ["CILEUNGSI KIDUL", "CILEUNGSI", "BOGOR", "JAWA BARAT", "16820"],
    ["BOJONG MENTENG", "RAWALUMBU", "BEKASI", "JAWA BARAT", "17117"],
    ["MARGAHAYU", "BEKASI TIMUR", "BEKASI", "JAWA BARAT", "17113"],
    ["KAYURINGIN JAYA", "BEKASI SELATAN", "BEKASI", "JAWA BARAT", "17144"],
    ["SENAYAN", "KEBAYORAN BARU", "JAKARTA SELATAN", "DKI JAKARTA", "12190"],
    ["PANCORAN", "PANCORAN", "JAKARTA SELATAN", "DKI JAKARTA", "12780"],
    ["MENTENG", "MENTENG", "JAKARTA PUSAT", "DKI JAKARTA", "10310"],
    ["KELAPA GADING BARAT", "KELAPA GADING", "JAKARTA UTARA", "DKI JAKARTA", "14240"],
    ["BEJI", "BEJI", "DEPOK", "JAWA BARAT", "16421"],
    ["KUKUSAN", "BEJI", "DEPOK", "JAWA BARAT", "16425"],
    ["PABATON", "BOGOR TENGAH", "BOGOR", "JAWA BARAT", "16121"],
    ["LENGKONG GUDANG", "SERPONG", "TANGERANG SELATAN", "BANTEN", "15321"],
    ["DAGO", "COBLONG", "BANDUNG", "JAWA BARAT", "40135"],
    ["AIRLANGGA", "GUBENG", "SURABAYA", "JAWA TIMUR", "60286"],
    ["CATURTUNGGAL", "DEPOK", "SLEMAN", "DI YOGYAKARTA", "55281"],
  ] as const
).map(([sub, dist, city, prov, zip], i) => ({
  id: `demo-${i + 1}`,
  label: `${sub}, ${dist}, ${city}, ${prov}, ${zip}`,
  subdistrict_name: sub,
  district_name: dist,
  city_name: city,
  province_name: prov,
  zip_code: zip,
}));


export async function GET(req: NextRequest) {
  const search = (req.nextUrl.searchParams.get("search") || "").trim().slice(0, 60);
  if (search.length < 3) return NextResponse.json({ data: [] });

  const apiKey = process.env.RAJAONGKIR_API_KEY;

  if (!apiKey) {
    const q = search.toLowerCase();
    const data = DEMO_DESTINATIONS.filter((d) =>
      d.label.toLowerCase().includes(q)
    ).slice(0, 8);
    return NextResponse.json({ mode: "demo", data });
  }

  try {
    const res = await fetch(
      `${BASE_URL}/destination/domestic-destination?search=${encodeURIComponent(
        search
      )}&limit=10&offset=0`,
      { headers: { key: apiKey }, cache: "no-store" }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: json?.meta?.message || "Gagal mencari tujuan", data: [] },
        { status: 502 }
      );
    }
    return NextResponse.json({
      data: Array.isArray(json?.data) ? json.data : [],
    });
  } catch {
    return NextResponse.json(
      { error: "Tidak bisa terhubung ke RajaOngkir", data: [] },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const destination = String(body.destination ?? "").trim();
  if (!destination) return NextResponse.json({ error: "destination wajib diisi", data: [] }, { status: 400 });
  const q = await quoteShipping(destination, Number(body.weight || 0), sanitizeCouriers(body.courier));
  if (!q.ok) return NextResponse.json({ error: q.error, data: [] }, { status: 502 });
  return NextResponse.json(q.mode === "demo" ? { mode: "demo", data: q.data } : { data: q.data });
}
