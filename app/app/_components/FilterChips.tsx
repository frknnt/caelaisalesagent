import Link from "next/link";

import { cn } from "@/lib/cn";

/** A row of links, one per choice: works with the keyboard and without JS. */
export function FilterChips({
  label,
  options,
}: {
  label: string;
  options: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-body text-sm">{label}:</span>
      {options.map((option) => (
        <Link
          key={option.key}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold",
            option.active
              ? "border-ink bg-ink text-white"
              : "border-line bg-paper hover:border-edge",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
