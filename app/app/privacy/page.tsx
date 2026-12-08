import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { loadPrivacyOverview } from "@/lib/privacy/repository";

import { PrivacyDashboard } from "./_components/PrivacyDashboard";

export const metadata: Metadata = {
  title: "Gizlilik ve veri hakları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  let context;
  try {
    context = await requireAuthorization("privacy:manage");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/privacy");
    if (error instanceof AuthorizationError)
      return (
        <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
          <section
            className="rounded-card border-line bg-paper border p-7"
            role="alert"
          >
            <p className="text-label text-accent">Gizlilik ve veri hakları</p>
            <h1 className="display-sm mt-2">
              Sahip veya yönetici rolü gerekli
            </h1>
            <p className="text-body mt-3">
              İlgili kişi talepleri, veri saklama ve destek erişimi kuruluş
              sahipleri ile yöneticileri tarafından yönetilir.
            </p>
          </section>
        </PageContainer>
      );
    throw error;
  }
  const overview = await loadPrivacyOverview(
    context.activeMembership.organization_id,
  );
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <PrivacyDashboard overview={overview} />
    </PageContainer>
  );
}
