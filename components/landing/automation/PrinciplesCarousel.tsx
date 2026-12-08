"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

export interface Principle {
  title: string;
  label: string;
  text: string;
}

function Quote() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 24"
      className="h-5 w-7 text-[#14161a]"
      fill="currentColor"
    >
      <path d="M0 24V14C0 6 4 1.5 12 0l1.5 3C9 4.5 7 7.5 7 11h6v13H0Zm19 0V14c0-8 4-12.5 12-14l1 3c-4.5 1.5-6.5 4.5-6.5 8H32v13H19Z" />
    </svg>
  );
}

/**
 * Cards in the shape of a review row, holding the product's own rules: no
 * quote here is from a customer. Arrows scroll the row a card at a time.
 */
export function PrinciplesCarousel({ items }: { items: Principle[] }) {
  const rowRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    setEdges({
      start: row.scrollLeft <= 2,
      end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const step = (direction: 1 | -1) => {
    const row = rowRef.current;
    const card = row?.querySelector("li");
    if (!row || !card) return;
    row.scrollBy({
      left: direction * (card.getBoundingClientRect().width + 12),
      behavior: "smooth",
    });
  };

  return (
    <div>
      <ul
        ref={rowRef}
        onScroll={measure}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-px pt-2 pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, index) => {
          const nameFirst = index % 2 === 0;
          const name = (
            <div>
              <p className="text-[0.875rem] font-semibold">{item.title}</p>
              <p className="text-[0.75rem] text-[#8a8e95]">{item.label}</p>
            </div>
          );
          return (
            <li
              key={item.title}
              className="flex min-h-[19rem] w-[82%] shrink-0 snap-start flex-col justify-between rounded-[1.25rem] bg-white p-5 shadow-[0_24px_48px_-32px_rgb(16_18_20/0.45)] ring-1 ring-black/[0.05] sm:w-[calc((100%-0.75rem)/2)] lg:w-[calc((100%-2.25rem)/4)]"
            >
              {nameFirst ? (
                <>
                  {name}
                  <div>
                    <Quote />
                    <p className="mt-4 text-[0.9375rem] leading-relaxed text-[#3d4148]">
                      {item.text}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <Quote />
                    <p className="mt-4 text-[0.9375rem] leading-relaxed text-[#3d4148]">
                      {item.text}
                    </p>
                  </div>
                  {name}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex justify-center gap-3">
        <button
          type="button"
          aria-label="Önceki kart"
          disabled={edges.start}
          onClick={() => step(-1)}
          className={cn(
            "grid size-11 place-items-center rounded-full transition-colors",
            edges.start
              ? "cursor-not-allowed bg-[#ececee] text-[#a3a6ac]"
              : "bg-[#14161a] text-white hover:bg-[#2a2d33]",
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Sonraki kart"
          disabled={edges.end}
          onClick={() => step(1)}
          className={cn(
            "grid size-11 place-items-center rounded-full transition-colors",
            edges.end
              ? "cursor-not-allowed bg-[#ececee] text-[#a3a6ac]"
              : "bg-[#14161a] text-white hover:bg-[#2a2d33]",
          )}
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
