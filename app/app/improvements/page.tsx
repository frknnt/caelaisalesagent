import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { loadAnalyticsReport } from "@/lib/analytics/repository";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  loadProposals,
  loadPublishedSchemas,
} from "@/lib/improvements/repository";
import {
  analyzeBottlenecks,
  type Bottleneck,
} from "@/lib/improvements/suggestions";
import { createClient } from "@/lib/supabase/server";

import { ImprovementsDashboard } from "./_components/ImprovementsDashboard";
import { analysisWindow } from "./window";

export const metadata: Metadata = {
  title: "Improvements",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ImprovementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/improvements");
    throw error;
  }
  const params = await searchParams;
  const organizationId = context.activeMembership.organization_id;
  const client = await createClient();
  const sites = await client
    .from("sites")
    .select("id,name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  if (sites.error) throw sites.error;
  const requested = typeof params.site === "string" ? params.site : "";
  const site =
    sites.data.find((item) => item.id === requested) ?? sites.data[0] ?? null;
  const role = context.activeMembership.role;
  if (!site)
    return (
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <h1 className="display-md">Improvements</h1>
        <p className="text-body mt-4">
          Create an active site before drafting improvements.
        </p>
      </PageContainer>
    );
  const window = analysisWindow(new Date());
  const [proposals, schemas, report] = await Promise.all([
    loadProposals(organizationId, site.id),
    loadPublishedSchemas(site.id),
    loadAnalyticsReport({
      organizationId,
      siteId: site.id,
      from: window.from,
      to: window.to,
    }),
  ]);
  const suggestions: Array<{
    schemaId: string;
    schemaName: string;
    bottlenecks: Bottleneck[];
  }> = schemas.map((schema) => ({
    schemaId: schema.id,
    schemaName: schema.name,
    bottlenecks: analyzeBottlenecks({
      report,
      definition: schema.definition,
      window: window.label,
    }),
  }));
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <ImprovementsDashboard
        site={site}
        sites={sites.data}
        notice={typeof params.notice === "string" ? params.notice : null}
        proposals={proposals}
        suggestions={suggestions}
        windowLabel={window.label}
        canManage={hasPermission(role, "conversion:manage")}
        canApproveHighRisk={role === "owner" || role === "admin"}
      />
    </PageContainer>
  );
}
