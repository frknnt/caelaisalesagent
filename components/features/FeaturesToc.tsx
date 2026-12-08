"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

interface TocItem {
  id: string;
  nav: string;
}

/** "Bu sayfada" list: sticky on desktop, a scrolling chip row on mobile. */
export function FeaturesToc({ items }: { items: TocItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");

  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((node): node is HTMLElement => node !== null);
    if (sections.length === 0) return;

    const pick = () => {
      // The last section whose top has passed the reading line is the current one.
      const line = window.innerHeight * 0.35;
      let current = sections[0]?.id ?? "";
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= line) current = section.id;
      }
      setActiveId(current);
    };

    pick();
    window.addEventListener("scroll", pick, { passive: true });
    window.addEventListener("resize", pick);
    return () => {
      window.removeEventListener("scroll", pick);
      window.removeEventListener("resize", pick);
    };
  }, [items]);

  return (
    <nav aria-label="Bu sayfada" className="lg:sticky lg:top-32">
      <p className="text-sm text-[#5f636b]">Bu sayfada</p>

      <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:mt-4 lg:flex-col lg:gap-0 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "flex min-h-10 items-center rounded-full border px-4 text-[0.9375rem] whitespace-nowrap transition-colors",
                  "lg:min-h-9 lg:rounded-none lg:border-0 lg:border-l-2 lg:px-0 lg:pl-4",
                  active
                    ? "border-[#141517] bg-[#141517] text-white lg:bg-transparent lg:font-medium lg:text-[#141517]"
                    : "border-[#d5d7db] text-[#3c3f46] hover:text-[#141517] lg:border-[#e4e5e8] lg:text-[#5f636b]",
                )}
              >
                {item.nav}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
