import { parseAnalyticsDateRange } from "@/lib/analytics/date-range";
import { loadAnalyticsReport } from "@/lib/analytics/repository";
import { reportToCsv } from "@/lib/analytics/report";
import { requireAuthorization } from "@/lib/auth/guard";
import { loadPlanFeatures } from "@/lib/billing/plan-features";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const context = await requireAuthorization("content:read");
  const features = await loadPlanFeatures(
    await createClient(),
    context.activeMembership.organization_id,
  );
  if (!features.insights)
    return Response.json(
      { error: "plan_feature_locked", feature: "insights" },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  const url = new URL(request.url);
  const range = parseAnalyticsDateRange({
    month: url.searchParams.get("month") ?? undefined,
    timezone: url.searchParams.get("timezone") ?? undefined,
  });
  const report = await loadAnalyticsReport({
    organizationId: context.activeMembership.organization_id,
    from: range.from,
    to: range.to,
  });
  return new Response(`\uFEFF${reportToCsv(report)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="cael-analytics-${range.month}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
