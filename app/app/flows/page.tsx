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
  title: "Flow canvas",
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
        <h1 className="display-md">Flow canvas</h1>
        <p className="text-body mt-4">
          Create an active site before designing flows.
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
          <p className="text-label text-accent">Advanced flow canvas</p>
          <h1 className="display-md mt-2 font-normal">Flow canvas</h1>
          <p className="text-body mt-3 max-w-2xl">
            A visual view of your conversion forms. Every change is validated
            and saved as a form version; visitors see it only after you publish.
            Tool, result and route nodes run as a dry run in the simulator.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              className={pill}
              href={`/app/flows/marketplace?site=${site.id}`}
            >
              Template marketplace
            </Link>
          </div>
          {sites.data.length > 1 ? (
            <nav aria-label="Sites" className="mt-4 flex flex-wrap gap-2">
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
          <nav aria-label="Forms" className="flex flex-wrap gap-2">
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
              This site has no forms yet. Build one in{" "}
              <Link className="text-link" href="/app/conversions">
                conversion forms
              </Link>{" "}
              or clone a template from the{" "}
              <Link
                className="text-link"
                href={`/app/flows/marketplace?site=${site.id}`}
              >
                marketplace
              </Link>
              .
            </p>
          </div>
        )}
        {schema && !canvas ? (
          <div className="rounded-card border-line bg-paper border p-6">
            <p className="text-body">
              This form has no version the canvas can open.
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
