import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { hasPermission } from "@/lib/auth/permissions";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import {
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { createClient } from "@/lib/supabase/server";
import { SchemaEditor } from "./_components/SchemaEditor";
import {
  publishConversionVersion,
  rollbackConversionVersion,
  saveConversionDraft,
} from "./actions";

export const metadata: Metadata = {
  title: "Conversion schemas",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
const input =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const notices: Record<string, string> = {
  "draft-saved": "Draft saved. Published forms are unchanged.",
  published: "Draft published for new sessions.",
  "rolled-back":
    "Published schema rolled back. Open sessions keep their original version.",
};

export default async function ConversionSchemasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/conversions");
    throw error;
  }
  const params = await searchParams;
  const client = await createClient();
  const organizationId = context.activeMembership.organization_id;
  const { data: sites } = await client
    .from("sites")
    .select("id, name, public_name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  const requestedSite = typeof params.site === "string" ? params.site : "";
  const site =
    sites?.find((item) => item.id === requestedSite) ?? sites?.[0] ?? null;
  if (!site)
    return (
      <PageContainer width="wide" className="py-10">
        <h1 className="display-md">Conversion schemas</h1>
        <p className="mt-4 text-body">
          Create an active site before building a form.
        </p>
      </PageContainer>
    );
  const { data: schemas } = await client
    .from("conversion_schemas")
    .select("*")
    .eq("site_id", site.id)
    .order("updated_at", { ascending: false });
  const requestedSchema =
    typeof params.schema === "string" ? params.schema : "";
  const creatingNew = params.new === "1";
  const schema = creatingNew
    ? null
    : (schemas?.find((item) => item.id === requestedSchema) ??
      schemas?.[0] ??
      null);
  const { data: versions } = schema
    ? await client
        .from("conversion_schema_versions")
        .select("*")
        .eq("schema_id", schema.id)
        .order("version_number", { ascending: false })
    : { data: [] };
  const draft =
    versions?.find((item) => item.id === schema?.draft_version_id) ?? null;
  const published =
    versions?.find((item) => item.id === schema?.published_version_id) ?? null;
  const candidate = draft?.definition ?? published?.definition ?? null;
  const parsed = candidate ? validateSchemaDefinition(candidate) : null;
  const definition: ConversionSchemaDefinition | null = parsed?.ok
    ? parsed.value
    : null;
  const canManage = hasPermission(
    context.activeMembership.role,
    "conversion:manage",
  );
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : null;
  const error = typeof params.error === "string" ? params.error : null;
  const publicOrigin = (process.env.APP_BASE_URL ?? "").replace(/\/$/, "");
  const publicPath = schema ? `/forms/${schema.id}` : "";
  return (
    <PageContainer width="wide" className="py-8 sm:py-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-ink">
            Conversion studio
          </p>
          <h1 className="display-md mt-1">Conversion schemas</h1>
          <p className="mt-2 max-w-2xl text-body">
            Build a multi-step form from fields, conditions and consent—without
            code.
          </p>
        </div>
        <Link
          href="/app"
          className="focus-ring text-link inline-flex min-h-11 items-center"
        >
          Back to workspace
        </Link>
      </header>
      {notice ? (
        <p
          role="status"
          className="mb-5 border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mb-5 border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          Action failed: {error}. Refresh before retrying.
        </p>
      ) : null}
      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <form className="flex items-end gap-3" aria-label="Site selector">
          <label className="grid grow gap-1 text-sm font-medium">
            Site
            <select className={input} name="site" defaultValue={site.id}>
              {sites?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <button className="focus-ring min-h-11 border border-ink bg-ink px-4 text-white">
            Open
          </button>
        </form>
        {schemas?.length ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <form
              className="flex min-w-0 items-end gap-3"
              aria-label="Schema selector"
            >
              <input type="hidden" name="site" value={site.id} />
              <label className="grid grow gap-1 text-sm font-medium">
                Schema
                <select
                  className={input}
                  name="schema"
                  defaultValue={schema?.id}
                >
                  {schemas.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="focus-ring min-h-11 border border-ink px-4">
                Open
              </button>
            </form>
            <Link
              href={`/app/conversions?site=${encodeURIComponent(site.id)}&new=1`}
              className="focus-ring inline-flex min-h-11 items-center justify-center border border-ink px-4"
            >
              New schema
            </Link>
          </div>
        ) : null}
      </div>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(19rem,0.7fr)]">
        <form
          action={saveConversionDraft}
          className="grid min-w-0 gap-6 border border-line bg-paper p-5 sm:p-7"
        >
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="schemaId" value={schema?.id ?? ""} />
          <input type="hidden" name="expectedDraftId" value={draft?.id ?? ""} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid min-w-0 grow gap-1 text-sm font-medium">
              Schema name
              <input
                className={input}
                name="name"
                minLength={2}
                maxLength={120}
                required
                defaultValue={schema?.name ?? "Lead qualification"}
              />
            </label>
            <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-semibold text-amber-ink">
              {draft ? `Draft v${draft.version_number}` : "New draft"}
            </span>
          </div>
          <SchemaEditor initial={definition} disabled={!canManage} />
          {canManage ? (
            <SubmitButton label="Save new draft" pendingLabel="Saving draft…" />
          ) : (
            <p className="text-sm text-body">Viewer access is read-only.</p>
          )}
        </form>
        <aside className="grid min-w-0 content-start gap-6">
          <section className="min-w-0 border border-line bg-paper p-5">
            <h2 className="text-xl font-medium">Release controls</h2>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="text-body">Published</dt>
                <dd className="font-medium">
                  {published
                    ? `Version ${published.version_number}`
                    : "Not published"}
                </dd>
              </div>
              <div>
                <dt className="text-body">Open sessions</dt>
                <dd>Stay pinned to the version they opened with.</dd>
              </div>
            </dl>
            {canManage && draft && schema ? (
              <form action={publishConversionVersion} className="mt-4">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="schemaId" value={schema.id} />
                <input type="hidden" name="versionId" value={draft.id} />
                <SubmitButton
                  label={`Publish draft v${draft.version_number}`}
                  pendingLabel="Publishing…"
                />
              </form>
            ) : null}
          </section>
          {schema && published ? (
            <section className="min-w-0 border border-line bg-paper p-5">
              <h2 className="text-xl font-medium">Published surfaces</h2>
              <p className="mt-2 text-sm text-body">
                This published version powers chat, inline, modal and the
                standalone link with one validation contract.
              </p>
              <Link
                className="focus-ring text-link mt-3 inline-flex min-h-11 items-center"
                href={`${publicPath}?surface=standalone`}
                target="_blank"
              >
                Open standalone form
              </Link>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-body">
                Inline embed
              </p>
              <code
                className="focus-ring mt-1 block overflow-x-auto bg-mist p-3 text-xs text-ink"
                tabIndex={0}
              >
                {`<script async src="${publicOrigin}/conversion/v1/loader.js" data-schema-id="${schema.id}" data-surface="inline"></script>`}
              </code>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-body">
                Modal trigger
              </p>
              <code
                className="focus-ring mt-1 block overflow-x-auto bg-mist p-3 text-xs text-ink"
                tabIndex={0}
              >
                {`<script async src="${publicOrigin}/conversion/v1/loader.js" data-schema-id="${schema.id}" data-surface="modal" data-label="Open form"></script>`}
              </code>
              <p className="mt-3 text-xs text-body">
                Theme tokens: data-accent, data-surface, data-ink, data-muted
                and data-radius. The latest published site form appears as a
                card in chat.
              </p>
            </section>
          ) : null}
          <section className="min-w-0 border border-line bg-paper p-5">
            <h2 className="text-xl font-medium">Version history</h2>
            {versions?.length ? (
              <ol className="mt-4 grid gap-3">
                {versions.map((version) => (
                  <li key={version.id} className="border border-line p-3">
                    <p className="font-medium">
                      Version {version.version_number}
                    </p>
                    <p className="text-xs text-body">
                      {version.state} · contract v{version.contract_version}
                    </p>
                    {canManage && schema && version.state === "archived" ? (
                      <form action={rollbackConversionVersion} className="mt-2">
                        <input type="hidden" name="siteId" value={site.id} />
                        <input
                          type="hidden"
                          name="schemaId"
                          value={schema.id}
                        />
                        <input
                          type="hidden"
                          name="versionId"
                          value={version.id}
                        />
                        <SubmitButton
                          label={`Rollback to v${version.version_number}`}
                          pendingLabel="Rolling back…"
                        />
                      </form>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-body">No versions yet.</p>
            )}
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
