import { parseAnalyticsDateRange } from "@/lib/analytics/date-range";
import { loadAnalyticsReport } from "@/lib/analytics/repository";
import { reportToCsv } from "@/lib/analytics/report";
import { requireAuthorization } from "@/lib/auth/guard";

export async function GET(request: Request) {
  const context = await requireAuthorization("content:read");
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
