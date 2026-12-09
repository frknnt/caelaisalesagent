"use client";

import { Bot, ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/cn";

import { useDismiss, useShellMenu } from "./menu-state";
import {
  activeAssistantPage,
  activeSection,
  assistantMenu,
  isActive,
  navSections,
  type NavPage,
  type NavSection,
  visiblePages,
  type Viewer,
} from "./nav-items";
import { ShellPopover } from "./ShellPopover";

/** Four section icons; their ChatLab-style flyouts expose every page. */
export function RailNav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const current = activeSection(pathname);
  return (
    <nav aria-label="Çalışma alanı">
      <ul className="flex flex-col items-center gap-2">
        {navSections.map((section) => (
          <RailSection
            key={section.label}
            section={section}
            pages={visiblePages(section, viewer)}
            active={section === current}
            pathname={pathname}
          />
        ))}
      </ul>
    </nav>
  );
}

/**
 * Hover or focus opens a section flyout; leaving it, Escape, an outside
 * press, a page change or opening another shell menu closes it.
 */
function RailSection({
  section,
  pages,
  active,
  pathname,
}: {
  section: NavSection;
  pages: NavPage[];
  active: boolean;
  pathname: string;
}) {
  const { open, show, close } = useShellMenu(`rail-${section.label}`);
  const root = useRef<HTMLLIElement>(null);
  const icon = useRef<HTMLAnchorElement>(null);
  // Returning focus to the icon must not reopen the flyout it just closed.
  const quiet = useRef(false);
  const refocus = useCallback(() => {
    quiet.current = true;
    icon.current?.focus();
    quiet.current = false;
  }, []);
  useDismiss(open, root, close, refocus);
  // Keep a long page list inside the viewport: start level with the icon,
  // move up only as far as needed, and scroll inside when it is still taller.
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const flyout = panel.current;
    const item = root.current;
    if (!open || !flyout || !item) return;
    const gap = 12;
    const room = window.innerHeight - gap * 2;
    flyout.style.maxHeight = `${room}px`;
    const top = item.getBoundingClientRect().top;
    const overflow = top + flyout.offsetHeight - (window.innerHeight - gap);
    flyout.style.top = `${-Math.min(Math.max(overflow, 0), top - gap)}px`;
  }, [open]);
  const Icon = section.icon;
  return (
    <li
      ref={root}
      className="relative"
      onMouseEnter={show}
      onMouseLeave={close}
      onFocus={() => {
        if (!quiet.current) show();
      }}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null))
          close();
      }}
    >
      <Link
        ref={icon}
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
      <div
        ref={panel}
        className={cn(
          "absolute top-0 left-[calc(100%+0.75rem)] z-40 flex w-64 flex-col transition-[opacity,translate] duration-150 before:absolute before:top-0 before:-left-3 before:h-full before:w-3",
          open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-1 opacity-0",
        )}
      >
        <div className="border-line bg-paper shadow-float min-h-0 overflow-y-auto overscroll-contain rounded-2xl border p-2 text-ink">
          <p className="px-3 pt-2 pb-1 text-sm font-semibold text-body">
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
                    onClick={() => {
                      close();
                      refocus();
                    }}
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
}

/** The same four sections as labelled chips for narrow screens. */
export function MobileNav() {
  const current = activeSection(usePathname());
  return (
    <nav aria-label="Çalışma alanı">
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {navSections.map((section) => {
          const active = section === current;
          const Icon = section.icon;
          return (
            <li key={section.label}>
              <Link
                href={section.pages[0]?.href ?? "/app"}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-2xl px-2 text-sm font-medium transition-colors",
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
  const strip = useRef<HTMLElement>(null);
  // The active tab may sit past the visible edge of a long section.
  useEffect(() => {
    strip.current
      ?.querySelector<HTMLElement>("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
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
      ref={strip}
      className="-my-2 min-w-0 [scrollbar-width:none] overflow-x-auto py-2 [&::-webkit-scrollbar]:hidden"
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
  const current = activeAssistantPage(usePathname());
  return (
    <ShellPopover
      id="assistant"
      label={`Asistan menüsü${current ? `, şu an: ${current.label}` : ""}`}
      className="group/assistant shrink-0"
      triggerClassName="border-line hover:border-edge flex min-h-11 items-center gap-2 rounded-full border py-1 pr-3 pl-1.5 text-sm font-semibold transition-colors"
      panelClassName="top-[calc(100%+0.5rem)] left-0"
      trigger={
        <>
          <span className="bg-night grid size-7 place-items-center rounded-full text-white">
            <Bot aria-hidden="true" className="size-4" />
          </span>
          <span className="max-w-[9rem] truncate">
            {current ? current.label : "Asistan"}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="text-body size-4 transition group-data-open/assistant:rotate-180"
          />
        </>
      }
    >
      <nav aria-label="Asistan sayfaları">
        <ul className="space-y-0.5">
          {assistantMenu.map((page) => {
            const active = current?.href === page.href;
            return (
              <li key={page.href}>
                <Link
                  href={page.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring flex min-h-11 items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors",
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
    </ShellPopover>
  );
}
