"use client";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import clsx from "clsx";
import type { GuideItem } from "@/lib/public/content";

export default function FaqList({ items }: { items: GuideItem[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-2.5">
      {items.map((f, i) => (
        <div key={f.id} className={clsx("rounded-[var(--radius-card)] border bg-surface transition", open === i ? "border-brand-hover" : "border-line")}>
          <button className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
            <span className={clsx("text-lg font-medium", open === i ? "text-brand-hover" : "text-ink")}>{f.title}</span>
            <span className={clsx("flex size-7 shrink-0 items-center justify-center rounded-lg", open === i ? "bg-brand text-white" : "bg-subtle text-ink")}>
              {open === i ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          </button>
          {open === i && <p className="mx-6 border-t border-line pt-3 pb-5 text-sm leading-6">{f.content}</p>}
        </div>
      ))}
    </div>
  );
}
