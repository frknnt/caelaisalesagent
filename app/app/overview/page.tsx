import {
  ArrowUpRight,
  Eye,
  Headset,
  MessageCircle,
  MessagesSquare,
  Plus,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import {
  AuthorizationError,
  requireAuthorization,
  type AuthorizedContext,
} from "@/lib/auth/guard";
import { cn } from "@/lib/cn";
import { hasPermission } from "@/lib/auth/permissions";
import { readSupabasePublicConfig } from "@/lib/env";
import { lineDefinitions, lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";
import {
  loadWorkspaceOverview,
  percentChange,
  type AgentStatus,
  type Metric,
  type WorkspaceOverview,
} from "@/lib/workspace/overview";

import { initials } from "../_components/AppShell";
import { LinePickerDialog } from "../_components/LinePickerDialog";
import {
  FirstAgentHero,
  SubscriptionCard,
} from "../_components/overview/FirstAgent";
import {
  IntegrationCatalog,
  SuggestedSteps,
} from "../_components/LineSections";
import { ConnectorStatus } from "../_components/overview/ConnectorStatus";
import { QuotaGauge, Sparkline } from "../_components/overview/charts";

export const metadata: Metadata = {
  title: "Genel bakış",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function loadContext(): Promise<AuthorizedContext | null> {
  if (!readSupabasePublicConfig(process.env)) redirect("/login");
  try {
    return await requireAuthorization();
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    if (error.status === 401) redirect("/login?next=/app/overview");
    return null;
  }
}

const number = new Intl.NumberFormat("tr-TR");
const compact = new Intl.NumberFormat("tr-TR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const relative = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });
const monthName = new Intl.DateTimeFormat("tr-TR", {
  month: "long",
  timeZone: "Europe/Istanbul",
});
const shortDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Istanbul",
});

function ago(value: string, now: Date) {
  const minutes = Math.round(
    (new Date(value).getTime() - now.getTime()) / 60_000,
  );
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

const surface =
  "rounded-[1.5rem] border border-line bg-paper transition-colors";

function Delta({ metric }: { metric: Metric }) {
  const change = percentChange(metric.current, metric.previous);
  if (change === null)
    return metric.current > 0 ? (
      <span className="bg-cael-soft text-cael-ink rounded-full px-2 py-0.5 text-xs font-semibold">
        yeni
      </span>
    ) : null;
  const down = change < 0;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        down ? "bg-rose-soft text-rose-ink" : "bg-cael-soft text-cael-ink",
      )}
    >
      <span className="sr-only">
        Geçen ayın aynı dönemine göre {down ? "düşüş" : "artış"}:{" "}
      </span>
      {down ? "−" : "+"}%{Math.abs(change)}
    </span>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  aside,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  aside: ReactNode;
}) {
  return (
    <div className="min-w-0 px-1 py-2 sm:px-6 sm:first:pl-0">
      <dt className="text-body flex items-center gap-2 text-sm">
        <Icon aria-hidden="true" className="size-4" />
        {label}
      </dt>
      <dd className="mt-2 flex flex-wrap items-center gap-2.5">
        <span className="font-display text-[2rem] leading-none font-semibold tracking-tight tabular-nums">
          {number.format(value)}
        </span>
        {aside}
      </dd>
    </div>
  );
}

function CardLink({
  href,
  label,
  dark = false,
}: {
  href: string;
  label: string;
  dark?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full transition-colors",
        dark
          ? "bg-white/10 text-white hover:bg-white/20"
          : "bg-mist text-ink hover:bg-fog",
      )}
    >
      <ArrowUpRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

function Unavailable({ children }: { children: ReactNode }) {
  return <p className="text-body mt-6 text-sm">{children}</p>;
}

