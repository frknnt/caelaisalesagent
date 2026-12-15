import { PlanCatalog } from "@/components/pricing/PlanCatalog";
import { publishedPlans, type PlanCatalogData } from "@/lib/billing/catalog";
import type { PlanSummary } from "@/lib/billing/catalog-repository";
import type { LineDefinition } from "@/lib/workspace/assistant-line";

import { AddonStore } from "./AddonStore";

export function PlansView({
  line,
  catalog = null,
  summary = null,
  now,
}: {
  line: LineDefinition;
  catalog?: PlanCatalogData | null;
  summary?: PlanSummary | null;
  /** Server time for the expiry warning; defaults to now. */
  now?: string;
}) {
  const plans = publishedPlans(catalog);
  const addons = catalog?.addons ?? [];
  return (
    <PlanCatalog
      initialLine={line.key}
      freeCta={{ label: "Ücretsiz devam et", href: "/app" }}
      changeLineHref="/app/business"
      catalog={plans}
      {...(summary ? { currentPlanId: summary.planId } : {})}
      addonsSection={
        summary && (plans || addons.length || summary.addons.length) ? (
          <AddonStore
            addons={addons}
            owned={summary.addons}
            canBuy={summary.canBuyAddons}
            periodEnd={summary.periodEnd}
            now={now ?? new Date().toISOString()}
          />
        ) : undefined
      }
      heading={
        <>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Planınızı seçin
          </h1>
          <p className="text-body mt-1">
            {summary?.planName
              ? `Şu an ${summary.planName} planındasınız. `
              : ""}
            {line.label} hattı için planlar. Her hesap ücretsiz planla başlar.
          </p>
        </>
      }
    />
  );
}
