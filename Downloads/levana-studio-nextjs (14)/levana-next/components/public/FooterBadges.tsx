// Payment-method and courier badges for the footer.
//
// Official brand logos live in public/images/logos/ (trimmed, 96 px tall PNG).
// An item without `logo` falls back to a text badge with its name.
import React from "react";

type Badge = { name: string; logo?: string };

export const PAYMENT_BADGES: Badge[] = [
  { name: "QRIS", logo: "/images/logos/qris.png" },
  { name: "BCA", logo: "/images/logos/bca.png" },
  { name: "Mandiri", logo: "/images/logos/mandiri.png" },
  { name: "BNI", logo: "/images/logos/bni.png" },
  { name: "BRI", logo: "/images/logos/bri.png" },
  { name: "Permata Bank", logo: "/images/logos/permata.png" },
];

export const COURIER_BADGES: Badge[] = [
  { name: "JNE", logo: "/images/logos/jne.png" },
  { name: "SiCepat", logo: "/images/logos/sicepat.png" },
  { name: "J&T Express", logo: "/images/logos/jnt.png" },
];

export function BadgeGrid({ items, label }: { items: Badge[]; label: string }) {
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label={label}>
      {items.map((b) => (
        <li
          key={b.name}
          title={b.name}
          className="flex h-11 items-center justify-center rounded-md border border-line bg-white px-2.5"
        >
          {b.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.logo} alt={b.name} loading="lazy" className="max-h-6 w-auto max-w-full object-contain" />
          ) : (
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap text-ink-2">{b.name}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
