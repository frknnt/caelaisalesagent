import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadAppearance } from "@/lib/workspace/widget-appearance-repository";

import { SettingsPageHeader } from "../_components/SettingsPageHeader";
import { AppearanceForm } from "./_components/AppearanceForm";

export const metadata: Metadata = {
  title: "Widget görünümü",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AppearancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/appearance");
    throw error;
  }
  const params = await searchParams;
  const requested = typeof params.site === "string" ? params.site : "";
  const page = await loadAppearance(
    context.activeMembership.organization_id,
    requested,
  );
  if (!page) redirect("/app");

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={page.site.name}
        title="Widget görünümü"
        description="Ziyaretçilerin sitenizde gördüğü sohbet düğmesi ve penceresi. Kaydettiğinizde canlı widget'a da uygulanır."
        sites={page.sites}
        activeSiteId={page.site.id}
        basePath="/app/appearance"
      />

      <AppearanceForm
        // A new site starts from its own saved values.
        key={page.site.id}
        siteId={page.site.id}
        agentName={page.agentName ?? page.site.name}
        welcome={page.welcome ?? ""}
        initial={page.look}
        canEdit={hasPermission(context.activeMembership.role, "agent:manage")}
      />
    </PageContainer>
  );
}
