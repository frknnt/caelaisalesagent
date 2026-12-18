"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/brand/Logo";
import { cn } from "@/lib/cn";

import {
  AssistantMenu,
  HubTopNav,
  MobileNav,
  RailNav,
  SectionTabs,
} from "./AppNav";
import type { Viewer } from "./nav-items";

function isHubPath(pathname: string) {
  return (
    pathname === "/app" ||
    pathname === "/app/account" ||
    pathname.startsWith("/app/account/") ||
    pathname === "/app/billing" ||
    pathname.startsWith("/app/billing/") ||
    pathname === "/app/plans" ||
    pathname.startsWith("/app/plans/")
  );
}

/**
 * Two-stage shell:
 * - Account-level routes (`/app`, `/app/account`, `/app/billing`, `/app/plans`)
 *   use the clean hub top bar without the bot workspace rail or sub-menus.
 * - Selecting a chatbot opens `/app/overview?site=...` (or any bot page),
 *   where the full dark rail, top hub links and icon-labelled section strip appear.
 */
export function ShellFrame({
  children,
  viewer,
  userMenuRail,
  userMenuBar,
}: {
  children: ReactNode;
  viewer: Viewer;
  userMenuRail: ReactNode;
  userMenuBar: ReactNode;
}) {
  const pathname = usePathname();

  if (isHubPath(pathname)) {
    return (
      <div
        data-app-shell
        data-shell-mode="hub"
        className="bg-mist min-h-dvh p-2.5 sm:p-3"
      >
        <header className="border-line bg-paper shadow-card mx-auto flex max-w-[100rem] flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border px-4 py-2.5 sm:px-6">
          <Link
            href="/app"
            aria-label="Cael, temsilciler"
            className="focus-ring inline-flex min-h-11 items-center gap-2.5 rounded-xl"
          >
            <LogoMark tone="light" className="size-9" />
            <span className="font-display text-lg font-semibold tracking-tight">
              Cael
            </span>
          </Link>

          <HubTopNav highlightActive />

          {userMenuBar ? (
            <div className="shrink-0">{userMenuBar}</div>
          ) : (
            <span aria-hidden="true" />
          )}
        </header>

        <div className="mx-auto mt-3 w-full max-w-[100rem] pb-10">
          {children}
        </div>
      </div>
    );
  }

  const lockViewport = pathname.startsWith("/app/inbox");

  return (
    <div
      data-app-shell
      data-shell-mode="workspace"
      className={cn(
        "bg-mist min-h-dvh p-2.5 sm:p-3 lg:flex lg:items-start lg:gap-3",
        lockViewport && "lg:h-dvh lg:overflow-hidden",
      )}
    >
      <aside
        aria-label="Temsilci menüsü"
        className="bg-night relative z-30 hidden w-[4.5rem] shrink-0 flex-col items-center rounded-[1.75rem] py-4 lg:sticky lg:top-3 lg:flex lg:min-h-[calc(100dvh-1.5rem)]"
      >
        <Link
          href="/app"
          aria-label="Cael, temsilcilerim"
          className="mb-8 grid size-11 place-items-center rounded-xl"
        >
          <LogoMark tone="dark" className="size-10" />
        </Link>
        <RailNav viewer={viewer} />
        {userMenuRail ? (
          <div className="mt-auto pt-4">{userMenuRail}</div>
        ) : null}
      </aside>

      <div className="bg-night mb-2.5 rounded-[1.5rem] p-3 lg:hidden">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Link
            href="/app"
            aria-label="Cael, temsilcilerim"
            className="grid size-11 place-items-center rounded-xl"
          >
            <LogoMark tone="dark" className="size-9" />
          </Link>
          {userMenuBar}
        </div>
        <MobileNav />
      </div>

      <div
        className={cn(
          "border-line bg-paper shadow-card min-w-0 flex-1 rounded-[1.75rem] border lg:min-h-[calc(100dvh-1.5rem)]",
          lockViewport &&
            "flex flex-col lg:h-[calc(100dvh-1.5rem)] lg:overflow-hidden",
        )}
      >
        <div className="border-line flex min-h-16 shrink-0 items-center justify-between gap-4 border-b px-5 sm:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:flex-nowrap">
            <AssistantMenu viewer={viewer} />
            <div className="min-w-0">
              <HubTopNav highlightActive={false} />
            </div>
          </div>
        </div>
        <div className="shrink-0">
          <SectionTabs viewer={viewer} />
        </div>
        <div className={lockViewport ? "flex min-h-0 flex-1 flex-col" : "pb-6"}>
          {children}
        </div>
      </div>
    </div>
  );
}
