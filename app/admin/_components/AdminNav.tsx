"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

export type AdminNavItem = { href: string; label: string };

function isActive(path: string, href: string) {
  if (href === "/admin")
    return path === "/admin" || path.startsWith("/admin/customers");
  return path === href || path.startsWith(`${href}/`);
}

export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const path = usePathname() ?? "/admin";
  return (
    <nav aria-label="Yönetim menüsü" className="overflow-x-auto">
      <ul className="flex min-w-max gap-1">
        {items.map((item) => {
          const active = isActive(path, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex min-h-11 items-center rounded-xl px-3.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-white text-night"
                    : "text-white/75 hover:bg-white/10 hover:text-white",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
