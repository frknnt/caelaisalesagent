import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Width and gutters of every marketing page, the home page included. */
export const siteContainer = "mx-auto w-full max-w-[70rem] px-5 sm:px-8";

/** Section title size shared by the home page and the inner pages. */
export const sectionTitle =
  "text-[clamp(1.75rem,1.3rem+1.5vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance";

/** Rounded pill with a chevron, the site's one button style. */
export function PillLink({
  href,
  children,
  tone = "dark",
  className,
}: {
  href: string;
  children: ReactNode;
  tone?: "dark" | "light" | "lime";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-11 items-center gap-2 rounded-full py-1.5 pr-4 pl-5 text-[0.9375rem] font-medium whitespace-nowrap transition-colors",
        tone === "dark" && "bg-[#14161a] text-white hover:bg-[#2a2d33]",
        tone === "light" &&
          "bg-white text-[#14161a] ring-1 ring-black/[0.08] hover:bg-[#f4f4f5]",
        tone === "lime" && "bg-[#d4f36b] text-[#14161a] hover:bg-[#c8ea5a]",
        className,
      )}
    >
      {children}
      <ChevronRight
        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

export function SplitHeading({
  title,
  text,
  id,
}: {
  title: string;
  text: string;
  id?: string;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <h2 id={id} className={cn(sectionTitle, "max-w-[16ch]")}>
        {title}
      </h2>
      <p className="max-w-[24rem] text-[0.9375rem] leading-relaxed text-[#5d6168]">
        {text}
      </p>
    </div>
  );
}

export function CenterHeading({
  title,
  text,
  id,
}: {
  title: string;
  text: string;
  id?: string;
}) {
  return (
    <div className="mx-auto max-w-[34rem] text-center">
      <h2 id={id} className={sectionTitle}>
        {title}
      </h2>
      <p className="mt-3 text-[0.9375rem] leading-relaxed text-[#5d6168]">
        {text}
      </p>
    </div>
  );
}

/**
 * Inner-page intro in the home hero's look: gray grid that runs up under the
 * floating header, a centred title, one sentence and optional actions.
 */
export function PageIntro({
  title,
  description,
  children,
  id = "page-title",
}: {
  title: string;
  description: string;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <header
      data-header-overlay
      className="relative -mt-[4.75rem] overflow-hidden bg-[#f3f3f4] pt-[8.5rem] pb-14 sm:-mt-20 sm:pt-[9.5rem] sm:pb-16"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(#e6e6e8_1px,transparent_1px),linear-gradient(90deg,#e6e6e8_1px,transparent_1px)] [background-size:88px_88px] [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]"
      />
      <div className={cn(siteContainer, "relative text-center")}>
        <h1
          id={id}
          className="mx-auto max-w-[20ch] animate-[rise_1s_var(--ease-out-soft)_0.1s_both] text-[clamp(2.25rem,1.3rem+3vw,3.75rem)] leading-[1.08] font-medium tracking-[-0.035em] text-balance text-[#14161a]"
        >
          {title}
        </h1>
        <p className="mx-auto mt-5 max-w-[38rem] animate-[rise_1s_var(--ease-out-soft)_0.2s_both] text-[0.9375rem] leading-relaxed text-[#5d6168] sm:text-base">
          {description}
        </p>
        {children ? (
          <div className="mt-7 flex animate-[rise_1s_var(--ease-out-soft)_0.3s_both] flex-wrap items-center justify-center gap-3">
            {children}
          </div>
        ) : null}
      </div>
    </header>
  );
}
