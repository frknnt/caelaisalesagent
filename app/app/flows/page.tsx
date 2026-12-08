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

import { FlowCanvasEditor } from "./_components/FlowCanvasEditor";
import { NoticeBanner } from "./_components/NoticeBanner";

export const metadata: Metadata = {
  title: "Akış tasarımı",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const pill =
  "focus-ring border-line inline-flex min-h-11 items-center rounded-full border px-4 text-sm aria-[current=page]:font-semibold aria-[current=page]:border-black";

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
        <header>
          <p className="text-label text-accent">Gelişmiş akış tasarımı</p>
          <h1 className="display-md mt-2 font-normal">Akış tasarımı</h1>
          <p className="text-body mt-3 max-w-2xl">
            Dönüşüm formlarınızı görsel olarak düzenleyin. Her değişiklik
            doğrulanıp yeni bir form sürümü olarak kaydedilir; ziyaretçiler
            yalnızca yayınladıktan sonra görür. Araç, sonuç ve yönlendirme
            düğümleri simülatörde deneme olarak çalışır.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              className={pill}
              href={`/app/flows/marketplace?site=${site.id}`}
            >
              Şablon pazarı
            </Link>
          </div>
          {sites.data.length > 1 ? (
            <nav aria-label="Siteler" className="mt-4 flex flex-wrap gap-2">
              {sites.data.map((item) => (
                <Link
                  key={item.id}
                  className={pill}
                  aria-current={item.id === site.id ? "page" : undefined}
                  href={`/app/flows?site=${item.id}`}
                >
                  {item.name}
                </Link>
              ))}
            </nav>
          ) : null}
        </header>
        <NoticeBanner code={notice} />
        {schemas.length ? (
          <nav aria-label="Formlar" className="flex flex-wrap gap-2">
            {schemas.map((item) => (
              <Link
                key={item.id}
                className={pill}
                aria-current={item.id === schema?.id ? "page" : undefined}
                href={`/app/flows?site=${site.id}&schema=${item.id}`}
              >
                {item.name}
              </Link>
            ))}
          </nav>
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
