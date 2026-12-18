"use client";

import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  Briefcase,
  Building2,
  ChevronDown,
  CreditCard,
  FlaskConical,
  Headphones,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  MessageSquareText,
  Palette,
  Rocket,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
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
  canSee,
  visiblePages,
  type Viewer,
} from "./nav-items";
import { ShellPopover } from "./ShellPopover";

const pageIcons: Record<string, LucideIcon> = {
  "/app/overview": LayoutDashboard,
  "/app/analytics": BarChart3,
  "/app/revenue": TrendingUp,
  "/app/portfolio": Briefcase,
  "/app/agent": MessageSquareText,
  "/app/appearance": Palette,
  "/app/live-chat": Headphones,
  "/app/memory": BrainCircuit,
  "/app/security": ShieldBan,
  "/app/knowledge": BookOpen,
  "/app/flows": Workflow,
  "/app/conversions": ListChecks,
  "/app/improvements": Sparkles,
  "/app/experiments": FlaskConical,
  "/app/inbox": Inbox,
  "/app/conversations": MessagesSquare,
  "/app/leads": UserCheck,
  "/app/billing": CreditCard,
  "/app/plans": Sparkles,
  "/app/setup": Rocket,
  "/app/business": Building2,
  "/app/team": Users,
  "/app/privacy": ShieldCheck,
  "/app/danger-zone": AlertTriangle,
};

export const hubNavItems = [
  { href: "/app", label: "Temsilciler", icon: Bot },
  { href: "/app/account", label: "Hesap ayarları", icon: Settings },
  { href: "/app/billing", label: "Abonelik", icon: CreditCard },
  { href: "/support", label: "Yardım merkezi", icon: HelpCircle },
] as const;

export function isHubItemActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  if (href === "/app/billing") {
    return (
      pathname === "/app/billing" ||
      pathname.startsWith("/app/billing/") ||
      pathname === "/app/plans" ||
      pathname.startsWith("/app/plans/")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Shared top-level account navigation bar (Temsilciler, Hesap ayarları, Abonelik, Yardım merkezi). */
export function HubTopNav({
  highlightActive = true,
}: {
  highlightActive?: boolean;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Hesap menüsü" className="-my-1 min-w-0 py-1">
      <ul className="flex flex-wrap items-center gap-1">
        {hubNavItems.map((item) => {
          const active =
            highlightActive && isHubItemActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-night text-white"
                    : "text-body hover:bg-mist hover:text-ink",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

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
  // A section of one page is a plain link: a click opens it, no flyout.
  const single = pages.length < 2;
  return (
    <li
      ref={root}
      className="relative"
      onMouseEnter={single ? undefined : show}
      onMouseLeave={close}
      onFocus={() => {
        if (!quiet.current && !single) show();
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
        title={single ? section.label : undefined}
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
      {single ? null : (
        <div
          ref={panel}
          className={cn(
            "absolute top-0 left-[calc(100%+0.75rem)] z-40 flex w-64 flex-col transition-[opacity,translate] duration-150 before:absolute before:top-0 before:-left-3 before:h-full before:w-3",
            open
              ? "translate-x-0 opacity-100"
              : "pointer-events-none max-h-0 -translate-x-1 overflow-hidden opacity-0",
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
      )}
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

/** Icon-labelled second-level strip for every page of the active left-rail section. */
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
  if (pages.length < 2) return null;

  return (
    <nav
      aria-label={section.label}
      ref={strip}
      className="border-line border-b px-4 py-2 sm:px-8"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="text-body hidden shrink-0 text-xs font-semibold tracking-[0.08em] uppercase md:block">
          {section.label}
        </span>
        <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto max-sm:flex-wrap [scrollbar-width:thin]">
          {pages.map((page) => {
            const active = isActive(pathname, page.href);
            const Icon = pageIcons[page.href] ?? Bot;
            return (
              <li key={page.href} className="shrink-0">
                <Link
                  href={page.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "bg-cael-soft text-cael-ink"
                      : "text-body hover:bg-mist hover:text-ink",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {page.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/** Top-left menu trigger labelled with the active left-rail section name. */
export function AssistantMenu({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const section = activeSection(pathname);
  const current = activeAssistantPage(pathname);
  const SectionIcon = section?.icon ?? Bot;
  const label = section?.label ?? (current ? current.label : "Asistan");

  return (
    <ShellPopover
      id="assistant"
      label={`Asistan menüsü, şu an: ${label}`}
      className="group/assistant shrink-0"
      triggerClassName="border-line hover:border-edge flex min-h-11 items-center gap-2 rounded-full border py-1 pr-3 pl-1.5 text-sm font-semibold transition-colors"
      panelClassName="top-[calc(100%+0.5rem)] left-0"
      trigger={
        <>
          <span className="bg-night grid size-7 place-items-center rounded-full text-white">
            <SectionIcon aria-hidden="true" className="size-4" />
          </span>
          <span className="max-w-[9rem] truncate">{label}</span>
          <ChevronDown
            aria-hidden="true"
            className="text-body size-4 transition group-data-open/assistant:rotate-180"
          />
        </>
      }
    >
      <nav aria-label="Asistan sayfaları">
        <ul className="space-y-0.5">
          {assistantMenu
            .filter((page) => canSee(page, viewer))
            .map((page) => {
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
