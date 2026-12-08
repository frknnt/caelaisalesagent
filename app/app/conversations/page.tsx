import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  filterHref,
  logTagLabels,
  logTagSources,
  logTags,
  logWindows,
  parseLogFilters,
} from "@/lib/workspace/conversation-log";
import { loadConversationLog } from "@/lib/workspace/conversation-log-repository";

import { FilterChips } from "../_components/FilterChips";

export const metadata: Metadata = {
  title: "Sohbet kayıtları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function ConversationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/conversations");
    throw error;
  }
  const params = await searchParams;
  const filters = parseLogFilters(params);
  const requested = typeof params.site === "string" ? params.site : "";
  const log = await loadConversationLog(
    context.activeMembership.organization_id,
    requested,
    filters,
  );
  if (!log) redirect("/app");
  const canOpen = hasPermission(context.activeMembership.role, "inbox:manage");
  const href = (values: Record<string, string | number | null>) =>
    filterHref("/app/conversations", {
      site: log.site.id,
      days: filters.days,
      tag: filters.tag,
      ...values,
    });

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body text-sm">{log.site.name}</p>
          <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Sohbet kayıtları
          </h1>
          <p className="text-body mt-2 max-w-2xl">
            Asistanın ziyaretçilerle yaptığı sohbetler. Etiketler kayıtlardan
            gelir: devir, kaynak, değerlendirme ve nitelendirme.
          </p>
        </div>
        {log.sites.length > 1 ? (
          <FilterChips
            label="Site"
            options={log.sites.map((site) => ({
              key: site.id,
              label: site.name,
              href: filterHref("/app/conversations", {
                site: site.id,
                days: filters.days,
                tag: filters.tag,
              }),
              active: site.id === log.site.id,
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
          label="Etiket"
          options={[
            {
              key: "all",
              label: "Tümü",
              href: href({ tag: null }),
              active: !filters.tag,
            },
            ...logTags.map((tag) => ({
              key: tag,
              label: logTagLabels[tag],
              href: href({ tag }),
              active: filters.tag === tag,
            })),
          ]}
        />
        {filters.tag ? (
          <p className="text-body text-sm">{logTagSources[filters.tag]}</p>
        ) : null}
      </div>

      <section
        aria-labelledby="log-title"
        className="border-line bg-paper rounded-[1.5rem] border"
      >
        <h2 id="log-title" className="sr-only">
          Sohbetler
        </h2>
        {log.rows.length === 0 ? (
          <p className="text-body p-6">
            Bu dönemde{" "}
            {filters.tag ? `"${logTagLabels[filters.tag]}" etiketli ` : ""}
            sohbet yok.
          </p>
        ) : (
          <ul className="divide-line divide-y">
            {log.rows.map((row) => (
              <li key={row.id} className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="min-w-0 font-semibold break-words">
                    {row.opening || "Ziyaretçi henüz yazmadı"}
                  </p>
                  <p className="text-body text-sm tabular-nums">
                    <time dateTime={row.startedAt}>
                      {dateTime.format(new Date(row.startedAt))}
                    </time>
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-body">
                    {row.visitorMessages} ziyaretçi mesajı
                  </span>
                  {row.tags.map((tag) => (
                    <span
                      key={tag}
                      className="bg-mist rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    >
                      {logTagLabels[tag]}
                    </span>
                  ))}
                  {canOpen ? (
                    <Link
                      href={`/app/inbox?conversation=${row.id}&filter=all`}
                      className="focus-ring ml-auto font-semibold underline underline-offset-4"
                    >
                      Sohbeti aç
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {log.more ? (
        <p className="text-body mt-4 text-sm">
          En yeni {log.rows.length} sohbet gösteriliyor. Daha eskileri için
          dönemi daraltın.
        </p>
      ) : null}
    </PageContainer>
  );
}
