// Official Levana Studio Mini Pashmina specification — the single source for every page
// (product page, cards, cart, checkout, orders, invoice, Style AI answers, FAQ).

export const PRODUCT_SPEC = {
  size: "155 × 60 cm",
  sizeCompact: "155×60 cm",
  widthCm: 60,
  material: "Modal Viscose (100% viscose) by AirTechnology",
  materialShort: "Modal Viscose",
  gsm: "65–70",
  finishing: "Double Stitch",
} as const;

/** Rows for the "Spesifikasi Produk" table. */
export const SPEC_ROWS: Array<[string, string]> = [
  ["Ukuran", PRODUCT_SPEC.size],
  ["Material", PRODUCT_SPEC.material],
  ["GSM", PRODUCT_SPEC.gsm],
  ["Finishing", PRODUCT_SPEC.finishing],
];
