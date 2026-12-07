"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

import {
  activeSection,
  isActive,
  navSections,
  visiblePages,
  type Viewer,
} from "./nav-items";

/** Four section icons; each label shows on hover and focus. */
export function RailNav() {
  const current = activeSection(usePathname());
  return (
    <nav aria-label="Çalışma alanı">
      <ul className="flex flex-col items-center gap-2">
        {navSections.map((section) => {
          const active = section === current;
          const Icon = section.icon;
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
              <span
                aria-hidden="true"
                className="bg-night pointer-events-none absolute top-1/2 left-[calc(100%+0.75rem)] z-30 -translate-x-1 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition duration-150 group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100"
              >
                {section.label}
              </span>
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
