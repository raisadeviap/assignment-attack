"use client";
// Shared layout for the plain-language policy pages (privacy & terms).
import React from "react";
import { SOCIALS } from "@/components/public/SocialLinks";
import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";

export type LegalSection = { title: string; body: React.ReactNode };

export default function LegalPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: LegalSection[] }) {
  return (
    <PublicLayout>
      <div className="container-page pt-6 pb-20">
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: title }]} />
        <article className="mx-auto mt-8 max-w-2xl">
          <p className="eyebrow">Levana Studio</p>
          <h1 className="mt-3 text-4xl sm:text-5xl">{title}</h1>
          <p className="mt-4 text-base leading-7">{intro}</p>
          <p className="mt-2 text-xs text-ink-3">Terakhir diperbarui: {updated}</p>
          <ol className="mt-10 space-y-8">
            {sections.map((s, i) => (
              <li key={s.title}>
                <h2 className="flex items-baseline gap-3 font-sans text-lg font-semibold text-ink">
                  <span className="num text-sm text-brand-hover">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className="mt-2 space-y-2 pl-8 text-sm leading-7 text-ink-2 [&_li]:ml-4 [&_li]:list-disc">{s.body}</div>
              </li>
            ))}
          </ol>
          <p className="mt-12 rounded-xl bg-subtle px-5 py-4 text-sm leading-6">
            Ada pertanyaan? Kirim DM ke{" "}
            <a href={SOCIALS[0].href} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-hover underline-offset-4 hover:underline">Instagram {SOCIALS[0].handle}</a>{" "}
            atau{" "}
            <a href={SOCIALS[1].href} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-hover underline-offset-4 hover:underline">TikTok Levana Studio</a>.
          </p>
        </article>
      </div>
    </PublicLayout>
  );
}
