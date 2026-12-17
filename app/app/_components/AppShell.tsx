import { Check, LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { logout, switchOrganization } from "@/lib/auth/actions";
import type { MembershipContext } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";

import { ShellFrame } from "./ShellFrame";
import { ShellPopover } from "./ShellPopover";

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
        "grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold",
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
  active,
  memberships,
}: {
  user: ShellUser;
  placement: "rail" | "bar";
  active: MembershipContext | null;
  memberships: MembershipContext[];
}) {
  return (
    <ShellPopover
      id={`user-${placement}`}
      label={`${user.name} hesap menüsü`}
      className="group/menu"
      triggerClassName="block rounded-full"
      panelClassName={
        placement === "rail"
          ? "bottom-0 left-[calc(100%+0.75rem)]"
          : "top-[calc(100%+0.5rem)] right-0"
      }
      trigger={
        <Avatar
          label={user.name}
          className="bg-cael-soft text-cael-ink ring-2 ring-white/10 transition group-data-open/menu:ring-white/40"
        />
      }
    >
      <div className="px-3 py-2.5">
        <p className="truncate text-sm font-semibold">{user.name}</p>
        {user.email ? (
          <p className="text-body truncate text-sm">{user.email}</p>
        ) : null}
      </div>
      {active && memberships.length > 1 ? (
        <div className="border-line mt-1 border-t pt-1">
          <p className="text-body px-3 pt-2 pb-1 text-sm font-semibold">
            Çalışma alanı
          </p>
          <ul>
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
                    className="hover:bg-mist flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm"
                  >
                    <span className="truncate">
                      {membership.organization_name}
                    </span>
                    {membership.organization_id === active.organization_id ? (
                      <Check aria-hidden="true" className="text-cael size-4" />
                    ) : null}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <form action={logout} className="border-line mt-1 border-t pt-1">
        <button
          type="submit"
          className="hover:bg-mist flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium"
        >
          <LogOut aria-hidden="true" className="size-4" />
          Çıkış yap
        </button>
      </form>
    </ShellPopover>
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
  const canInbox = active ? hasPermission(active.role, "inbox:manage") : false;
  return (
    <ShellFrame
      viewer={{ isAdmin, isAgency, canInbox }}
      userMenuRail={
        user ? (
          <UserMenu
            user={user}
            placement="rail"
            active={active}
            memberships={memberships}
          />
        ) : null
      }
      userMenuBar={
        user ? (
          <UserMenu
            user={user}
            placement="bar"
            active={active}
            memberships={memberships}
          />
        ) : null
      }
    >
      {children}
    </ShellFrame>
  );
}
