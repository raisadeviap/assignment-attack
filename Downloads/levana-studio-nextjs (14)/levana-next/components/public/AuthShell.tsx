"use client";
import React from "react";
import clsx from "clsx";
import { Breadcrumb } from "@/components/public/ui";

export function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function Divider({ text }: { text: string }) {
  return (
    <div className="relative my-6 flex items-center">
      <div className="h-px flex-1 bg-line" />
      <span className="px-3 text-2xs font-semibold tracking-caps text-ink-3 uppercase">{text}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}

export function AuthShell({ crumb, children, eyebrow, topBar }: { crumb: string; children: React.ReactNode; eyebrow?: string; topBar?: boolean }) {
  return (
    <div className="relative overflow-hidden">
      <div className="container-page relative py-6">
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: crumb }]} className="tracking-caps normal-case" />
        <div className="flex flex-col items-center py-8">
          {eyebrow && <span className="pill mb-[-1px] rounded-b-none bg-subtle text-2xs">{eyebrow}</span>}
          <div className={clsx("w-full max-w-[448px] rounded-sm border border-line bg-surface px-6 py-10 shadow-sm sm:px-10", topBar && "border-t-4 border-t-brand-dark")}>{children}</div>
        </div>
      </div>
    </div>
  );
}
