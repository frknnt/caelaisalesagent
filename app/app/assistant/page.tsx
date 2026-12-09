import { ArrowRight, CircleCheck, Pause, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import {
  agentStatusLabels,
  agentTabs,
  openTodos,
  tagRows,
} from "@/lib/workspace/assistant-hub";
import { loadAgentHub } from "@/lib/workspace/assistant-hub-repository";
import { filterHref } from "@/lib/workspace/conversation-log";

import { setAgentEmergencyStop } from "../agent/actions";

export const metadata: Metadata = {
  title: "Temsilci",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const number = new Intl.NumberFormat("tr-TR");
const date = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Each overview tag opens the chat log filtered to it for the same 7 days. */
const logTagOf = {
  uncited: "uncited",
  handedOff: "handed_off",
  negative: "negative",
} as const;

const statusTone = {
  live: "bg-cael-soft text-cael-ink",
  draft: "bg-amber-soft text-amber-ink",
  stopped: "bg-rose-soft text-rose-ink",
  none: "bg-mist text-body",
} as const;

function SectionTitle({
  id,
  index,
  children,
}: {
  id: string;
  index: string;
  children: string;
}) {
  return (
    <h2
      id={id}
      className="flex items-baseline gap-3 text-[1.0625rem] font-semibold tracking-tight"
    >
      <span aria-hidden="true" className="text-body text-xs tabular-nums">
        {index}
      </span>
      {children}
    </h2>
  );
}

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/assistant");
    throw error;
  }
  const params = await searchParams;
  const requested = typeof params.site === "string" ? params.site : "";
  const hub = await loadAgentHub(
    context.activeMembership.organization_id,
    requested,
  );
  if (!hub) redirect("/app");

  const todos = openTodos(hub.facts);
  const status = hub.facts.status;
  const testHref = hub.hasWizardSetup
    ? `/app/setup?site=${hub.site.id}&step=launch`
    : `/app/agent?site=${hub.site.id}`;

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body text-sm">{hub.site.name}</p>
          <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            {hub.agentName ?? "Temsilci"}
          </h1>
          <p className="mt-2">
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                statusTone[status],
              )}
            >
              {agentStatusLabels[status]}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {hub.agentId &&
          hasPermission(context.activeMembership.role, "agent:manage") ? (
            <form action={setAgentEmergencyStop}>
              <input type="hidden" name="siteId" value={hub.site.id} />
              <input type="hidden" name="agentId" value={hub.agentId} />
              <input
                type="hidden"
                name="enabled"
                value={hub.emergencyStop ? "false" : "true"}
              />
              <input type="hidden" name="returnTo" value="assistant" />
              <button
                type="submit"
                className="border-line hover:border-edge focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold"
              >
                {hub.emergencyStop ? (
                  <Play aria-hidden="true" className="size-4" />
                ) : (
                  <Pause aria-hidden="true" className="size-4" />
                )}
                {hub.emergencyStop ? "Sürdür" : "Duraklat"}
              </button>
            </form>
          ) : null}
          {hub.sites.length > 1 ? (
            <nav aria-label="Temsilci seç" className="flex flex-wrap gap-2">
              {hub.sites.map((site) => (
                <Link
                  key={site.id}
                  href={`/app/assistant?site=${site.id}`}
                  aria-current={site.id === hub.site.id ? "page" : undefined}
                  className={cn(
                    "focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold",
                    site.id === hub.site.id
                      ? "border-ink"
                      : "border-line hover:border-edge",
                  )}
                >
                  {site.name}
                </Link>
              ))}
            </nav>
          ) : null}
          <Link
            href={testHref}
            className="bg-ink focus-ring inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white hover:bg-black"
          >
            Temsilciyi test et
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </header>

      <nav
        aria-label="Temsilci bölümleri"
        className="mb-6 flex flex-wrap gap-2"
      >
        {agentTabs({
          siteId: hub.site.id,
          hasWizardSetup: hub.hasWizardSetup,
          canSeeData: hasPermission(
            context.activeMembership.role,
            "privacy:manage",
          ),
        })
          .filter((tab) => tab.key !== "overview")
          .map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className="border-line hover:border-edge focus-ring bg-paper inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold"
            >
              {tab.label}
            </Link>
          ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-labelledby="todos-title"
          className="border-line bg-paper rounded-[1.5rem] border p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="todos-title"
              className="flex items-baseline gap-3 text-[1.0625rem] font-semibold tracking-tight"
            >
              <span aria-hidden="true" className="text-body text-xs">
                01
              </span>
              Yapılacaklar
            </h2>
            <p className="text-body text-sm">
              {todos.length ? `${todos.length} adım kaldı` : "Hepsi tamamlandı"}
            </p>
          </div>
          {todos.length ? (
            <ul className="divide-line mt-4 divide-y">
              {todos.map((todo) => (
                <li
                  key={todo.key}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <h3 className="font-semibold">{todo.title}</h3>
                    <p className="text-body mt-1 max-w-xl text-sm">
                      {todo.detail}
                    </p>
                  </div>
                  <Link
                    href={todo.href}
                    className="border-line hover:border-edge focus-ring inline-flex min-h-10 shrink-0 items-center gap-1.5 self-start rounded-full border px-4 text-sm font-semibold sm:self-center"
                  >
                    {todo.action}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body mt-4 flex items-center gap-2 text-sm">
              <CircleCheck
                aria-hidden="true"
                className="text-cael-ink size-5"
              />
              Temsilciniz yayında ve sitenizde. Konuşmaları aşağıdan izleyin.
            </p>
          )}
        </section>

        <section
          aria-labelledby="details-title"
          className="border-line bg-paper self-start rounded-[1.5rem] border p-6"
        >
          <h2
            id="details-title"
            className="text-[1.0625rem] font-semibold tracking-tight"
          >
            Temsilci ayrıntıları
          </h2>
          <dl className="divide-line mt-3 divide-y text-sm">
            {[
              ["Durum", agentStatusLabels[status]],
              ["Model", hub.model ?? "—"],
              [
                "Bu dönem mesaj",
                hub.messageUsage
                  ? `${number.format(hub.messageUsage.used)}${
                      hub.messageUsage.limit === null
                        ? ""
                        : ` / ${number.format(hub.messageUsage.limit)}`
                    }`
                  : "Alınamadı",
              ],
              ["Plan", hub.messageUsage?.planName ?? "—"],
              [
                "Onaylı bilgi kaynağı",
                number.format(hub.facts.approvedSources),
              ],
              [
                "Son güncelleme",
                hub.updatedAt ? dateTime.format(new Date(hub.updatedAt)) : "—",
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-4 py-2.5"
              >
                <dt className="text-body">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="tags-title"
          className="border-line bg-paper rounded-[1.5rem] border p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <SectionTitle id="tags-title" index="02">
              Son 7 günde
            </SectionTitle>
            <p className="text-body text-sm">
              {date.format(hub.windowStart)} – bugün
            </p>
          </div>
          {hub.counts ? (
            <ul className="divide-line mt-4 divide-y">
              {tagRows.map((row) => (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {row.label}
                    </span>
                    <span className="text-body block text-xs">{row.hint}</span>
                  </span>
                  {row.key in logTagOf ? (
                    <Link
                      href={filterHref("/app/conversations", {
                        site: hub.site.id,
                        days: 7,
                        tag: logTagOf[row.key as keyof typeof logTagOf],
                      })}
                      aria-label={`${row.label}: ${number.format(hub.counts![row.key])}, sohbet kayıtlarında aç`}
                      className="focus-ring text-lg font-semibold tabular-nums underline underline-offset-4"
                    >
                      {number.format(hub.counts![row.key])}
                    </Link>
                  ) : (
                    <span className="text-lg font-semibold tabular-nums">
                      {number.format(hub.counts![row.key])}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p role="alert" className="text-body mt-4 text-sm">
              Sayılar şu an alınamadı. Sayfayı yenileyin.
            </p>
          )}
        </section>

        <section
          aria-labelledby="glance-title"
          className="border-line bg-paper rounded-[1.5rem] border p-6"
        >
          <h2
            id="glance-title"
            className="flex items-baseline gap-3 text-[1.0625rem] font-semibold tracking-tight"
          >
            <span aria-hidden="true" className="text-body text-xs">
              03
            </span>
            Bir bakışta
          </h2>
          {hub.counts ? (
            <dl className="mt-4 grid grid-cols-2 gap-4">
              {[
                ["Sohbet", hub.counts.conversations, "/app/inbox"],
                ["Mesaj", hub.counts.messages, "/app/analytics"],
              ].map(([label, value, href]) => (
                <div key={label} className="bg-mist rounded-2xl p-4">
                  <dt className="text-body text-xs">{label} · son 7 gün</dt>
                  <dd>
                    <span className="font-display mt-1 block text-[1.75rem] font-semibold tabular-nums">
                      {number.format(Number(value))}
                    </span>
                    <Link
                      href={String(href)}
                      className="text-body hover:text-ink mt-1 inline-flex min-h-8 items-center text-xs font-semibold underline underline-offset-4"
                    >
                      {label === "Sohbet" ? "Gelen kutusu" : "Analiz"}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-body mt-4 text-sm">Sayılar şu an alınamadı.</p>
          )}
          {hub.counts && hub.counts.conversations === 0 ? (
            <p className="text-body mt-4 text-sm">
              Bu dönemde konuşma yok. Widget sitenizde açıldıkça burada görünür.
            </p>
          ) : null}
        </section>
      </div>
    </PageContainer>
  );
}
