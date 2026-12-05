import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { loadAgencyPortfolio } from "@/lib/agency-workspace/repository";

import { PortfolioDashboard } from "./_components/PortfolioDashboard";

export const metadata: Metadata = {
  title: "Agency portfolio",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  try {
    await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/portfolio");
    throw error;
  }
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <PortfolioDashboard data={await loadAgencyPortfolio()} />
    </PageContainer>
  );
}
