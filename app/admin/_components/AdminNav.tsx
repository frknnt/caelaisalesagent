"use client";

import {
  Building2,
  FlaskConical,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Package,
  PackagePlus,
  ScrollText,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import type { PlatformSection } from "@/lib/platform/roles";

export type AdminNavItem = {
  key: PlatformSection;
  href: string;
  label: string;
};

const icons: Record<PlatformSection, LucideIcon> = {
  overview: LayoutDashboard,
  customers: Building2,
  plans: Package,
  addons: PackagePlus,
  pilot: FlaskConical,
  marketplace: LayoutTemplate,
  releaseGate: ShieldCheck,
  support: LifeBuoy,
  actions: ScrollText,
  staff: UsersRound,
};

function isActive(path: string, href: string) {
  if (href === "/admin") return path === "/admin";
  return path === href || path.startsWith(`${href}/`);
}

/**
 * Staff menu. `rail` is the dark desktop side menu with icon and label;
 * `bar` is the scrollable strip used on small screens.
 */
export function AdminNav({
  items,
  variant = "rail",
}: {
  items: AdminNavItem[];
  variant?: "rail" | "bar";
}) {
  const path = usePathname() ?? "/admin";
  const rail = variant === "rail";
  return (
    <nav
      aria-label="Yönetim menüsü"
      className={rail ? undefined : "-mx-1 overflow-x-auto px-1"}
    >
      <ul className={rail ? "flex flex-col gap-1" : "flex min-w-max gap-1"}>
        {items.map((item) => {
          const active = isActive(path, item.href);
          const Icon = icons[item.key];
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors",
                  rail ? "px-3" : "px-3.5 whitespace-nowrap",
                  active
                    ? "bg-cael text-white shadow-[0_8px_20px_-10px_rgb(9_62_254/0.9)]"
                    : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon aria-hidden="true" className="size-[1.125rem] shrink-0" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
