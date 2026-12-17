"use client";

import {
  ArrowRight,
  BookOpen,
  Headset,
  Palette,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import type { HelpCategory, HelpIconKey } from "@/data/help-center";
import { cn } from "@/lib/cn";

const icons: Record<HelpIconKey, LucideIcon> = {
  rocket: Rocket,
  palette: Palette,
  book: BookOpen,
  sparkles: Sparkles,
  headset: Headset,
  shield: ShieldCheck,
};

function normalize(value: string) {
  return value.toLocaleLowerCase("tr-TR").trim();
}

export function HelpCenterDirectory({
  categories,
}: {
  categories: HelpCategory[];
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("all");

  const filtered = useMemo(() => {
    const term = normalize(query);
    return categories
      .filter((category) => selectedId === "all" || category.id === selectedId)
      .map((category) => {
        if (!term) return category;
        const categoryMatches =
          normalize(category.title).includes(term) ||
          normalize(category.description).includes(term);
        const matchingGuides = category.guides.filter(
          (guide) =>
            normalize(guide.title).includes(term) ||
            normalize(guide.summary).includes(term) ||
            normalize(guide.intro).includes(term) ||
            guide.sections.some(
              (section) =>
                normalize(section.heading).includes(term) ||
                normalize(section.body).includes(term),
            ),
        );
        if (categoryMatches) return category;
        if (matchingGuides.length > 0) {
          return { ...category, guides: matchingGuides };
        }
        return null;
      })
      .filter((item): item is HelpCategory => item !== null);
  }, [categories, query, selectedId]);

  const totalGuides = filtered.reduce(
    (sum, category) => sum + category.guides.length,
    0,
  );

  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-2xl">
        <label htmlFor="help-search" className="sr-only">
          Yardım merkezinde ara
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="text-body pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
          />
          <input
            id="help-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kurulum, bilgi kaynağı, canlı sohbet, 2FA veya ekip ara..."
            className="border-line bg-paper focus-ring w-full rounded-full border py-3.5 pr-12 pl-12 text-sm shadow-xs sm:text-base"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Aramayı temizle"
              className="text-body hover:text-ink focus-ring absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Yardım kategorileri"
          className="mt-4 flex flex-wrap justify-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedId === "all"}
            onClick={() => setSelectedId("all")}
            className={cn(
              "focus-ring min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors",
              selectedId === "all"
                ? "bg-night text-white"
                : "bg-mist text-body hover:text-ink",
            )}
          >
            Tümü
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={selectedId === category.id}
              onClick={() => setSelectedId(category.id)}
              className={cn(
                "focus-ring min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors",
                selectedId === category.id
                  ? "bg-night text-white"
                  : "bg-mist text-body hover:text-ink",
              )}
            >
              {category.title}
            </button>
          ))}
        </div>
      </div>

      {query ? (
        <p role="status" className="text-body text-center text-sm">
          “{query}” için {totalGuides} rehber bulundu.
        </p>
      ) : null}

      {filtered.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((category) => {
            const Icon = icons[category.icon];
            return (
              <section
                key={category.id}
                aria-labelledby={`help-cat-${category.id}`}
                className="border-line bg-paper flex flex-col rounded-[1.5rem] border p-6 transition-colors hover:border-[#b8bcc4]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-mist text-ink grid size-11 shrink-0 place-items-center rounded-2xl"
                  >
                    <Icon className="size-5" strokeWidth={1.8} />
                  </span>
                  <span className="bg-mist text-body rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                    {category.guides.length} rehber
                  </span>
                </div>

                <h2
                  id={`help-cat-${category.id}`}
                  className="font-display mt-5 text-xl font-semibold tracking-tight"
                >
                  {category.title}
                </h2>
                <p className="text-body mt-1.5 text-sm leading-relaxed">
                  {category.description}
                </p>

                <ul className="divide-line mt-5 flex-1 divide-y border-t border-line pt-2">
                  {category.guides.map((guide) => (
                    <li key={guide.slug}>
                      <Link
                        href={`/support/${guide.slug}`}
                        className="group focus-ring -mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-sm font-medium transition-colors hover:bg-mist"
                      >
                        <span className="min-w-0">
                          <span className="block truncate group-hover:text-ink">
                            {guide.title}
                          </span>
                          <span className="text-body block truncate text-xs font-normal">
                            {guide.summary}
                          </span>
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="text-body size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="border-line bg-mist/60 mx-auto max-w-lg rounded-[1.5rem] border p-8 text-center">
          <p className="font-semibold">Eşleşen rehber bulunamadı</p>
          <p className="text-body mt-1.5 text-sm">
            Farklı bir anahtar kelime deneyin veya destek ekibimize yazın.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedId("all");
              }}
              className="border-line bg-paper hover:border-edge focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold"
            >
              Filtreyi sıfırla
            </button>
            <Link
              href="/contact?topic=support"
              className="bg-ink focus-ring inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
            >
              Destek talebi aç
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
