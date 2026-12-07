import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/komercePayment";
import { clientIp, rateLimited } from "@/lib/server/rateLimit";

// GET /api/tracking?code=LS-2026-K7Q2XM  (or a courier tracking number)
// Public lookup with an EXACT match only and a minimal, privacy-safe response.

const mask = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0]}${"*".repeat(Math.max(1, Math.min(w.length - 1, 4)))}`)
    .join(" ");

export async function GET(req: Request) {
  if (rateLimited(`track:${clientIp(req)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi sebentar lagi." }, { status: 429 });
  }
  const raw = new URL(req.url).searchParams.get("code") || "";
  const q = raw.trim().replace(/^#/, "").toUpperCase();
  // order codes & resi only contain letters, digits and dashes — anything else is rejected
  if (!/^[A-Z0-9-]{5,40}$/.test(q)) return NextResponse.json({ found: false });

  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ found: false });
  const cols = "order_code, status, payment_status, courier, courier_name, tracking_number, tracking_code, customer_name";
  const lookups = [
    db.from("orders").select(cols).eq("order_code", `#${q}`).limit(1),
    db.from("orders").select(cols).eq("order_code", q).limit(1),
    db.from("orders").select(cols).eq("tracking_number", q).limit(1),
    db.from("orders").select(cols).eq("tracking_code", q).limit(1),
  ];
  for (const query of lookups) {
    const { data } = await query;
    const row = data?.[0];
    if (row) {
      return NextResponse.json({
        found: true,
        order_code: String(row.order_code || q),
        status: String(row.status || "pending"),
        payment_status: String(row.payment_status || "pending"),
        courier: row.courier || row.courier_name || null,
        tracking_number: row.tracking_number || row.tracking_code || null,
        customer_name: row.customer_name ? mask(String(row.customer_name)) : null,
      });
    }
  }
  return NextResponse.json({ found: false });
}
