import { Check } from "lucide-react";

import {
  cardLimitMetrics,
  formatPlanPrice,
  limitValue,
} from "@/lib/billing/catalog";
import { cn } from "@/lib/cn";
import type { AdminPlan } from "@/lib/platform/repository";

/** The plan card as a visitor would see it, from the saved values. */
export function PlanPreview({ plan }: { plan: AdminPlan }) {
  const dark = plan.recommended;
  return (
    <div
      className={cn(
        "rounded-[1.625rem] border p-6",
        dark
          ? "border-night bg-night text-white"
          : "border-line bg-paper text-ink",
      )}
    >
      {plan.visibility === "hidden" ? (
        <p
          className={cn(
            "mb-3 text-xs",
            dark ? "text-white/70" : "text-violet-ink",
          )}
        >
          Gizli plan: sitede görünmez, yalnız atanan müşteri görür.
        </p>
      ) : null}
      <p className="font-display text-xl font-semibold">{plan.name}</p>
      {plan.audience ? (
        <p className={cn("text-sm", dark ? "text-white/70" : "text-body")}>
          {plan.audience}
        </p>
      ) : null}
      <p className="mt-4 text-2xl font-semibold tracking-tight">
        {plan.monthly_kurus === null
          ? "—"
          : formatPlanPrice(plan.monthly_kurus)}
        {plan.monthly_kurus ? (
          <span
            className={cn(
              "text-sm font-normal",
              dark ? "text-white/70" : "text-body",
            )}
          >
            {" "}
            / ay
          </span>
        ) : null}
      </p>
      {plan.trial_days ? (
        <p className={cn("text-sm", dark ? "text-white/70" : "text-body")}>
          {plan.trial_days} gün ücretsiz deneme
        </p>
      ) : null}
      {plan.description ? (
        <p className={cn("mt-3 text-sm", dark ? "text-white/80" : "text-body")}>
          {plan.description}
        </p>
      ) : null}
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {cardLimitMetrics.map(([metric, label]) => (
          <div key={metric} className="contents">
            <dt className={dark ? "text-white/70" : "text-body"}>{label}</dt>
            <dd className="text-right font-medium">
              {limitValue(plan.limits[metric])}
            </dd>
          </div>
        ))}
      </dl>
      {plan.features.length ? (
        <ul className="mt-4 grid gap-2 text-sm">
          {plan.features.map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check
                aria-hidden="true"
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  dark ? "text-cyan" : "text-mint-ink",
                )}
              />
              {feature}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
