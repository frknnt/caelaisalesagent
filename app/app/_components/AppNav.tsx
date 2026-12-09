"use client";

import { Bot, ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

import { cn } from "@/lib/cn";

import {
  activeAssistantPage,
  activeSection,
  assistantMenu,
  isActive,
  navSections,
  visiblePages,
  type Viewer,
} from "./nav-items";

/** Four section icons; their ChatLab-style flyouts expose every page. */
export function RailNav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const current = activeSection(pathname);
  return (
    <nav aria-label="Çalışma alanı">
      <ul className="flex flex-col items-center gap-2">
        {navSections.map((section) => {
          const active = section === current;
          const Icon = section.icon;
          const pages = visiblePages(section, viewer);
          return (
            <li key={section.label} className="group relative">
              <Link
                href={section.pages[0]?.href ?? "/app"}
                aria-label={section.label}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "grid size-11 place-items-center rounded-2xl transition-colors duration-200 focus-visible:outline-offset-2",
                  active
                    ? "bg-cael text-white shadow-[0_6px_16px_-6px_rgb(9_62_254/0.8)]"
                    : "text-white/55 hover:bg-white/8 hover:text-white",
                )}
              >
                <Icon aria-hidden="true" className="size-5" />
              </Link>
              <div className="pointer-events-none absolute top-1/2 left-[calc(100%+0.75rem)] z-40 w-64 -translate-x-1 -translate-y-1/2 opacity-0 transition duration-150 before:absolute before:top-0 before:-left-3 before:h-full before:w-3 group-focus-within:pointer-events-auto group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100">
                <div className="border-line bg-paper shadow-float rounded-2xl border p-2 text-ink">
                  <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.08em] text-body uppercase">
                    {section.label}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {pages.map((page) => {
                      const pageActive = isActive(pathname, page.href);
                      return (
                        <li key={page.href}>
                          <Link
                            href={page.href}
                            aria-current={pageActive ? "page" : undefined}
                            className={cn(
                              "focus-ring flex min-h-11 items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors",
                              pageActive
                                ? "bg-night text-white"
                                : "hover:bg-mist text-ink",
                            )}
                          >
                            {page.label}
                            {pageActive ? (
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-cael"
                              />
                            ) : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same four sections as labelled chips for narrow screens. */
export function MobileNav() {
  const current = activeSection(usePathname());
  return (
    <nav aria-label="Çalışma alanı">
      <ul className="grid grid-cols-4 gap-1.5">
        {navSections.map((section) => {
          const active = section === current;
          const Icon = section.icon;
          return (
            <li key={section.label}>
              <Link
                href={section.pages[0]?.href ?? "/app"}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[0.75rem] font-medium transition-colors",
                  active
                    ? "bg-cael text-white"
                    : "bg-white/8 text-white/70 hover:text-white",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Segmented tabs for the pages inside the current section. */
export function SectionTabs({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const section = activeSection(pathname);
  if (!section) return null;
  const pages = visiblePages(section, viewer);
  if (pages.length < 2)
    return (
      <span className="truncate text-sm font-semibold">{section.label}</span>
    );
  return (
    <nav
      aria-label={section.label}
      className="-my-2 min-w-0 overflow-x-auto py-2"
    >
      <ul className="bg-mist flex w-max gap-0.5 rounded-full p-1">
        {pages.map((page) => {
          const active = isActive(pathname, page.href);
          return (
            <li key={page.href}>
              <Link
                href={page.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "bg-night text-white" : "text-body hover:text-ink",
                )}
              >
                {page.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** ChatLab's "Asistan ▾" menu: every assistant page in one list, same order. */
export function AssistantMenu() {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const current = activeAssistantPage(pathname);
  return (
    <details ref={menu} className="group/assistant relative shrink-0">
      <summary
        aria-label={`Asistan menüsü${current ? `, şu an: ${current.label}` : ""}`}
        className="border-line hover:border-edge flex min-h-10 list-none items-center gap-2 rounded-full border py-1 pr-3 pl-1.5 text-sm font-semibold transition-colors [&::-webkit-details-marker]:hidden"
      >
        <span className="bg-night grid size-7 place-items-center rounded-full text-white">
          <Bot aria-hidden="true" className="size-4" />
        </span>
        <span className="max-w-[9rem] truncate">
          {current ? current.label : "Asistan"}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="text-body size-4 transition group-open/assistant:rotate-180"
        />
      </summary>
      <nav
        aria-label="Asistan sayfaları"
        className="border-line bg-paper shadow-float absolute top-[calc(100%+0.5rem)] left-0 z-40 w-64 rounded-2xl border p-2"
      >
        <ul className="space-y-0.5">
          {assistantMenu.map((page) => {
            const active = current?.href === page.href;
            return (
              <li key={page.href}>
                <Link
                  href={page.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => menu.current?.removeAttribute("open")}
                  className={cn(
                    "focus-ring flex min-h-10 items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors",
                    active ? "bg-night text-white" : "hover:bg-mist text-ink",
                  )}
                >
                  {page.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </details>
  );
}
