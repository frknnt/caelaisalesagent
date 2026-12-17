import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import {
  loadPlanSummary,
  loadPublicCatalog,
} from "@/lib/billing/catalog-repository";
import { loadOpenPlanRequest } from "@/lib/billing/plan-requests";
import { loadBillingOverview } from "@/lib/billing/repository";
import { lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";

import { AddonStore } from "../plans/_components/AddonStore";
import { BillingDashboard } from "./_components/BillingDashboard";

export const metadata: Metadata = {
  title: "Abonelik",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/billing");
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const [overview, lineState, catalog, summary, request] = await Promise.all([
    loadBillingOverview(organizationId),
    loadAssistantLine(organizationId),
    loadPublicCatalog(),
    loadPlanSummary(organizationId),
    loadOpenPlanRequest(organizationId),
  ]);
  const line = lineOrDefault(
    lineState.status === "chosen" ? lineState.line : null,
  );
  const catalogAddons =
    overview.status === "active" ? (catalog?.addons ?? []) : [];
  return (
    <div className="pt-2">
      <BillingDashboard
        overview={overview}
        monthlyKurus={
          summary?.planId === overview.planId ? summary.monthlyKurus : null
        }
        line={line}
        request={request}
        addons={
          summary &&
          overview.status !== "pending" &&
          (catalogAddons.length || summary.addons.length) ? (
            <AddonStore
              addons={catalogAddons}
              owned={summary.addons}
              canBuy={summary.canBuyAddons}
              periodEnd={summary.periodEnd}
              now={new Date().toISOString()}
            />
          ) : null
        }
      />
    </div>
  );
}
