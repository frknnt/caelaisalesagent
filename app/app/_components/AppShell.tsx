import { Check, ChevronDown, LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/brand/Logo";
import { logout, switchOrganization } from "@/lib/auth/actions";
import type { MembershipContext } from "@/lib/auth/guard";
import { cn } from "@/lib/cn";

import { AssistantMenu, MobileNav, RailNav, SectionTabs } from "./AppNav";

export type ShellUser = { name: string; email: string | null };

export function initials(value: string) {
  const parts = value
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr"))
    .join("");
  return letters || "C";
}

function Avatar({ label, className }: { label: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full text-[0.8125rem] font-semibold",
        className,
      )}
    >
      {initials(label)}
    </span>
  );
}

function UserMenu({
  user,
  placement,
}: {
  user: ShellUser;
  placement: "rail" | "bar";
}) {
  return (
    <details className="group/menu relative">
      <summary
        aria-label={`${user.name} hesap menüsü`}
        className="list-none rounded-full [&::-webkit-details-marker]:hidden"
      >
        <Avatar
          label={user.name}
          className="bg-cael-soft text-cael-ink ring-2 ring-white/10 transition group-open/menu:ring-white/40"
        />
      </summary>
      <div
        className={cn(
          "border-line bg-paper shadow-float absolute z-40 w-64 rounded-2xl border p-2",
          placement === "rail"
            ? "bottom-0 left-[calc(100%+0.75rem)]"
            : "top-[calc(100%+0.5rem)] right-0",
        )}
      >
        <div className="px-3 py-2.5">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          {user.email ? (
            <p className="text-body truncate text-[0.8125rem]">{user.email}</p>
          ) : null}
        </div>
        <form action={logout} className="border-line mt-1 border-t pt-1">
          <button
            type="submit"
            className="hover:bg-mist flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Çıkış yap
          </button>
        </form>
      </div>
    </details>
  );
}

function OrganizationPill({
  active,
  memberships,
}: {
  active: MembershipContext | null;
  memberships: MembershipContext[];
}) {
  if (!active) return null;
  const label = (
    <>
      <Avatar
        label={active.organization_name}
        className="bg-mist text-ink size-8 text-xs"
      />
      <span className="sr-only text-sm font-semibold sm:not-sr-only sm:max-w-[11rem] sm:truncate">
        {active.organization_name}
      </span>
    </>
  );
  if (memberships.length < 2)
    return (
      <div className="border-line flex items-center gap-2.5 rounded-full border p-1 sm:pr-4">
        {label}
      </div>
    );
  return (
    <details className="group/org relative">
      <summary
        aria-label="Çalışma alanını değiştir"
        className="border-line hover:border-edge flex list-none items-center gap-2.5 rounded-full border py-1 pr-3 pl-1 transition-colors [&::-webkit-details-marker]:hidden"
      >
        {label}
        <ChevronDown
          aria-hidden="true"
          className="text-body size-4 transition group-open/org:rotate-180"
        />
      </summary>
      <ul className="border-line bg-paper shadow-float absolute top-[calc(100%+0.5rem)] right-0 z-40 w-64 rounded-2xl border p-2">
        {memberships.map((membership) => (
          <li key={membership.organization_id}>
            <form action={switchOrganization}>
              <input
                type="hidden"
                name="organizationId"
                value={membership.organization_id}
              />
              <button
                type="submit"
                className="hover:bg-mist flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm"
              >
                <span className="truncate">{membership.organization_name}</span>
                {membership.organization_id === active.organization_id ? (
                  <Check aria-hidden="true" className="text-cael size-4" />
                ) : null}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function AppShell({
  children,
  user,
  active,
  memberships,
  isAgency,
}: {
  children: ReactNode;
  isAgency: boolean;
  user: ShellUser | null;
  active: MembershipContext | null;
  memberships: MembershipContext[];
}) {
  const isAdmin = active?.role === "owner" || active?.role === "admin";
  return (
    <div
      data-app-shell
      className="bg-mist min-h-dvh p-2.5 sm:p-3 lg:flex lg:items-start lg:gap-3"
    >
      <aside className="bg-night hidden w-[4.5rem] shrink-0 flex-col items-center rounded-[1.75rem] py-4 lg:sticky lg:top-3 lg:flex lg:min-h-[calc(100dvh-1.5rem)]">
        <Link
          href="/app"
          aria-label="Cael, genel bakış"
          className="mb-8 rounded-xl"
        >
          <LogoMark tone="dark" className="size-10" />
        </Link>
        <RailNav viewer={{ isAdmin, isAgency }} />
        {user ? (
          <div className="mt-auto pt-4">
            <UserMenu user={user} placement="rail" />
          </div>
        ) : null}
      </aside>

      <div className="bg-night mb-2.5 rounded-[1.5rem] p-3 lg:hidden">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Link
            href="/app"
            aria-label="Cael, genel bakış"
            className="rounded-xl"
          >
            <LogoMark tone="dark" className="size-9" />
          </Link>
          {user ? <UserMenu user={user} placement="bar" /> : null}
        </div>
        <MobileNav />
      </div>

      <div className="border-line bg-paper shadow-card min-w-0 flex-1 rounded-[1.75rem] border lg:min-h-[calc(100dvh-1.5rem)]">
        <div className="border-line flex min-h-16 items-center justify-between gap-4 border-b px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <AssistantMenu />
            <div className="min-w-0">
              <SectionTabs viewer={{ isAdmin, isAgency }} />
            </div>
          </div>
          <OrganizationPill active={active} memberships={memberships} />
        </div>
        <div className="pb-6">{children}</div>
      </div>
    </div>
  );
}
