import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Eyebrow } from "@/components/spartan/Spartan";

interface PageHeroProps {
  before: string;
  /** Kept for older call sites; the plain intro shows no icon. */
  icon?: LucideIcon;
  after?: string;
  eyebrow?: string;
  description: string;
  children?: ReactNode;
}

/** Plain page intro: label, large title and a short description. */
export function PageHero({
  before,
  after,
  eyebrow,
  description,
  children,
}: PageHeroProps) {
  return (
    <header className="mx-auto max-w-[86rem] px-6 pt-10 pb-14 sm:px-10 sm:pt-14 sm:pb-20 lg:px-16 xl:px-20">
      <Eyebrow className="animate-[rise_0.8s_var(--ease-out-soft)_both]">
        {eyebrow ?? "Cael AI Sales Agent"}
      </Eyebrow>
      <div className="mt-12 grid gap-8 lg:mt-16 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16">
        <h1
          id="page-title"
          className="max-w-[16ch] animate-[rise_0.9s_var(--ease-out-soft)_0.1s_both] text-[clamp(2.75rem,1.6rem+4.4vw,5.5rem)] leading-[1] font-medium tracking-[-0.05em] text-balance text-[#141517]"
        >
          {after ? `${before} ${after}` : before}
        </h1>
        <div className="animate-[rise_0.9s_var(--ease-out-soft)_0.22s_both]">
          <p className="text-body max-w-[30rem] text-[1.0625rem] leading-relaxed sm:text-lg">
            {description}
          </p>
          {children ? (
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
