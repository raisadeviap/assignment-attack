// Levana Studio social media links (used in the footer and the contact card).
import React from "react";
import clsx from "clsx";

export const SOCIALS = [
  { name: "Instagram", handle: "@levanastudio.co", href: "https://www.instagram.com/levanastudio.co/" },
  { name: "TikTok", handle: "Levana Studio", href: "https://tr.ee/hIJhIViBM2" },
] as const;

export function InstagramIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TikTokIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M16.6 3c.4 2.1 1.9 3.7 4 3.9v3.2a7.5 7.5 0 0 1-4-1.2v6.4a6 6 0 1 1-6-6c.3 0 .7 0 1 .1v3.3a2.8 2.8 0 1 0 1.8 2.6V3h3.2Z" />
    </svg>
  );
}

const ICONS = { Instagram: InstagramIcon, TikTok: TikTokIcon };

/** Round icon buttons that open Levana's social media in a new tab. */
export default function SocialLinks({ className, variant = "plain" }: { className?: string; variant?: "plain" | "solid" }) {
  return (
    <div className={clsx("flex items-center gap-2", className)}>
      {SOCIALS.map((s) => {
        const Icon = ICONS[s.name];
        return (
          <a
            key={s.name}
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Levana Studio di ${s.name} (tab baru)`}
            title={`${s.name} · ${s.handle}`}
            className={clsx(
              "flex size-10 items-center justify-center rounded-full transition",
              variant === "solid"
                ? "bg-brand text-white hover:bg-brand-hover"
                : "border border-line-strong text-ink-2 hover:border-brand hover:text-brand",
            )}
          >
            <Icon />
          </a>
        );
      })}
    </div>
  );
}
