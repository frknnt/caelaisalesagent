import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadPublicCatalog } from "@/lib/billing/catalog-repository";
import { loadOpenPlanRequest } from "@/lib/billing/plan-requests";
import { loadBillingOverview } from "@/lib/billing/repository";
import { lineDefinitions, lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";

import { PlansView } from "./_components/PlansView";

export const metadata: Metadata = {
  title: "Planlar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PlansPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/plans");
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const [state, catalog, overview, request] = await Promise.all([
    loadAssistantLine(organizationId),
    loadPublicCatalog(),
    loadBillingOverview(organizationId),
    loadOpenPlanRequest(organizationId),
  ]);
  if (state.status === "error") throw new Error("assistant_line_unavailable");
  const line =
    lineDefinitions[
      lineOrDefault(state.status === "chosen" ? state.line : null)
    ];

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <PlansView
        line={line}
        catalog={catalog}
        currentPlanId={overview.planId}
        planName={overview.planName}
        pending={overview.status === "pending"}
        request={request}
        canRequest={hasPermission(
          context.activeMembership.role,
          "organization:update",
        )}
      />
    </PageContainer>
  );
}
