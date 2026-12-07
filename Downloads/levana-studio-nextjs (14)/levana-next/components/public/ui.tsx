"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Eye, EyeOff, Loader2 } from "lucide-react";
import clsx from "clsx";

/** Breadcrumb — sentence case, quiet; always starts at Beranda; the current page is not a link. */
export function Breadcrumb({ items, className }: { items: { label: string; href?: string }[]; home?: boolean; className?: string }) {
  const list = items[0]?.label === "Beranda" ? items : [{ label: "Beranda", href: "/" }, ...items];
  return (
    <nav aria-label="Breadcrumb" className={clsx("flex flex-wrap items-center gap-1.5 text-sm text-ink-3", className)}>
      {list.map((it, i) => {
        const last = i === list.length - 1;
        return (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} className="text-line-strong" aria-hidden="true" />}
            {it.href && !last ? (
              <Link href={it.href} className="transition-colors hover:text-ink">{it.label}</Link>
            ) : (
              <span className={last ? "text-ink" : ""} aria-current={last ? "page" : undefined}>{it.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function Spinner({ className = "", size = 20 }: { className?: string; size?: number }) {
  return <Loader2 size={size} className={clsx("animate-spin text-brand", className)} />;
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner size={28} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon?: React.ElementType; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      {Icon && (
        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-subtle text-brand-hover">
          <Icon size={24} />
        </div>
      )}
      <h3 className="text-xl">{title}</h3>
      {text && <p className="mt-2 max-w-sm text-sm">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

type FieldProps = {
  label?: string;
  error?: string;
  hint?: string;
  right?: React.ReactNode;
  icon?: React.ElementType;
  className?: string;
  children?: React.ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, error, hint, right, icon: Icon, className, children, ...inputProps }: FieldProps) {
  const id = inputProps.id || inputProps.name;
  return (
    <div className={className}>
      {(label || right) && (
        <div className="mb-1.5 flex items-center justify-between">
          {label && <label className="label mb-0" htmlFor={id}>{label}</label>}
          {right}
        </div>
      )}
      <div className="relative">
        {Icon && <Icon size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-2" />}
        {children || <input id={id} className={clsx("input", Icon && "pl-11", error && "input-error")} {...inputProps} />}
      </div>
      {error ? <p className="field-error">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-3">{hint}</p> : null}
    </div>
  );
}

export function PasswordField({ label, error, icon: Icon, right, ...props }: FieldProps) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} right={right}>
      {Icon && <Icon size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-2" />}
      <input id={props.name} {...props} type={show ? "text" : "password"} className={clsx("input pr-12", Icon && "pl-11", error && "input-error")} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-3 -translate-y-1/2 p-1 text-ink-2 hover:text-brand-hover"
        aria-label={show ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </Field>
  );
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
