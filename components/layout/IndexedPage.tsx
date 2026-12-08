import type { ReactNode } from "react";

import { FeaturesToc } from "@/components/features/FeaturesToc";
import { PageIntro, sectionTitle } from "@/components/landing/automation/Kit";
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
  return <PageIntro title={title} description={description} />;
}

export function IndexedPageLayout({
  items,
  children,
}: {
  items: IndexedPageItem[];
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-[70rem] grid-cols-[minmax(0,1fr)] gap-10 px-5 pt-12 pb-16 sm:px-8 sm:pt-16 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-14 lg:pb-24">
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
        first ? "pt-0 sm:pt-0 lg:pt-0" : "border-t border-[#ececee]",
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
      <h2 id={`${id}-title`} className={cn(sectionTitle, "max-w-[18ch]")}>
        {title}
      </h2>
      {description ? (
        <p className="mt-4 max-w-[36rem] text-[0.9375rem] leading-relaxed text-[#5d6168]">
          {description}
        </p>
      ) : null}
    </>
  );
}
