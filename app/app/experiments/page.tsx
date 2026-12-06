import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadExperiments } from "@/lib/experiments/repository";
import { analyzeExperiment } from "@/lib/experiments/stats";
import { createClient } from "@/lib/supabase/server";
import { ExperimentsDashboard } from "./_components/ExperimentsDashboard";

export const metadata: Metadata = {
  title: "Experiments",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ExperimentsPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/experiments");
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const client = await createClient();
  const [experiments, sites] = await Promise.all([
    loadExperiments(organizationId),
    client
      .from("sites")
      .select("id,name")
      .eq("organization_id", organizationId)
      .order("name"),
  ]);
  if (sites.error) throw sites.error;
  const role = context.activeMembership.role;
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <ExperimentsDashboard
        experiments={experiments.map((experiment) => ({
          experiment,
          analysis: analyzeExperiment({
            primaryMetric: experiment.primaryMetric,
            minSamplePerVariant: experiment.minSamplePerVariant,
            stats: experiment.stats,
          }),
        }))}
        sites={sites.data ?? []}
        canManage={hasPermission(role, "conversion:manage")}
        canApprove={role === "owner" || role === "admin"}
      />
    </PageContainer>
  );
}
