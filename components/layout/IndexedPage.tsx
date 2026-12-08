import type { ReactNode } from "react";

import { FeaturesToc } from "@/components/features/FeaturesToc";
import { cn } from "@/lib/cn";

export interface IndexedPageItem {
  id: string;
  nav: string;
}

export function IndexedPageHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mx-auto max-w-[86rem] px-6 pt-12 pb-10 sm:px-10 sm:pt-16 lg:px-12 lg:pt-20 lg:pb-14">
      <h1 className="text-[clamp(2.5rem,1.8rem+2.6vw,4rem)] leading-none font-medium tracking-[-0.04em]">
        {title}
      </h1>
      <p className="text-body mt-6 max-w-[46rem] text-[1.0625rem] leading-relaxed sm:text-lg">
        {description}
      </p>
    </header>
  );
}

export function IndexedPageLayout({
  items,
  children,
}: {
  items: IndexedPageItem[];
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-[86rem] grid-cols-[minmax(0,1fr)] gap-10 px-6 pb-16 sm:px-10 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-16 lg:px-12 lg:pb-24">
      <aside>
        <FeaturesToc items={items} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function IndexedPageSection({
  id,
  first = false,
  children,
  className,
}: {
  id: string;
  first?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "scroll-mt-28 py-14 sm:py-16 lg:scroll-mt-32 lg:py-20",
        first ? "pt-0 sm:pt-0 lg:pt-0" : "border-t border-[#e4e5e8]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function IndexedPageIntro({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description?: string;
}) {
  return (
    <>
      <h2
        id={`${id}-title`}
        className="max-w-[18ch] text-[clamp(1.75rem,1.4rem+1.2vw,2.375rem)] leading-[1.12] font-medium tracking-[-0.03em]"
      >
        {title}
      </h2>
      {description ? (
        <p className="text-body mt-5 max-w-[36rem] text-[1.0625rem] leading-relaxed">
          {description}
        </p>
      ) : null}
    </>
  );
}