function RecentCard({ data }: { data: WorkspaceOverview }) {
  const failed = data.failed.includes("recent");
  return (
    <section
      aria-labelledby="recent-title"
      className={cn(surface, "bg-mist border-transparent p-6")}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="recent-title"
            className="text-[1.0625rem] font-semibold tracking-tight"
          >
            Son konuşmalar
          </h2>
          <p className="text-body text-sm">En son mesaj alanlar</p>
        </div>
        <CardLink href="/app/inbox" label="Gelen kutusunu aç" />
      </div>
      {failed ? (
        <Unavailable>Konuşmalar şu an yüklenemedi.</Unavailable>
      ) : data.recent.length ? (
        <ul className="mt-5 space-y-1">
          {data.recent.map((item) => (
            <li key={item.id}>
              <Link
                href={`/app/inbox?conversation=${item.id}`}
                className="hover:bg-paper -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold",
                    item.handedOff
                      ? "bg-amber-soft text-amber-ink"
                      : "bg-paper text-ink",
                  )}
                >
                  {initials(item.title)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-semibold">
                      {item.title}
                    </span>
                    <span className="text-body shrink-0 text-xs">
                      {ago(item.lastMessageAt, data.window.now)}
                    </span>
                  </span>
                  <span className="text-body block truncate text-[0.8125rem]">
                    {item.handedOff ? "Canlı desteğe aktarıldı · " : ""}
                    {item.detail}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6">
          <p className="text-sm font-medium">Henüz konuşma yok</p>
          <p className="text-body mt-1 text-sm">
            Widget sitenize eklendiğinde ilk konuşmalar burada görünür.
          </p>
          <Link
            href="/app/setup"
            className="text-cael-ink mt-3 inline-flex min-h-10 items-center text-sm font-semibold underline-offset-4 hover:underline"
          >
            Kurulumu tamamla
          </Link>
        </div>
      )}
    </section>
  );
}

const agentHeadline: Record<AgentStatus, string> = {
  live: "Yayında",
  draft: "Taslakta",
  stopped: "Durduruldu",
  none: "Kurulmadı",
};
const modeLabels: Record<string, string> = {
  automatic: "Otomatik yanıt açık",
  shadow: "Gölge mod: taslaklar onayda",
  off: "Yanıtlar kapalı",
};

function AgentCard({ data }: { data: WorkspaceOverview }) {
  const { agent, unanswered } = data;
  const failed = data.failed.includes("agent");
  return (
    <section
      aria-labelledby="agent-title"
      className="bg-night relative overflow-hidden rounded-[1.5rem] p-6 text-white"
    >
      <div
        aria-hidden="true"
        className="bg-cael/40 pointer-events-none absolute -top-24 -right-20 size-56 rounded-full blur-3xl"
      />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-white/60">AI satış temsilcisi</p>
          <h2
            id="agent-title"
            className="font-display mt-1 flex items-center gap-2.5 text-[2rem] leading-tight font-semibold"
          >
            {agent.status === "live" ? (
              <span aria-hidden="true" className="relative flex size-2.5">
                <span className="bg-mint absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" />
                <span className="bg-mint relative inline-flex size-2.5 rounded-full" />
              </span>
            ) : null}
            {failed ? "Durum bilinmiyor" : agentHeadline[agent.status]}
          </h2>
        </div>
        <CardLink href="/app/agent" label="Temsilci ayarlarını aç" dark />
      </div>
      {agent.mode ? (
        <p className="relative mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[0.8125rem] font-medium">
          <MessageCircle aria-hidden="true" className="size-3.5" />
          {modeLabels[agent.mode] ?? agent.mode}
        </p>
      ) : null}
      <div className="relative mt-6">
        {data.failed.includes("unanswered") ? (
          <p className="text-sm text-white/70">
            Bilgi açıkları şu an hesaplanamadı.
          </p>
        ) : unanswered > 0 ? (
          <>
            <p className="font-semibold">
              Bu ay yanıtlayamadığı {number.format(unanswered)} soru var
            </p>
            <p className="mt-1 text-sm text-white/65">
              Eksik bilgiyi ekleyin, temsilci hemen kullanmaya başlasın.
            </p>
          </>
        ) : data.conversations.current > 0 ? (
          <>
            <p className="font-semibold">Bilgi açığı görünmüyor</p>
            <p className="mt-1 text-sm text-white/65">
              Bu ay her soruya onaylı bir kaynakla yanıt verdi.
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold">Bu ay henüz konuşma yok</p>
            <p className="mt-1 text-sm text-white/65">
              İlk konuşmalar gelince yanıtlayamadığı sorular burada görünür.
            </p>
          </>
        )}
        <Link
          href={
            agent.status === "none" ? "/app/setup" : "/app/knowledge/review"
          }
          className="bg-cael mt-5 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          {agent.status === "none" ? "Temsilciyi kur" : "İçgörüleri aç"}
        </Link>
      </div>
    </section>
  );
}

function QuotaCard({ data }: { data: WorkspaceOverview }) {
  const quota = data.quota;
  const ratio = quota?.limit ? quota.used / quota.limit : null;
  return (
    <section aria-labelledby="quota-title" className={cn(surface, "p-6")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="quota-title"
            className="text-[1.0625rem] font-semibold tracking-tight"
          >
            Mesaj kotası
          </h2>
          <p className="text-body text-sm">
            {quota?.planName ?? "Plan bilgisi"}
          </p>
        </div>
        <CardLink href="/app/billing" label="Plan ve kullanımı aç" />
      </div>
      {quota?.status === "pending" ? (
        <p className="mt-4 text-sm">
          Mesaj kotanız planınız atandığında görünür.
        </p>
      ) : quota ? (
        <>
          <div className="relative mx-auto mt-3 flex max-w-[15rem] justify-center">
            <QuotaGauge ratio={ratio} />
            <p className="absolute inset-x-0 bottom-0 text-center">
              <span className="font-display block text-[2rem] leading-none font-semibold tabular-nums">
                {ratio === null
                  ? number.format(quota.used)
                  : `%${Math.round(ratio * 100)}`}
              </span>
              <span className="text-body text-xs">
                {quota.limit === 0
                  ? "mesaj hakkı yok"
                  : ratio === null
                    ? "mesaj, limitsiz"
                    : "kullanıldı"}
              </span>
            </p>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
            <div>
              <dd className="text-sm font-semibold tabular-nums">
                {compact.format(quota.used)}
              </dd>
              <dt className="text-body text-xs">Kullanılan</dt>
            </div>
            <div>
              <dd className="text-sm font-semibold tabular-nums">
                {quota.limit !== null ? compact.format(quota.limit) : "—"}
              </dd>
              <dt className="text-body text-xs">Dönem hakkı</dt>
            </div>
            <div>
              <dd className="text-sm font-semibold">
                {shortDate.format(new Date(quota.periodEnd))}
              </dd>
              <dt className="text-body text-xs">Yenilenir</dt>
            </div>
          </dl>
        </>
      ) : (
        <Unavailable>
          Kullanım bilgisi şu an alınamadı. Plan sayfasından kontrol
          edebilirsiniz.
        </Unavailable>
      )}
    </section>
  );
}

function LineReminder() {
  return (
    <section
      aria-labelledby="line-reminder-title"
      className="bg-cael-soft mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] px-6 py-5"
    >
      <div>
        <h2 id="line-reminder-title" className="font-semibold">
          Asistanınız ne için?
        </h2>
        <p className="text-body text-sm">
          İşletme türünü seçin; önerilen adımlar ve entegrasyonlar ona göre
          düzenlensin. Şimdilik Genel düzen gösteriliyor.
        </p>
      </div>
      <Link
        href="/app/business"
        className="bg-ink inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black"
      >
        Türü seç
      </Link>
    </section>
  );
}

function NoWorkspace() {
  return (
    <div className="px-5 py-16 sm:px-8">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="display-md font-normal">Henüz çalışma alanı yok</h1>
        <p className="text-body mt-3">
          Hesabınız bir çalışma alanına bağlı değil. Davet için çalışma alanı
          sahibine veya yöneticisine başvurun.
        </p>
      </div>
    </div>
  );
}

export default async function WorkspacePage() {
  const context = await loadContext();
  const membership = context?.activeMembership;
  if (!context || !membership) return <NoWorkspace />;

  const [data, lineState] = await Promise.all([
    loadWorkspaceOverview(membership.organization_id),
    loadAssistantLine(membership.organization_id),
  ]);
  const connectors = ["owner", "admin", "sales"].includes(membership.role) ? (
    <ConnectorStatus organizationId={membership.organization_id} />
  ) : null;
  const canChoose = hasPermission(membership.role, "organization:update");
  const line =
    lineDefinitions[
      lineOrDefault(lineState.status === "chosen" ? lineState.line : null)
    ];
  const askLine = lineState.status === "unset" && canChoose;
  const planBadge = `${line.label} · ${data.quota?.planName ?? "Plan"}`;

  // No agent yet: one clear way forward instead of empty charts.
  if (data.agent.status === "none" && !data.failed.includes("agent"))
    return (
      <div className="px-5 pt-7 pb-10 sm:px-8 sm:pt-9">
        {askLine ? <LinePickerDialog /> : null}
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
              Genel bakış
            </h1>
            <p className="text-body mt-1">
              {membership.organization_name} henüz bir temsilci kurmadı.
            </p>
          </div>
          <Link
            href="/app/plans"
            className="bg-ink inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black"
          >
            Planları gör
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        {askLine ? <LineReminder /> : null}
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <FirstAgentHero />
          <SubscriptionCard quota={data.quota} planBadge={planBadge} />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <SuggestedSteps line={line} />
            {connectors}
          </div>
          <IntegrationCatalog line={line} limit={4} />
        </div>
      </div>
    );

  const month = monthName.format(data.window.now);
  const handoffShare =
    data.conversations.current > 0
      ? Math.round((data.handoffs.current / data.conversations.current) * 100)
      : null;
  const metricsFailed = data.failed.includes("metrics");

  return (
    <div className="px-5 pt-7 pb-10 sm:px-8 sm:pt-9">
      {askLine ? <LinePickerDialog /> : null}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Genel bakış
          </h1>
          <p className="text-body mt-1">
            {membership.organization_name} için {month} ayı özeti.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/app/agent"
            className="border-line hover:border-edge inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition-colors"
          >
            <Eye aria-hidden="true" className="size-4" />
            Temsilciyi önizle
          </Link>
          <Link
            href="/app/knowledge"
            className="bg-ink inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black"
          >
            <Plus aria-hidden="true" className="size-4" />
            Kaynak ekle
          </Link>
        </div>
      </div>

      {metricsFailed ? (
        <p
          role="status"
          className="bg-amber-soft text-amber-ink mt-6 rounded-2xl px-4 py-3 text-sm"
        >
          Bu ayın sayıları şu an alınamadı; aşağıdaki kartlar ayrı ayrı
          yüklenir.
        </p>
      ) : null}

      <dl className="border-line mt-7 grid grid-cols-2 gap-y-4 border-b pb-7 lg:grid-cols-4 lg:divide-x lg:divide-line">
        <Stat
          icon={MessagesSquare}
          label="Bu ay konuşma"
          value={data.conversations.current}
          aside={<Delta metric={data.conversations} />}
        />
        <Stat
          icon={MessageCircle}
          label="Bu ay mesaj"
          value={data.messages.current}
          aside={<Delta metric={data.messages} />}
        />
        <Stat
          icon={UserRound}
          label="Müşteri adayı"
          value={data.leads.current}
          aside={<Delta metric={data.leads} />}
        />
        <Stat
          icon={Headset}
          label="Ekibe aktarılan"
          value={data.handoffs.current}
          aside={
            handoffShare !== null ? (
              <span className="bg-mist text-body rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums">
                <span className="sr-only">Konuşmaların </span>%{handoffShare}
              </span>
            ) : null
          }
        />
      </dl>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <RecentCard data={data} />
        <AgentCard data={data} />
        <QuotaCard data={data} />
      </div>

      {lineState.status === "unset" && canChoose ? <LineReminder /> : null}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SuggestedSteps line={line} />
          {connectors}
        </div>
        <IntegrationCatalog line={line} limit={4} />
      </div>

      <Link
        href="/app/analytics"
        className="bg-mist hover:bg-fog mt-4 flex flex-wrap items-center gap-5 rounded-[1.5rem] px-6 py-5 transition-colors sm:flex-nowrap"
      >
        <span className="bg-paper grid size-11 shrink-0 place-items-center rounded-full">
          <MessagesSquare aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold">Bu ayki konuşmalar</span>
          <span className="text-body block text-sm">
            {number.format(data.conversations.current)} konuşma,{" "}
            {number.format(data.messages.current)} mesaj · günlük dağılım
          </span>
        </span>
        <Sparkline
          values={data.daily}
          className="min-w-0 flex-1 basis-full sm:basis-auto"
        />
        <span className="sr-only">Analiz sayfasını aç</span>
      </Link>
    </div>
  );
}
