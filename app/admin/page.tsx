import type { Metadata } from "next";
import {
  ArrowRight,
  Building2,
  CircleCheck,
  FlaskConical,
  Gauge,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  MessagesSquare,
  ShieldAlert,
  SlidersHorizontal,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { requirePlatformSection } from "@/lib/platform/guard";
import {
  listActionLog,
  listMarketplaceQueue,
  listOrganizations,
  listPilotSites,
  listPlanRequests,
  listReleaseGateReports,
  listSupportGrants,
  type OrganizationRow,
} from "@/lib/platform/repository";
import { canOpenSection } from "@/lib/platform/roles";
import { cn } from "@/lib/cn";

import { actionLabels } from "./_components/labels";
import {
  AdminHeader,
  Avatar,
  EmptyState,
  Meter,
  Notice,
  SectionCard,
  StatTile,
  formatDateTime,
} from "./_components/ui";

export const metadata: Metadata = { title: "Genel bakış" };
export const dynamic = "force-dynamic";

const numberFormat = new Intl.NumberFormat("tr-TR");
const todayFormat = new Intl.DateTimeFormat("tr-TR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

/** A read the role may not open, or one that failed, yields `null`. */
async function optional<T>(allowed: boolean, read: () => Promise<T>) {
  if (!allowed) return null;
  try {
    return await read();
  } catch {
    return null;
  }
}

function hoursUntil(value: string) {
  return (new Date(value).getTime() - Date.now()) / 3_600_000;
}

function today() {
  return todayFormat.format(new Date());
}

const planColours = [
  "bg-cael",
  "bg-violet",
  "bg-mint",
  "bg-amber",
  "bg-cyan",
  "bg-haze",
];

function planShares(organizations: OrganizationRow[]) {
  const counts = new Map<string, number>();
  for (const org of organizations) {
    const plan = org.plan_name ?? org.plan_id ?? "Abonelik yok";
    counts.set(plan, (counts.get(plan) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count], index) => ({
      name,
      count,
      share: organizations.length ? count / organizations.length : 0,
      colour: planColours[Math.min(index, planColours.length - 1)] ?? "",
    }));
}

type Attention = {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  detail: ReactNode;
  href: string;
  cta: string;
};

function AttentionList({ items }: { items: Attention[] }) {
  if (items.length === 0)
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-mint-soft px-4 py-4 text-mint-ink">
        <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
        <p className="text-sm font-medium">
          Şu an ilgilenmeniz gereken bir şey yok.
        </p>
      </div>
    );
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0"
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              item.tone,
            )}
          >
            <item.icon aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-[11rem] flex-1">
            <span className="block font-medium text-ink">{item.title}</span>
            <span className="block text-sm text-body">{item.detail}</span>
          </span>
          <Link
            href={item.href}
            className="focus-ring ml-14 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-edge px-4 text-sm font-medium text-ink hover:bg-mist sm:ml-0"
          >
            {item.cta}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const context = await requirePlatformSection("overview", "/admin");
  const params = await searchParams;
  const role = context.role;
  const [organizations, queue, grants, reports, pilots, log, planRequests] =
    await Promise.all([
      listOrganizations(null),
      optional(canOpenSection(role, "marketplace"), listMarketplaceQueue),
      optional(canOpenSection(role, "support"), listSupportGrants),
      optional(canOpenSection(role, "releaseGate"), listReleaseGateReports),
      optional(canOpenSection(role, "pilot"), listPilotSites),
      optional(true, () => listActionLog(null)),
      optional(canOpenSection(role, "customers"), () => listPlanRequests()),
    ]);

  const conversations = organizations.reduce(
    (sum, org) => sum + org.conversations_30d,
    0,
  );
  const activeSubscriptions = organizations.filter(
    (org) => org.subscription_status === "active",
  ).length;
  const atLimit = organizations.filter((org) => org.limits_reached > 0);
  const overrides = organizations.reduce(
    (sum, org) => sum + org.active_overrides,
    0,
  );
  const pending = queue?.filter((item) => item.review_status === "pending");
  const openGrants = grants?.filter((grant) => grant.active);
  const failedReports = reports?.filter((report) => !report.passed);
  const criticalPilots = pilots?.filter((site) => site.critical_issues > 0);

  const attention: Attention[] = [
    ...(planRequests ?? []).slice(0, 5).map((request) => ({
      key: `plan-request-${request.request_id}`,
      icon: Inbox,
      tone: "bg-cael-soft text-cael-ink",
      title: `${request.organization_name} ${request.plan_name} planını istiyor`,
      detail: `Şu anki plan: ${request.current_plan_name}${request.subscription_status === "pending" ? " · plan bekliyor" : ""}`,
      href: `/admin/customers/${request.organization_id}`,
      cta: "Talebi incele",
    })),
    ...atLimit.slice(0, 3).map((org) => ({
      key: `limit-${org.organization_id}`,
      icon: TriangleAlert,
      tone: "bg-amber-soft text-amber-ink",
      title: `${org.name} limitine ulaştı`,
      detail: `${org.slug} · ${org.limits_reached} limit dolu · ${org.plan_name ?? "planı yok"}`,
      href: `/admin/customers/${org.organization_id}`,
      cta: "Müşteriyi aç",
    })),
    ...(pending?.length
      ? [
          {
            key: "templates",
            icon: LayoutTemplate,
            tone: "bg-violet-soft text-violet-ink",
            title: `${pending.length} şablon onay bekliyor`,
            detail:
              "Taramadan geçen sürümler yayın için incelemenizi bekliyor.",
            href: "/admin/marketplace",
            cta: "İncele",
          },
        ]
      : []),
    ...(failedReports?.length
      ? [
          {
            key: "release",
            icon: ShieldAlert,
            tone: "bg-rose-soft text-rose-ink",
            title: `${failedReports.length} yayın kapısı raporu geçmedi`,
            detail:
              "Eşiğin altında kalan ya da kritik ihlal içeren değerlendirmeler.",
            href: "/admin/release-gate",
            cta: "Raporlar",
          },
        ]
      : []),
    ...(criticalPilots?.length
      ? [
          {
            key: "pilot",
            icon: FlaskConical,
            tone: "bg-rose-soft text-rose-ink",
            title: `${criticalPilots.length} pilot sitede kritik sorun`,
            detail: criticalPilots
              .slice(0, 3)
              .map((site) => site.site_name)
              .join(", "),
            href: "/admin/pilot",
            cta: "Pilotu aç",
          },
        ]
      : []),
    ...(openGrants ?? [])
      .filter((grant) => hoursUntil(grant.expires_at) < 24)
      .slice(0, 2)
      .map((grant) => ({
        key: `grant-${grant.grant_id}`,
        icon: LifeBuoy,
        tone: "bg-cyan-soft text-cyan-ink",
        title: `${grant.organization_name} destek erişimi bitiyor`,
        detail: `Bitiş ${formatDateTime(grant.expires_at)}`,
        href: "/admin/support",
        cta: "Destek",
      })),
  ];

  const shares = planShares(organizations);
  const busiest = [...organizations]
    .sort((a, b) => b.conversations_30d - a.conversations_30d)
    .slice(0, 5);
  const topCount = Math.max(1, busiest[0]?.conversations_30d ?? 0);
  const recent = (log ?? []).slice(0, 5);

  return (
    <>
      <AdminHeader
        icon={LayoutDashboard}
        eyebrow={today()}
        title="Genel bakış"
        description="Müşterilerin durumu, dikkat isteyen işler ve son yönetim işlemleri."
      />
      {params.denied ? (
        <Notice tone="error">Rolünüz o bölümü açamaz.</Notice>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          icon={Building2}
          label="Müşteri"
          value={numberFormat.format(organizations.length)}
          hint={`${activeSubscriptions} aktif abonelik`}
          href="/admin/customers"
        />
        <StatTile
          icon={MessagesSquare}
          tone="violet"
          label="Konuşma · son 30 gün"
          value={numberFormat.format(conversations)}
          hint="Tüm müşteri siteleri"
        />
        <StatTile
          icon={Gauge}
          tone={atLimit.length ? "amber" : "mint"}
          label="Limiti dolan müşteri"
          value={numberFormat.format(atLimit.length)}
          hint={
            atLimit.length
              ? "Plan veya limit görüşmesi"
              : "Hepsi sınırın altında"
          }
          href="/admin/customers"
        />
        <StatTile
          icon={SlidersHorizontal}
          tone="cyan"
          label="Etkin özel limit"
          value={numberFormat.format(overrides)}
          hint={
            openGrants
              ? `${openGrants.length} açık destek erişimi`
              : "Plan dışı tanımlar"
          }
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <SectionCard
          index="01"
          title="Dikkat gerektirenler"
          aside={attention.length ? `${attention.length} konu` : null}
        >
          <AttentionList items={attention} />
        </SectionCard>

        <SectionCard index="02" title="Plan dağılımı">
          {shares.length === 0 ? (
            <EmptyState title="Henüz müşteri yok" />
          ) : (
            <>
              <div
                aria-hidden="true"
                className="flex h-3 w-full gap-1 overflow-hidden rounded-full"
              >
                {shares.map((plan) => (
                  <span
                    key={plan.name}
                    className={cn("h-full rounded-full", plan.colour)}
                    style={{ width: `${Math.max(2, plan.share * 100)}%` }}
                  />
                ))}
              </div>
              <ul className="mt-5 space-y-3">
                {shares.map((plan) => (
                  <li
                    key={plan.name}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2.5 shrink-0 rounded-full",
                          plan.colour,
                        )}
                      />
                      <span className="truncate text-ink">{plan.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-body">
                      <span className="font-medium text-ink">{plan.count}</span>{" "}
                      müşteri · %{Math.round(plan.share * 100)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SectionCard>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <SectionCard index="03" title="En aktif müşteriler" aside="Son 30 gün">
          {busiest.length === 0 ? (
            <EmptyState title="Henüz müşteri yok" />
          ) : (
            <ol className="space-y-4">
              {busiest.map((org) => (
                <li
                  key={org.organization_id}
                  className="flex items-center gap-3"
                >
                  <Avatar name={org.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <Link
                        href={`/admin/customers/${org.organization_id}`}
                        className="focus-ring truncate rounded font-medium text-ink hover:underline"
                      >
                        {org.name}
                      </Link>
                      <span className="shrink-0 text-sm tabular-nums text-body">
                        {numberFormat.format(org.conversations_30d)} konuşma
                      </span>
                    </span>
                    <Meter
                      tone="plain"
                      value={org.conversations_30d}
                      max={topCount}
                      className="mt-2"
                    />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>

        <SectionCard
          index="04"
          title="Son yönetim işlemleri"
          aside={
            <Link
              href="/admin/log"
              className="focus-ring rounded font-medium text-ink underline underline-offset-4"
            >
              Tümü
            </Link>
          }
        >
          {log === null ? (
            <p className="text-sm text-body">İşlem kaydı alınamadı.</p>
          ) : recent.length === 0 ? (
            <EmptyState title="Henüz yönetim işlemi yok" />
          ) : (
            <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[0.3125rem] before:w-px before:bg-line">
              {recent.map((entry) => (
                <li key={entry.action_id} className="relative pl-6">
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 left-0 size-2.5 rounded-full border-2 border-paper bg-cael ring-1 ring-cael/30"
                  />
                  <p className="text-sm font-medium text-ink">
                    {actionLabels[entry.action] ?? entry.action}
                    {entry.organization_name ? (
                      <span className="font-normal text-body">
                        {" "}
                        · {entry.organization_name}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-body">
                    {entry.staff_name ?? "Operatör"} ·{" "}
                    {formatDateTime(entry.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </div>
    </>
  );
}
