"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActiveRoute, primaryNavigation } from "@/data/navigation";
import { cn } from "@/lib/cn";

export function DesktopNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Ana menü" className="hidden lg:block">
      <ul className="flex items-center gap-0.5">
        {primaryNavigation.map((item) => {
          const active = isActiveRoute(pathname, item.href);
          return (
            <li key={item.href} className="relative">
              {active ? (
                <span
                  aria-hidden="true"
                  className="bg-ink absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full"
                />
              ) : null}
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-full px-3 text-[0.9375rem] transition-colors duration-200",
                  active
                    ? "text-ink font-semibold"
                    : "hover:text-ink font-medium text-[#3a404c]",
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
