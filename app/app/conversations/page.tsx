import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Pencil } from "lucide-react";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  durationLabel,
  filterHref,
  logTagLabels,
  logTagSources,
  logTags,
  parseLogFilters,
  parseLogSearch,
  shortId,
  visitorLabel,
} from "@/lib/workspace/conversation-log";
import {
  loadAssignableMembers,
  loadConversationLog,
  loadConversationThread,
} from "@/lib/workspace/conversation-log-repository";

import { FilterChips } from "../_components/FilterChips";
import { LogFilters } from "./_components/LogFilters";

export const metadata: Metadata = {
  title: "Sohbet kayıtları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const time = new Intl.DateTimeFormat("tr-TR", { timeStyle: "short" });

const panel = "border-line bg-paper rounded-[1.25rem] border";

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
  const search = parseLogSearch(params);
  const requested = typeof params.site === "string" ? params.site : "";
  const now = new Date();
  const log = await loadConversationLog(
    context.activeMembership.organization_id,
    requested,
    filters,
    now,
    search,
  );
  if (!log) redirect("/app");
  const canOpen = hasPermission(context.activeMembership.role, "inbox:manage");
  const canCorrect = hasPermission(
    context.activeMembership.role,
    "knowledge:manage",
  );
  const kept = {
    site: log.site.id,
    days: search.from ? null : filters.days,
    tag: filters.tag,
    q: search.q,
    assignee: search.assignee,
    from: search.from,
    to: search.to,
  };
  const href = (values: Record<string, string | number | null>) =>
    filterHref("/app/conversations", { ...kept, ...values });
  const selectedId =
    typeof params.c === "string" ? params.c : (log.rows[0]?.id ?? "");
  const [thread, members] = await Promise.all([
    selectedId ? loadConversationThread(log.site.id, selectedId) : null,
    loadAssignableMembers(context.activeMembership.organization_id),
  ]);
  // Without a range the date fields show the window: changing one sends both.
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const shownTo = search.to ?? day(now);
  const shownFrom =
    search.from ??
    day(new Date(now.getTime() - (filters.days - 1) * 86_400_000));

  return (
    <div className="mx-auto w-full max-w-[100rem] px-4 pt-8 pb-16 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body text-sm">{log.site.name}</p>
          <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Sohbet kayıtları
          </h1>
        </div>
        {log.sites.length > 1 ? (
          <FilterChips
            label="Asistan"
            options={log.sites.map((site) => ({
              key: site.id,
              label: site.name,
              href: filterHref("/app/conversations", {
                site: site.id,
                days: filters.days,
              }),
              active: site.id === log.site.id,
            }))}
          />
        ) : null}
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)_minmax(16rem,20rem)]">
        {/* Left: filters and the list. */}
        <section aria-labelledby="log-title" className="min-w-0 space-y-4">
          <h2 id="log-title" className="sr-only">
            Sohbetler
          </h2>
          <div className={`${panel} p-4`}>
            <LogFilters
              siteId={log.site.id}
              from={shownFrom}
              to={shownTo}
              q={search.q}
              tag={filters.tag ?? ""}
              assignee={search.assignee ?? ""}
              tags={logTags.map((tag) => ({
                key: tag,
                label: logTagLabels[tag],
              }))}
              members={members}
            />
          </div>
          {filters.tag ? (
            <p className="text-body text-sm">{logTagSources[filters.tag]}</p>
          ) : null}

          <p className="text-body text-sm" role="status">
            {log.rows.length
              ? `Gösteriliyor 1-${log.rows.length}/${log.rows.length}${log.more ? "+" : ""} sohbet`
              : "Bu filtrelerle sohbet yok."}
          </p>

          {log.rows.length ? (
            <ul className="space-y-3">
              {log.rows.map((row) => {
                const active = thread?.id === row.id;
                return (
                  <li
                    key={row.id}
                    className={`${panel} p-4 ${active ? "ring-ink ring-2" : ""}`}
                  >
                    <div className="text-body flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono">{shortId(row.id)}</span>
                      <time dateTime={row.startedAt} className="ml-auto">
                        {dateTime.format(new Date(row.startedAt))}
                      </time>
                    </div>
                    <p className="mt-1 font-semibold">
                      <Link
                        href={href({ c: row.id })}
                        aria-current={active ? "true" : undefined}
                        className="focus-ring underline-offset-4 hover:underline"
                      >
                        {visitorLabel(row.visitorId)}
                      </Link>
                    </p>
                    {row.summary ? (
                      <p className="text-body mt-1 text-sm">
                        <span className="bg-mist text-ink mr-1.5 rounded px-1.5 py-0.5 text-[0.65rem] font-bold">
                          AI
                        </span>
                        {row.summary}
                      </p>
                    ) : null}
                    {row.tags.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {row.tags.map((tag) => (
                          <span
                            key={tag}
                            className="bg-mist rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          >
                            {logTagLabels[tag]}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <p className="mt-2 text-sm break-words">
                      {row.opening || "Ziyaretçi henüz yazmadı"}
                    </p>
                    <div className="text-body mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                      <span>
                        {row.visitorMessages} ziyaretçi mesajı ·{" "}
                        {durationLabel(row.startedAt, row.lastMessageAt)}
                      </span>
                      {canOpen ? (
                        <Link
                          href={`/app/inbox?conversation=${row.id}&filter=all`}
                          className="focus-ring ml-auto normal-case underline underline-offset-4"
                        >
                          Sohbeti aç
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {log.more ? (
            <p className="text-body text-sm">
              En yeni {log.rows.length} sohbet gösteriliyor. Daha eskileri için
              tarih aralığını daraltın.
            </p>
          ) : null}
        </section>

        {/* Middle: the conversation. */}
        <section
          aria-labelledby="thread-title"
          className={`${panel} min-w-0 p-5`}
        >
          {thread ? (
            <>
              <div className="border-line flex flex-wrap items-center gap-3 border-b pb-4">
                <h2 id="thread-title" className="text-lg font-semibold">
                  <span className="text-body mr-2 font-mono text-sm">
                    {shortId(thread.id)}
                  </span>
                  {visitorLabel(thread.visitorId)}
                </h2>
              </div>
              <div
                className="mt-4 space-y-3"
                role="group"
                aria-label="Mesajlar"
              >
                {thread.messages.map((message) => {
                  const visitor = message.role === "visitor";
                  return (
                    <div
                      key={message.id}
                      className={`flex ${visitor ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${visitor ? "bg-mist" : "border-line border bg-white"}`}
                      >
                        <p className="text-body text-xs font-semibold">
                          {visitor
                            ? "Ziyaretçi"
                            : message.senderType === "human"
                              ? "Temsilci"
                              : "Asistan"}{" "}
                          ·{" "}
                          <time dateTime={message.createdAt}>
                            {time.format(new Date(message.createdAt))}
                          </time>
                          {message.feedback === 1
                            ? " · olumlu"
                            : message.feedback === -1
                              ? " · olumsuz"
                              : ""}
                        </p>
                        <p className="mt-1 text-sm whitespace-pre-wrap break-words">
                          {message.body}
                        </p>
                        {!visitor &&
                        message.senderType !== "human" &&
                        canCorrect ? (
                          <Link
                            href={`/app/knowledge?site=${log.site.id}&tab=corrections&message=${message.id}`}
                            className="focus-ring text-body mt-1 inline-flex items-center gap-1 text-xs underline underline-offset-4"
                          >
                            <Pencil aria-hidden="true" className="size-3" />
                            Yanıtı düzelt
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="border-line mt-5 border-t pt-4">
                <p className="text-body text-xs font-semibold tracking-wide uppercase">
                  Etiketler
                </p>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {(log.rows.find((row) => row.id === thread.id)?.tags ?? [])
                    .length ? (
                    log.rows
                      .find((row) => row.id === thread.id)!
                      .tags.map((tag) => (
                        <span
                          key={tag}
                          className="bg-mist rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        >
                          {logTagLabels[tag]}
                        </span>
                      ))
                  ) : (
                    <span className="text-body text-sm">Etiket yok.</span>
                  )}
                </p>
                <p className="text-body mt-2 text-xs">
                  Etiketler kayıtlardan gelir. Elle etiket eklemek gelen
                  kutusunda yapılır.
                </p>
              </div>
            </>
          ) : (
            <>
              <h2 id="thread-title" className="text-lg font-semibold">
                Konuşma
              </h2>
              <p className="text-body mt-2">
                Görmek için soldan bir sohbet seçin.
              </p>
            </>
          )}
        </section>

        {/* Right: details. */}
        <aside aria-label="Detaylar" className="min-w-0 space-y-4">
          {thread ? (
            <>
              <Details
                title="Konuşma detayları"
                rows={[
                  ["Kimlik", thread.id],
                  [
                    "Başlangıç zamanı",
                    dateTime.format(new Date(thread.startedAt)),
                  ],
                  [
                    "Son mesaj",
                    dateTime.format(new Date(thread.lastMessageAt)),
                  ],
                  [
                    "Konuşma süresi",
                    durationLabel(thread.startedAt, thread.lastMessageAt),
                  ],
                  [
                    "Derecelendirme",
                    thread.positive || thread.negative
                      ? `${thread.positive} olumlu · ${thread.negative} olumsuz`
                      : "Değerlendirilmedi",
                  ],
                ]}
              />
              <Details
                title="Müşteri detayları"
                rows={[
                  ["Kimlik", thread.visitorId],
                  ["Takma ad", visitorLabel(thread.visitorId)],
                  ["İlk sohbet", dateTime.format(new Date(thread.firstSeenAt))],
                ]}
              />
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Details({
  title,
  rows,
}: {
  title: string;
  rows: Array<[string, string]>;
}) {
  return (
    <section className={`${panel} p-5`}>
      <h2 className="text-body text-xs font-semibold tracking-wide uppercase">
        {title}
      </h2>
      <dl className="mt-3 space-y-2.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-body text-xs">{label}</dt>
            <dd className="font-medium break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
