import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const numberFormat = new Intl.NumberFormat("tr-TR");

export const formatDate = (value: string | null | undefined) =>
  value ? dateFormat.format(new Date(value)) : "—";
export const formatDateTime = (value: string | null | undefined) =>
  value ? dateTimeFormat.format(new Date(value)) : "—";
export const formatNumber = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "Sınırsız"
    : numberFormat.format(value);

export function AdminHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {description ? <p className="mt-1.5 text-body">{description}</p> : null}
      </div>
      {children}
    </header>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "success" | "error" | "info";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "mb-5 rounded-xl px-4 py-3 text-sm",
        tone === "success" && "bg-mint-soft text-mint-ink",
        tone === "error" && "bg-rose-soft text-rose-ink",
        tone === "info" && "bg-cael-soft text-cael-ink",
      )}
    >
      {children}
    </p>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-edge px-6 py-10 text-center">
      <p className="font-medium text-ink">{title}</p>
      {children ? <p className="mt-1 text-sm text-body">{children}</p> : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  const id = `panel-${title.toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşıöç]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={cn("rounded-2xl border border-line bg-paper p-5", className)}
    >
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      {description ? (
        <p className="mt-1 text-sm text-body">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Horizontally scrollable table wrapper; the caption names the table. */
export function DataTable({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
      <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export const th =
  "border-b border-line bg-mist px-4 py-3 font-medium text-body";
export const td = "border-b border-line px-4 py-3 align-top text-ink";

export const fieldClass =
  "focus-ring min-h-11 w-full rounded-xl border border-edge bg-paper px-3 py-2 text-sm text-ink";
export const labelClass = "mb-1.5 block text-sm font-medium text-ink";
