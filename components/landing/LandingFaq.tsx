"use client";

import { ChevronsRight, Plus } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Reveal } from "@/components/motion/Reveal";
import { faqCopy, homeFaqTr } from "@/data/home-tr";
import { cn } from "@/lib/cn";
import type { FaqItem } from "@/types/content";

interface LandingFaqProps {
  items?: FaqItem[];
  title?: string;
  description?: string;
  cta?: string;
  ctaHref?: string;
  defaultOpen?: string;
}

export function LandingFaq({
  items = homeFaqTr,
  title = faqCopy.title,
  description = faqCopy.description,
  cta = faqCopy.cta,
  ctaHref = "/support",
  defaultOpen,
}: LandingFaqProps = {}) {
  const [open, setOpen] = useState<string | null>(
    defaultOpen ?? items[0]?.id ?? null,
  );
  const baseId = useId();

  return (
    <section aria-labelledby="faq-title" className="px-5 sm:px-8">
      <div className="mx-auto grid max-w-[66rem] gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div className="flex flex-col">
          <p className="max-w-sm text-[0.9375rem] leading-relaxed text-[#5d6168]">
            {description}
          </p>
          <div className="mt-8 lg:mt-auto">
            <h2
              id="faq-title"
              className="max-w-[16ch] text-[clamp(1.75rem,1.3rem+1.5vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em]"
            >
              {title}
            </h2>
            <Link
              href={ctaHref}
              className="group bg-ink text-paper mt-10 inline-flex min-h-16 items-center gap-5 rounded-2xl py-2 pr-8 pl-2 text-lg font-medium transition-[translate] duration-300 hover:-translate-y-0.5"
            >
              <span className="text-ink inline-flex size-12 items-center justify-center rounded-xl bg-white transition-transform duration-500 group-hover:rotate-180">
                <ChevronsRight className="size-5" aria-hidden="true" />
              </span>
              {cta}
            </Link>
          </div>
        </div>

        <Reveal>
          <ul className="space-y-2.5">
            {items.map((item) => {
              const isOpen = open === item.id;
              const buttonId = `${baseId}-${item.id}-button`;
              const panelId = `${baseId}-${item.id}-panel`;
              return (
                <li
                  key={item.id}
                  className={cn(
                    "rounded-2xl bg-[#18191c] text-white transition-[background-color,box-shadow] duration-300",
                    isOpen
                      ? "shadow-[0_20px_40px_-24px_rgb(0_0_0/0.7)]"
                      : "hover:bg-[#232428]",
                  )}
                >
                  <h3 className="m-0 font-sans text-base tracking-normal">
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? null : item.id)}
                      className="flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl px-6 py-4 text-left leading-snug font-medium"
                    >
                      {item.question}
                      <Plus
                        aria-hidden="true"
                        className={cn(
                          "size-5 shrink-0 transition-transform duration-300 ease-(--ease-out-soft)",
                          isOpen && "rotate-45",
                        )}
                      />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    inert={!isOpen}
                    className={cn(
                      "grid transition-[grid-template-rows,opacity] duration-400 ease-(--ease-out-soft)",
                      isOpen
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0",
                    )}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-[40rem] px-6 pb-6 text-[0.9375rem] leading-relaxed text-white/72">
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
