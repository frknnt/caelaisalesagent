import { ChevronsRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type Tone = "light" | "dark" | "plain";

const blockTone: Record<Tone, string> = {
  light: "bg-[#f0f0f1] text-[#141517]",
  dark: "bg-[#141517] text-white",
  plain: "bg-transparent text-[#141517]",
};

interface BlockProps {
  children: ReactNode;
  tone?: Tone;
  labelledBy?: string;
  label?: string;
  className?: string;
  innerClassName?: string;
}

/** Page section. Plain sections sit on the page; dark ones are rounded accent blocks. */
export function Block({
  children,
  tone = "plain",
  labelledBy,
  label,
  className,
  innerClassName,
}: BlockProps) {
  return (
    <section
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cn("mt-2 px-2 sm:mt-3 sm:px-3", className)}
    >
      <div
        className={cn(
          "relative isolate mx-auto max-w-[86rem] overflow-hidden rounded-[1.75rem] px-6 sm:rounded-[2rem] sm:px-10 lg:px-16 xl:px-20",
          tone === "plain"
            ? "py-14 sm:py-16 lg:py-20"
            : "py-16 sm:py-20 lg:py-24",
          blockTone[tone],
          innerClassName,
        )}
      >
        {tone === "dark" ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[radial-gradient(56rem_34rem_at_80%_110%,#34363b_0%,#1b1c1f_50%,#141517_100%)]"
          />
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** Switch, rule and mono label used above section titles. */
export function Eyebrow({
  children,
  tone = "light",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 px-0.5",
          dark ? "border-white" : "border-[#141517]",
        )}
      >
        <span
          className={cn(
            "size-2.5 rounded-full",
            dark ? "bg-white" : "bg-[#141517]",
          )}
        />
      </span>
      <span
        aria-hidden="true"
        className={cn("h-px flex-1", dark ? "bg-white/15" : "bg-[#cfd1d6]")}
      />
      <p
        className={cn(
          "font-mono text-xs tracking-[0.08em] uppercase",
          dark ? "text-white/70" : "text-[#3c3f46]",
        )}
      >
        {children}
      </p>
    </div>
  );
}

export function BlockTitle({
  children,
  id,
  className,
  as: Tag = "h2",
}: {
  children: ReactNode;
  id?: string | undefined;
  className?: string;
  as?: "h1" | "h2";
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "max-w-[18ch] text-[clamp(2rem,1.3rem+2.4vw,3.5rem)] leading-[1.06] font-medium tracking-[-0.04em] text-balance",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Title on the left, supporting text on the right. */
export function BlockHeader({
  eyebrow,
  title,
  description,
  id,
  tone = "light",
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  id?: string | undefined;
  tone?: Tone;
  children?: ReactNode;
}) {
  return (
    <div>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <div className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
        <BlockTitle id={id}>{title}</BlockTitle>
        {description || children ? (
          <div>
            {description ? (
              <p
                className={cn(
                  "max-w-[32rem] text-[1.0625rem] leading-relaxed",
                  tone === "dark" ? "text-white/70" : "text-body",
                )}
              >
                {description}
              </p>
            ) : null}
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const tileTone: Record<Tone, string> = {
  light: "bg-white text-[#141517]",
  dark: "bg-white/[0.06] text-white ring-1 ring-white/10",
  plain: "border-t border-[#d5d7db] pt-6 text-[#141517]",
};

export function Tile({
  children,
  tone = "plain",
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  as?: "div" | "article" | "li";
}) {
  return (
    <Tag
      className={cn(
        "relative transition-[translate,background-color] duration-300",
        tone !== "plain" && "rounded-[1.25rem] p-7 sm:p-8",
        tileTone[tone],
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Two-digit mono index shown on tiles. */
export function Index({
  value,
  tone = "light",
}: {
  value: number;
  tone?: Tone;
}) {
  return (
    <span
      className={cn(
        "font-mono text-xs tracking-[0.08em]",
        tone === "dark" ? "text-white/50" : "text-[#7b7f87]",
      )}
    >
      {String(value).padStart(2, "0")}
    </span>
  );
}

/** Primary call to action with the square chevron. */
export function ChevronLink({
  href,
  children,
  tone = "dark",
  className,
}: {
  href: string;
  children: ReactNode;
  tone?: "dark" | "light";
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-14 items-center gap-4 rounded-2xl py-1.5 pr-7 pl-1.5 text-base font-medium whitespace-nowrap transition-[translate] duration-300 hover:-translate-y-0.5",
        dark ? "bg-[#141517] text-white" : "bg-white text-[#141517]",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-xl transition-transform duration-500 group-hover:rotate-180",
          dark ? "bg-white text-[#141517]" : "bg-[#141517] text-white",
        )}
      >
        <ChevronsRight className="size-5" aria-hidden="true" />
      </span>
      {children}
    </Link>
  );
}

export function TextLink({
  href,
  children,
  tone = "light",
}: {
  href: string;
  children: ReactNode;
  tone?: Tone;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-12 items-center text-base font-medium underline decoration-1 underline-offset-[6px] transition-colors",
        tone === "dark"
          ? "text-white/80 decoration-white/30 hover:text-white hover:decoration-white"
          : "text-[#141517] decoration-[#141517]/30 hover:decoration-[#141517]",
      )}
    >
      {children}
    </Link>
  );
}
