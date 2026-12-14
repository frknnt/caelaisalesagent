import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, Inbox } from "lucide-react";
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
  eyebrow,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  eyebrow?: ReactNode;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-7">
      <div className="flex max-w-2xl items-start gap-4">
        {Icon ? (
          <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-cael-soft text-cael-ink sm:grid">
            <Icon aria-hidden="true" className="size-6" />
          </span>
        ) : null}
        <div>
          {eyebrow ? (
            <div className="mb-1 text-sm text-body">{eyebrow}</div>
          ) : null}
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-ink sm:text-[2rem]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 text-body">{description}</p>
          ) : null}
        </div>
      </div>
      {children}
    </header>
  );
}

type Tone = "cael" | "violet" | "mint" | "amber" | "cyan" | "rose";

const softTones: Record<Tone, string> = {
  cael: "bg-cael-soft text-cael-ink",
  violet: "bg-violet-soft text-violet-ink",
  mint: "bg-mint-soft text-mint-ink",
  amber: "bg-amber-soft text-amber-ink",
  cyan: "bg-cyan-soft text-cyan-ink",
  rose: "bg-rose-soft text-rose-ink",
};
const avatarTones: Tone[] = ["cael", "violet", "mint", "amber", "cyan"];

/** Initials on a soft colour picked from the name, stable across renders. */
export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "md" | "lg";
}) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toLocaleUpperCase("tr"))
      .join("") || "?";
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const tone = avatarTones[hash % avatarTones.length] ?? "cael";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold",
        size === "lg" ? "size-14 text-lg" : "size-10 text-sm",
        softTones[tone],
      )}
    >
      {initials}
    </span>
  );
}

/** One headline number. The whole tile links when `href` is set. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "cael",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "grid size-10 place-items-center rounded-xl",
            softTones[tone],
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        {href ? (
          <ArrowUpRight
            aria-hidden="true"
            className="size-4 text-body transition group-hover:text-ink"
          />
        ) : null}
      </span>
      <span className="mt-4 block font-display text-[1.75rem] leading-none sm:mt-5 sm:text-[2rem] font-semibold tracking-tight text-ink tabular-nums">
        {value}
      </span>
      <span className="mt-2 block text-sm font-medium text-ink">{label}</span>
      {hint ? (
        <span className="mt-0.5 block text-sm text-body">{hint}</span>
      ) : null}
    </>
  );
  const frame =
    "group block rounded-[1.375rem] border border-line bg-paper p-4 shadow-card sm:p-5";
  return href ? (
    <Link
      href={href}
      className={cn(frame, "focus-ring transition hover:border-edge")}
    >
      {body}
    </Link>
  ) : (
    <div className={frame}>{body}</div>
  );
}

/**
 * Share of a maximum. Decorative: the numbers are always printed next to it.
 * `limit` turns amber from 85 % and rose at the limit; `plain` compares
 * activity and stays blue.
 */
export function Meter({
  value,
  max,
  tone = "limit",
  className,
}: {
  value: number;
  max: number | null;
  tone?: "limit" | "plain";
  className?: string;
}) {
  const ratio = max && max > 0 ? Math.min(1, value / max) : null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block h-1.5 w-full overflow-hidden rounded-full bg-fog",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full",
          ratio === null
            ? "bg-haze"
            : tone === "plain"
              ? "bg-cael"
              : ratio >= 1
                ? "bg-rose-ink"
                : ratio >= 0.85
                  ? "bg-amber"
                  : "bg-cael",
        )}
        style={{
          width: ratio === null ? "100%" : `${Math.max(3, ratio * 100)}%`,
        }}
      />
    </span>
  );
}

/** Numbered card section, matching the customer overview. */
export function SectionCard({
  index,
  title,
  aside,
  children,
  className,
}: {
  index?: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = `section-${title.toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşıöç]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "rounded-[1.625rem] border border-line bg-paper p-5 sm:p-6",
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id={id}
          className="flex items-baseline gap-2.5 text-lg font-semibold tracking-tight text-ink"
        >
          {index ? (
            <span className="font-mono text-xs font-medium text-body">
              {index}
            </span>
          ) : null}
          {title}
        </h2>
        {aside ? <div className="text-sm text-body">{aside}</div> : null}
      </div>
      {children}
    </section>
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
      <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-mist text-body">
        <Inbox aria-hidden="true" className="size-5" />
      </span>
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
      className={cn(
        "rounded-[1.625rem] border border-line bg-paper p-5 sm:p-6",
        className,
      )}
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
    <div className="overflow-x-auto rounded-[1.375rem] border border-line bg-paper">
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
