import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { loadBillingOverview } from "@/lib/billing/repository";

import { BillingDashboard } from "./_components/BillingDashboard";

export const metadata: Metadata = {
  title: "Plan ve kullanım",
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
  const overview = await loadBillingOverview(
    context.activeMembership.organization_id,
  );
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <BillingDashboard overview={overview} />
    </PageContainer>
  );
}
