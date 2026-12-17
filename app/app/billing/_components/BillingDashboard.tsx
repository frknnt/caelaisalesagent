import Link from "next/link";
import type { ReactNode } from "react";

import { formatPlanPrice } from "@/lib/billing/catalog";
import { PENDING_PLAN_NOTICE } from "@/lib/billing/pending";
import type { PlanRequest } from "@/lib/billing/plan-requests";
import type { BillingOverview, BillingUsage } from "@/lib/billing/types";
import { cn } from "@/lib/cn";
import {
  DEFAULT_LINE,
  lineDefinitions,
  type AssistantLine,
} from "@/lib/workspace/assistant-line";

const STATUS_LABELS: Record<string, string> = {
  pending: "Plan bekliyor",
  active: "Aktif",
  grace: "Ek süre",
  paused: "Duraklatıldı",
  cancelled: "İptal edildi",
};

const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-soft text-amber-ink",
  active: "bg-cael-soft text-cael-ink",
  grace: "bg-amber-soft text-amber-ink",
  paused: "bg-mist text-body",
  cancelled: "bg-rose-soft text-rose-ink",
};

const METRIC_LABELS: Record<string, string> = {
  credits: "Kredi (bu dönem)",
  agent: "Temsilci",
  site: "Site",
  message: "Mesaj (bu dönem)",
  seat: "Kullanıcı",
  connector: "Bağlantı",
  ingestion: "Kaynak işleme (bu dönem)",
  storage: "Depolama",
};

// Billing periods are whole UTC months; read their dates in UTC so the last
// day is not pushed into the next month.
const longDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const requestDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Istanbul",
});
const count = new Intl.NumberFormat("tr-TR");

function amount(item: BillingUsage, value: number) {
  if (item.metric !== "storage") return count.format(value);
  return new Intl.NumberFormat("tr-TR", {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 1,
  }).format(value / 1_048_576);
}

/**
 * Subscription page: the current plan, this period, usage against the plan
 * and add-ons. Choosing another plan happens on /app/plans as a request.
 */
export function BillingDashboard({
  overview,
  monthlyKurus = null,
  line = DEFAULT_LINE,
  request = null,
  addons,
}: {
  overview: BillingOverview;
  monthlyKurus?: number | null;
  line?: AssistantLine;
  request?: PlanRequest | null;
  /** The add-on section (purchase for owners and admins). */
  addons?: ReactNode;
}) {
  const lineDefinition = lineDefinitions[line];
  const pending = overview.status === "pending";
  const periodEnd = new Date(overview.periodEnd);
  // The period ends at midnight of the next one: show its last day.
  const lastDay = new Date(periodEnd.getTime() - 1);
  const usage = overview.usage.filter((item) => item.metric in METRIC_LABELS);

  return (
    <div className="border-line bg-paper shadow-card rounded-[1.5rem] border p-5 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <span className="bg-amber-soft text-amber-ink rounded-full px-3 py-0.5 text-xs font-semibold">
          {lineDefinition.label}
          {!pending && ` · ${overview.planName}`}
        </span>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
            STATUS_TONE[overview.status] ?? "bg-mist text-body",
          )}
        >
          {STATUS_LABELS[overview.status] ?? overview.status}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Abonelik
          </h1>
          {!pending && (
            <p className="mt-2 text-sm">
              {overview.billingMode === "manual_invoice"
                ? "Manuel fatura"
                : "Ödeme sağlayıcısı"}
              {monthlyKurus !== null &&
                ` · ${formatPlanPrice(monthlyKurus)}${monthlyKurus ? " / ay" : ""}`}
            </p>
          )}
          <p className="text-body mt-1 max-w-2xl text-sm">
            {pending
              ? "Plan atanınca kullanım dönemi o ay başlar."
              : `Bu dönem ${shortDate.format(new Date(overview.periodStart))} – ${longDate.format(lastDay)}. Dönem ${longDate.format(periodEnd)} tarihinde yenilenir.`}
          </p>
        </div>
        <Link
          href="/app/plans"
          className="focus-ring border-line hover:border-edge inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold"
        >
          {pending ? "Plan talep et" : "Planları gör"}
        </Link>
      </div>

      {pending ? (
        <p
          role="note"
          className="bg-amber-soft mt-4 max-w-2xl rounded-2xl p-4 text-sm leading-snug"
        >
          {PENDING_PLAN_NOTICE}
        </p>
      ) : null}

      {request ? (
        <p
          role="status"
          className="bg-cael-soft mt-4 max-w-2xl rounded-2xl p-4 text-sm leading-snug"
        >
          <span className="font-semibold">{request.planName}</span> planı için
          talebiniz {requestDate.format(new Date(request.createdAt))} tarihinde
          gönderildi. Cael ekibi onaylayınca aboneliğiniz güncellenir.
        </p>
      ) : null}

      <section aria-labelledby="usage-title" className="mt-8">
        <h2
          id="usage-title"
          className="text-[1.0625rem] font-semibold tracking-tight"
        >
          Kullanım
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {usage.map((item) => {
            const ceiling =
              item.hardLimit === null
                ? null
                : item.hardLimit + item.graceAmount;
            const percent =
              ceiling && ceiling > 0
                ? Math.min(100, (item.used / ceiling) * 100)
                : 0;
            const label = METRIC_LABELS[item.metric]!;
            return (
              <li
                key={item.metric}
                className="border-line rounded-[1.25rem] border p-4"
              >
                <p className="text-body text-sm">{label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {amount(item, item.used)}
                  {!pending && (
                    <span className="text-body ml-1.5 text-sm font-normal">
                      / {ceiling === null ? "sınırsız" : amount(item, ceiling)}
                    </span>
                  )}
                </p>
                {!pending && ceiling !== null && ceiling > 0 ? (
                  <div
                    role="meter"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={ceiling}
                    aria-valuenow={Math.min(item.used, ceiling)}
                    className="bg-mist mt-3 h-2 overflow-hidden rounded-full"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full",
                        percent >= 90 ? "bg-rose-ink" : "bg-ink",
                      )}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                ) : null}
                {!pending && item.metric === "credits" && ceiling !== null ? (
                  <p className="text-body mt-2 text-sm tabular-nums">
                    Kalan {count.format(Math.max(0, ceiling - item.used))} kredi
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        {!pending &&
          (overview.alerts.length ? (
            <ul className="mt-4 space-y-2">
              {overview.alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="bg-amber-soft rounded-2xl px-4 py-3 text-sm"
                >
                  {METRIC_LABELS[alert.metric] ?? alert.metric}:{" "}
                  {alert.kind === "hard_limit"
                    ? "plan sınırına ulaşıldı"
                    : "uyarı eşiği geçildi"}{" "}
                  ({count.format(alert.used)} / {count.format(alert.threshold)})
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-body">Açık kullanım uyarısı yok.</p>
          ))}
      </section>

      {addons}
    </div>
  );
}
