import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import {
  filterHref,
  leadBandLabels,
  leadBands,
  leadRouteLabels,
  leadRoutes,
  logWindows,
  parseLeadFilters,
} from "@/lib/workspace/conversation-log";
import { loadLeads } from "@/lib/workspace/conversation-log-repository";

import { FilterChips } from "../_components/FilterChips";

export const metadata: Metadata = {
  title: "Potansiyel müşteriler",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});

const bandTone = {
  qualified: "bg-cael-soft text-cael-ink",
  promising: "bg-amber-soft text-amber-ink",
  developing: "bg-mist text-ink",
} as const;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/leads");
    throw error;
  }
  const params = await searchParams;
  const filters = parseLeadFilters(params);
  const requested = typeof params.site === "string" ? params.site : "";
  const list = await loadLeads(
    context.activeMembership.organization_id,
    requested,
    filters,
  );
  if (!list) redirect("/app");
  const canOpen = hasPermission(context.activeMembership.role, "inbox:manage");
  const current = {
    site: list.site.id,
    days: filters.days,
    band: filters.band,
    route: filters.route,
  };
  const href = (values: Record<string, string | number | null>) =>
    filterHref("/app/leads", { ...current, ...values });

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body text-sm">{list.site.name}</p>
          <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Potansiyel müşteriler
          </h1>
          <p className="text-body mt-2 max-w-2xl">
            Asistanın nitelendirdiği sohbetler, en yeni puanla. Puan ve önerilen
            yol kurallarla hesaplanır; model tahmin etmez.
          </p>
        </div>
        {list.sites.length > 1 ? (
          <FilterChips
            label="Site"
            options={list.sites.map((site) => ({
              key: site.id,
              label: site.name,
              href: filterHref("/app/leads", { ...current, site: site.id }),
              active: site.id === list.site.id,
            }))}
          />
        ) : null}
      </header>

      <div className="mb-6 space-y-3">
        <FilterChips
          label="Dönem"
          options={logWindows.map((days) => ({
            key: String(days),
            label: `Son ${days} gün`,
            href: href({ days }),
            active: filters.days === days,
          }))}
        />
        <FilterChips
          label="Band"
          options={[
            {
              key: "all",
              label: "Tümü",
              href: href({ band: null }),
              active: !filters.band,
            },
            ...leadBands.map((band) => ({
              key: band,
              label: leadBandLabels[band],
              href: href({ band }),
              active: filters.band === band,
            })),
          ]}
        />
        <FilterChips
          label="Önerilen yol"
          options={[
            {
              key: "all",
              label: "Tümü",
              href: href({ route: null }),
              active: !filters.route,
            },
            ...leadRoutes.map((route) => ({
              key: route,
              label: leadRouteLabels[route],
              href: href({ route }),
              active: filters.route === route,
            })),
          ]}
        />
      </div>

      <section
        aria-labelledby="leads-title"
        className="border-line bg-paper rounded-[1.5rem] border"
      >
        <h2 id="leads-title" className="sr-only">
          Nitelendirilen sohbetler
        </h2>
        {list.rows.length === 0 ? (
          <p className="text-body p-6">
            Bu dönemde bu filtrelerle nitelendirilmiş sohbet yok.
          </p>
        ) : (
          <ul className="divide-line divide-y">
            {list.rows.map((row) => (
              <li key={row.id} className="p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      bandTone[row.band],
                    )}
                  >
                    {leadBandLabels[row.band]}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    Puan {row.score}/100
                  </span>
                  <span className="text-body text-sm">
                    Önerilen yol: {leadRouteLabels[row.route]}
                  </span>
                  <time
                    dateTime={row.createdAt}
                    className="text-body ml-auto text-sm tabular-nums"
                  >
                    {dateTime.format(new Date(row.createdAt))}
                  </time>
                </div>
                {row.need ? (
                  <p className="mt-2 break-words">İhtiyaç: {row.need}</p>
                ) : null}
                {row.summary ? (
                  <p className="text-body mt-1 text-sm break-words">
                    Yapay zeka özeti (yalnız bağlam, puana etki etmez):{" "}
                    {row.summary}
                  </p>
                ) : null}
                {!row.need && !row.summary ? (
                  <p className="text-body mt-2 text-sm">Özet yok.</p>
                ) : null}
                {canOpen ? (
                  <Link
                    href={`/app/inbox?conversation=${row.conversationId}&filter=all`}
                    className="focus-ring mt-2 inline-flex min-h-10 items-center text-sm font-semibold underline underline-offset-4"
                  >
                    Sohbeti ve dosyayı aç
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      {list.more ? (
        <p className="text-body mt-4 text-sm">
          En yeni {list.rows.length} kayıt gösteriliyor. Daha eskileri için
          dönemi daraltın.
        </p>
      ) : null}
    </PageContainer>
  );
}
