import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/lib/cn";

export type SettingsSite = { id: string; name: string };

export const settingsPill =
  "focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold transition-colors";

export const settingsCard = "border-line rounded-[1.25rem] border bg-paper";

export const settingsField =
  "border-line focus-ring mt-2 min-h-11 w-full rounded-xl border bg-paper px-4 py-3 text-sm disabled:bg-mist";

export function SettingsPageHeader({
  siteName,
  title,
  description,
  sites,
  activeSiteId,
  basePath,
  actions,
}: {
  siteName: string;
  title: string;
  description: string;
  sites: SettingsSite[];
  activeSiteId: string;
  basePath: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-body text-sm">{siteName}</p>
        <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
          {title}
        </h1>
        <p className="text-body mt-2 max-w-2xl">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {sites.length > 1 ? (
          <nav aria-label="Site seç" className="flex flex-wrap gap-2">
            {sites.map((site) => (
              <Link
                key={site.id}
                href={`${basePath}?site=${encodeURIComponent(site.id)}`}
                aria-current={site.id === activeSiteId ? "page" : undefined}
                className={cn(
                  settingsPill,
                  site.id === activeSiteId
                    ? "border-ink"
                    : "border-line hover:border-edge",
                )}
              >
                {site.name}
              </Link>
            ))}
          </nav>
        ) : null}
        {actions}
      </div>
    </header>
  );
}
