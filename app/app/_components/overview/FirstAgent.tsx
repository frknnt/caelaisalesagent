import { ArrowUpRight, Check, Rocket } from "lucide-react";
import Link from "next/link";

import { PENDING_PLAN_NOTICE } from "@/lib/billing/pending";
import { cn } from "@/lib/cn";
import { setupSteps } from "@/lib/workspace/assistant-setup";
import type { WorkspaceOverview } from "@/lib/workspace/overview";

import { CreateAgentDialog } from "./CreateAgentDialog";

const number = new Intl.NumberFormat("tr-TR");

/** Facts that are true of the product today; no marketing estimates. */
const facts = [
  { value: String(setupSteps.length), label: "kurulum adımı" },
  { value: "7/24", label: "otomatik yanıt" },
  { value: "TR · EN", label: "widget dili" },
];

const steps = [
  {
    label: "Web sitenizden ve belgelerinizden öğretin",
    href: "/app/knowledge",
  },
  { label: "Görünümü ve davranışı ayarlayın", href: "/app/agent" },
  { label: "Sitenize tek satır kodla ekleyin", href: "/app/setup" },
];

/** Overview of a workspace without an agent: one clear way forward. */
export function FirstAgentHero({
  heading: Heading = "h2",
}: {
  heading?: "h1" | "h2";
}) {
  return (
    <section
      aria-labelledby="first-agent-title"
      className="border-line bg-paper flex min-w-0 flex-col items-center rounded-[1.5rem] border px-5 py-10 text-center sm:px-10 sm:py-14"
    >
      <span
        aria-hidden="true"
        className="border-ink grid size-24 place-items-center rounded-full border-[3px]"
      >
        <Rocket className="size-9" strokeWidth={1.75} />
      </span>
      <Heading
        id="first-agent-title"
        className="font-display mt-7 text-[1.5rem] leading-tight text-balance font-semibold tracking-tight sm:text-[2.125rem]"
      >
        İlk temsilcinizi kuralım
      </Heading>
      <p className="text-body mt-2 max-w-md">
        Onaylı bilgilerinizle yanıt veren bir AI satış temsilcisi kurun. Kod
        bilmeniz gerekmez.
      </p>

      <dl className="divide-line mt-8 grid w-full max-w-md grid-cols-3 divide-x">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0 px-2 sm:px-6">
            <dd className="font-display text-xl font-semibold whitespace-nowrap tabular-nums sm:text-[1.75rem]">
              {fact.value}
            </dd>
            <dt className="text-body mt-1 text-xs">{fact.label}</dt>
          </div>
        ))}
      </dl>

      <CreateAgentDialog label="İlk temsilcinizi kurun" />

      <ul className="mt-8 space-y-1 text-left">
        {steps.map((step) => (
          <li key={step.label}>
            <Link
              href={step.href}
              className="hover:bg-mist flex min-h-10 items-center gap-3 rounded-full px-3 text-sm transition-colors"
            >
              <span
                aria-hidden="true"
                className="bg-cael-soft text-cael-ink grid size-6 place-items-center rounded-full"
              >
                <Check className="size-3.5" />
              </span>
              {step.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const meterLabels = {
  agent: "Kullanılan temsilci",
  site: "Kullanılan site",
  message: "Bu dönem mesaj",
} as const;

/** Plan usage from billing; a missing limit reads as unlimited, never as 0. */
export function SubscriptionCard({
  quota,
  planBadge,
}: {
  quota: WorkspaceOverview["quota"];
  planBadge: string;
}) {
  return (
    <section
      aria-labelledby="subscription-title"
      className="border-line bg-paper self-start rounded-[1.5rem] border"
    >
      <div className="border-line flex flex-wrap items-center gap-2 border-b px-6 py-4">
        <h2
          id="subscription-title"
          className="mr-auto text-[1.0625rem] font-semibold tracking-tight"
        >
          Abonelik
        </h2>
        <span className="bg-amber-soft text-amber-ink rounded-full px-2.5 py-0.5 text-xs font-semibold">
          {planBadge}
        </span>
        <Link
          href="/app/billing"
          className="bg-ink inline-flex min-h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white hover:bg-black"
        >
          Yönet
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      {quota?.status === "pending" ? (
        <p
          role="note"
          className="bg-amber-soft mx-6 mt-4 rounded-2xl p-4 text-sm leading-snug"
        >
          {PENDING_PLAN_NOTICE}
        </p>
      ) : null}
      {quota ? (
        <dl className="divide-line divide-y px-6">
          {quota.meters.map((meter) => {
            const ratio =
              meter.limit && meter.limit > 0
                ? Math.min(1, meter.used / meter.limit)
                : null;
            return (
              <div key={meter.metric} className="py-4">
                <dt className="text-body flex items-baseline justify-between gap-3 text-xs">
                  <span>{meterLabels[meter.metric]}</span>
                  <span>
                    {quota.status === "pending"
                      ? "Plan bekliyor"
                      : meter.limit === null
                        ? "Limitsiz"
                        : `${number.format(Math.max(0, meter.limit - meter.used))} kaldı`}
                  </span>
                </dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">
                  {number.format(meter.used)}
                  {quota.status !== "pending" && meter.limit !== null ? (
                    <span className="text-body text-base font-normal">
                      {" "}
                      / {number.format(meter.limit)}
                    </span>
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="bg-mist mt-2 block h-1.5 overflow-hidden rounded-full"
                  >
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        ratio === null
                          ? "bg-ink w-0"
                          : ratio >= 1
                            ? "bg-rose-ink"
                            : "bg-ink",
                      )}
                      style={
                        ratio === null
                          ? undefined
                          : { width: `${ratio * 100}%` }
                      }
                    />
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="text-body px-6 py-5 text-sm">
          Kullanım bilgisi şu an alınamadı. Plan ve kullanım sayfasından kontrol
          edebilirsiniz.
        </p>
      )}
    </section>
  );
}
