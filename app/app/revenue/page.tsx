import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { parseAnalyticsDateRange } from "@/lib/analytics/date-range";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { loadRevenueReport } from "@/lib/revenue/repository";
import { RevenueDashboard } from "./_components/RevenueDashboard";

export const metadata: Metadata = {
  title: "Revenue",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function RevenuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/revenue");
    throw error;
  }
  const params = await searchParams;
  const range = parseAnalyticsDateRange({
    month: typeof params.month === "string" ? params.month : undefined,
    timezone: typeof params.timezone === "string" ? params.timezone : undefined,
  });
  const report = await loadRevenueReport({
    organizationId: context.activeMembership.organization_id,
    from: range.from,
    to: range.to,
  });
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <RevenueDashboard
        report={report}
        month={range.month}
        timezone={range.timezone}
      />
    </PageContainer>
  );
}
