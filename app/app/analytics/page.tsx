import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { loadConversationStats } from "@/lib/analytics/conversation-stats-repository";
import { parseAnalyticsDateRange } from "@/lib/analytics/date-range";
import { loadAnalyticsReport } from "@/lib/analytics/repository";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { AnalyticsDashboard } from "./_components/AnalyticsDashboard";
import { ConversationStatsPanel } from "./_components/ConversationStatsPanel";

export const metadata: Metadata = {
  title: "Analizler",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/analytics");
    throw error;
  }
  const params = await searchParams;
  const range = parseAnalyticsDateRange({
    month: typeof params.month === "string" ? params.month : undefined,
    timezone: typeof params.timezone === "string" ? params.timezone : undefined,
  });
  const scope = {
    organizationId: context.activeMembership.organization_id,
    from: range.from,
    to: range.to,
  };
  const [report, stats] = await Promise.all([
    loadAnalyticsReport(scope),
    loadConversationStats({
      ...scope,
      canSeeConnectors: ["owner", "admin", "sales"].includes(
        context.activeMembership.role,
      ),
    }),
  ]);
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <AnalyticsDashboard
        report={report}
        month={range.month}
        timezone={range.timezone}
        stats={<ConversationStatsPanel stats={stats} />}
      />
    </PageContainer>
  );
}
