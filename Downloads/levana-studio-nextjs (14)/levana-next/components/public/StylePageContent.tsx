"use client";

import React, { useEffect } from "react";
import StyleAI from "@/components/public/StyleAI";
import { Breadcrumb } from "@/components/public/ui";

export default function StylePageContent() {
  // support links like "/style#style-ai"
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="pb-16">
      <section className="py-10">
        <div className="container-page">
          <Breadcrumb home={false} className="text-2xs" items={[{ label: "Beranda", href: "/" }, { label: "Inspirasi Gaya" }]} />
          <div className="mt-6 max-w-2xl">
            <p className="eyebrow">Inspirasi Gaya • Levana Style AI</p>
            <h1 className="mt-3 text-5xl leading-tight">Satu Helai, Banyak Cerita Gaya</h1>
            <p className="mt-4 text-lg leading-7">
              Konsultasikan gayamu dengan Levana Style AI — temukan cara pakai mini pashmina dan shade yang paling cocok dengan wajah, warna kulit, dan aktivitas harianmu.
            </p>
          </div>
        </div>
      </section>
      <div className="container-page">
        <StyleAI />
      </div>
    </div>
  );
}
