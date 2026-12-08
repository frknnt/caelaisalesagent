import Link from "next/link";
import type { ReactNode } from "react";

import { PillLink } from "@/components/landing/automation/Kit";
import { cn } from "@/lib/cn";

export type Tone = "light" | "dark" | "plain";

const blockTone: Record<Tone, string> = {
  light: "bg-[#f6f6f7] text-[#14161a]",
  dark: "bg-[#14161a] text-white",
  plain: "bg-transparent text-[#14161a]",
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
      className={cn(
        "px-5 sm:px-8",
        tone !== "plain" && "my-6 sm:my-8",
        className,
      )}
    >
      <div
        className={cn(
          "relative isolate mx-auto max-w-[66rem] overflow-hidden",
          tone === "plain"
            ? "py-14 sm:py-16 lg:py-20"
            : "-mx-0 rounded-[1.5rem] px-6 py-14 sm:px-10 sm:py-16 lg:px-14 lg:py-20",
          blockTone[tone],
          innerClassName,
        )}
      >
        {tone === "dark" ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[radial-gradient(40rem_26rem_at_85%_115%,rgb(212_243_107/0.28)_0%,transparent_60%)]"
          />
        ) : null}
        {children}
      </div>
    </section>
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
        "max-w-[18ch] text-[clamp(1.75rem,1.3rem+1.5vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Title on the left, supporting text on the right. */
export function BlockHeader({
  title,
  description,
  id,
  tone = "light",
  children,
}: {
  title: string;
  description?: string;
  id?: string | undefined;
  tone?: Tone;
  children?: ReactNode;
}) {
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr] md:items-end md:gap-16">
        <BlockTitle id={id}>{title}</BlockTitle>
        {description || children ? (
          <div>
            {description ? (
              <p
                className={cn(
                  "max-w-[24rem] text-[0.9375rem] leading-relaxed md:ml-auto",
                  tone === "dark" ? "text-white/70" : "text-[#5d6168]",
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
  light:
    "bg-white text-[#14161a] shadow-[0_24px_48px_-32px_rgb(16_18_20/0.35)] ring-1 ring-black/[0.05]",
  dark: "bg-white/[0.06] text-white ring-1 ring-white/10",
  plain: "border-t border-[#ececee] pt-6 text-[#14161a]",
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
        tone !== "plain" && "rounded-[1.25rem] p-6 sm:p-7",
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
        "inline-flex min-h-6 items-center rounded-full px-2.5 text-[0.75rem] font-medium tabular-nums",
        tone === "dark"
          ? "bg-white/10 text-white/70"
          : "bg-[#f1f1f3] text-[#5d6168]",
      )}
    >
      {String(value).padStart(2, "0")}
    </span>
  );
}

/** Primary call to action: the site's rounded pill with a chevron. */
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
  return (
    <PillLink
      href={href}
      tone={tone === "dark" ? "dark" : "light"}
      {...(className ? { className } : {})}
    >
      {children}
    </PillLink>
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
        "inline-flex min-h-11 items-center text-[0.9375rem] font-medium underline decoration-1 underline-offset-[6px] transition-colors",
        tone === "dark"
          ? "text-white/80 decoration-white/30 hover:text-white hover:decoration-white"
          : "text-[#14161a] decoration-[#14161a]/30 hover:decoration-[#14161a]",
      )}
    >
      {children}
    </Link>
  );
}
