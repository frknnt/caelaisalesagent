import { PlanCatalog } from "@/components/pricing/PlanCatalog";
import { PENDING_PLAN_NOTICE } from "@/lib/billing/pending";
import type { BillingOverview } from "@/lib/billing/types";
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

const shortDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

export function BillingDashboard({
  overview,
  line = DEFAULT_LINE,
}: {
  overview: BillingOverview;
  line?: AssistantLine;
}) {
  const planName =
    overview.planName === "Manual invoice"
      ? "Manuel fatura"
      : overview.planName;
  const lineDefinition = lineDefinitions[line];

  return (
    <div className="border-line bg-paper shadow-card rounded-[1.5rem] border p-5 sm:p-8">
      <PlanCatalog
        initialLine={line}
        selectableLine
        freeCta={{ label: "Ücretsiz devam et", href: "/app" }}
        changeLineHref="/app/business"
        heading={
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-amber-soft text-amber-ink rounded-full px-3 py-0.5 text-xs font-semibold">
                {lineDefinition.label} · {planName}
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
            <h1 className="font-display mt-3 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
              Planınızı seçin
            </h1>
            <p className="text-body mt-1 max-w-2xl text-sm">
              Mevcut dönem {shortDate.format(new Date(overview.periodEnd))}{" "}
              tarihinde yenilenir. İhtiyacınız büyüdüğünde planı
              genişletebilirsiniz.
            </p>
            {overview.status === "pending" ? (
              <p
                role="note"
                className="bg-amber-soft mt-3 max-w-2xl rounded-2xl p-4 text-sm leading-snug"
              >
                {PENDING_PLAN_NOTICE}
              </p>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
