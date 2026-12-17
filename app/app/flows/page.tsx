import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  loadCanvas,
  loadReferences,
  loadSchemas,
} from "@/lib/flow-canvas/repository";
import { loadTemplates } from "@/lib/flow-marketplace/repository";
import { createClient } from "@/lib/supabase/server";

import {
  SettingsPageHeader,
  settingsPill,
} from "../_components/SettingsPageHeader";
import { FlowCanvasEditor } from "./_components/FlowCanvasEditor";
import { NoticeBanner } from "./_components/NoticeBanner";

export const metadata: Metadata = {
  title: "Akış tasarımı",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function FlowsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/flows");
    throw error;
  }
  const params = await searchParams;
  const organizationId = context.activeMembership.organization_id;
  const role = context.activeMembership.role;
  const client = await createClient();
  const sites = await client
    .from("sites")
    .select("id,name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  if (sites.error) throw sites.error;
  const site =
    sites.data.find((item) => item.id === params.site) ?? sites.data[0] ?? null;
  const notice = typeof params.notice === "string" ? params.notice : null;
  if (!site)
    return (
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <h1 className="display-md">Akış tasarımı</h1>
        <p className="text-body mt-4">
          Akış tasarlamadan önce etkin bir site oluşturun.
        </p>
      </PageContainer>
    );
  const schemas = await loadSchemas(site.id);
  const schema =
    schemas.find((item) => item.id === params.schema) ?? schemas[0] ?? null;
  const [canvas, references, templates] = await Promise.all([
    schema ? loadCanvas(schema) : Promise.resolve(null),
    loadReferences(organizationId, site.id),
    loadTemplates(organizationId),
  ]);
  const canManage = hasPermission(role, "conversion:manage");
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div className="space-y-6">
        <SettingsPageHeader
          siteName={site.name}
          title="Akış tasarımı"
          description="Form adımlarını, koşulları ve eylemleri görsel olarak düzenleyin. Kaydettiğiniz değişiklikler yayınlanana kadar ziyaretçilere gösterilmez."
          sites={sites.data}
          activeSiteId={site.id}
          basePath="/app/flows"
          actions={
            <Link
              className={`${settingsPill} border-line hover:border-edge`}
              href={`/app/flows/marketplace?site=${site.id}`}
            >
              Şablon pazarı
            </Link>
          }
        />
        <NoticeBanner code={notice} />
        {schemas.length ? (
          <section className="border-line rounded-[1.25rem] border bg-paper p-4 sm:p-5">
            <p className="text-body mb-3 text-xs font-semibold tracking-[0.08em] uppercase">
              Düzenlenecek form
            </p>
            <nav aria-label="Formlar" className="flex flex-wrap gap-2">
              {schemas.map((item) => (
                <Link
                  key={item.id}
                  className={`${settingsPill} ${
                    item.id === schema?.id
                      ? "border-ink bg-mist"
                      : "border-line hover:border-edge"
                  }`}
                  aria-current={item.id === schema?.id ? "page" : undefined}
                  href={`/app/flows?site=${site.id}&schema=${item.id}`}
                >
                  {item.name}
                </Link>
              ))}
            </nav>
          </section>
        ) : (
          <div className="rounded-card border-line bg-paper border p-6">
            <p className="text-body">
              Bu sitede henüz form yok. Bir formu{" "}
              <Link className="text-link" href="/app/conversions">
                dönüşüm formları
              </Link>{" "}
              bölümünde oluşturun veya{" "}
              <Link
                className="text-link"
                href={`/app/flows/marketplace?site=${site.id}`}
              >
                şablon pazarından
              </Link>{" "}
              bir şablon kopyalayın.
            </p>
          </div>
        )}
        {schema && !canvas ? (
          <div className="rounded-card border-line bg-paper border p-6">
            <p className="text-body">
              Bu formun akış tasarımında açılabilecek bir sürümü yok.
            </p>
          </div>
        ) : null}
        {canvas ? (
          <FlowCanvasEditor
            key={canvas.version.id}
            siteId={site.id}
            canvas={canvas}
            references={references}
            canManage={canManage}
            canPublishPublic={role === "owner" || role === "admin"}
            ownTemplates={templates
              .filter((item) => item.ownTemplate)
              .map((item) => ({
                id: item.id,
                name: item.name,
                visibility: item.visibility,
              }))}
          />
        ) : null}
      </div>
    </PageContainer>
  );
}
