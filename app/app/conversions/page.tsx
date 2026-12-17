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
import {
  SettingsPageHeader,
  settingsField,
  settingsPill,
} from "../_components/SettingsPageHeader";
import { SchemaEditor } from "./_components/SchemaEditor";
import {
  publishConversionVersion,
  rollbackConversionVersion,
  saveConversionDraft,
} from "./actions";

export const metadata: Metadata = {
  title: "Dönüşüm formları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
const notices: Record<string, string> = {
  "draft-saved": "Taslak kaydedildi. Yayındaki formlar değişmedi.",
  published: "Taslak yeni oturumlar için yayınlandı.",
  "rolled-back":
    "Yayındaki form geri alındı. Açık oturumlar başladıkları sürümü kullanmaya devam eder.",
};
const errorLabels: Record<string, string> = {
  INVALID_INPUT: "Form bilgileri geçersiz.",
  INVALID_SCHEMA_JSON: "Form tanımı okunamadı.",
  SITE_NOT_FOUND: "Site bulunamadı.",
  DRAFT_CONFLICT: "Taslak başka bir sekmede değişti.",
  SAVE_FAILED: "Taslak kaydedilemedi.",
  INVALID_ACTION: "İşlem geçersiz.",
  SCHEMA_NOT_FOUND: "Form bulunamadı.",
  PUBLISH_CONFLICT: "Yayın sürümü başka bir işlemle değişti.",
  PUBLISH_FAILED: "Taslak yayınlanamadı.",
  ROLLBACK_CONFLICT: "Geri alma hedefi başka bir işlemle değişti.",
  ROLLBACK_FAILED: "Sürüm geri alınamadı.",
};
const versionStateLabels: Record<string, string> = {
  draft: "Taslak",
  published: "Yayında",
  archived: "Arşivlendi",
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
        <h1 className="display-md">Dönüşüm formları</h1>
        <p className="mt-4 text-body">
          Form oluşturmadan önce aktif bir site oluşturun.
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
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Dönüşüm formları"
        description="Kod yazmadan alanlar, koşullar ve onaylardan çok adımlı formlar oluşturun. Değişiklikler yayınlanana kadar taslakta kalır."
        sites={sites ?? []}
        activeSiteId={site.id}
        basePath="/app/conversions"
        actions={
          <Link
            href={`/app/conversions?site=${encodeURIComponent(site.id)}&new=1`}
            className={`${settingsPill} border-ink bg-night text-white`}
          >
            Yeni form
          </Link>
        }
      />
      {notice ? (
        <p
          role="status"
          className="mb-5 rounded-xl border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          {error.startsWith("INVALID_SCHEMA:")
            ? `Form tanımı geçersiz: ${error.slice("INVALID_SCHEMA:".length)}`
            : (errorLabels[error] ?? "İşlem başarısız oldu.")}{" "}
          Yeniden denemeden önce sayfayı yenileyin.
        </p>
      ) : null}
      {schemas?.length ? (
        <section className="border-line mb-6 rounded-[1.25rem] border bg-paper p-4 sm:p-5">
          <form
            className="flex min-w-0 flex-wrap items-end gap-3"
            aria-label="Form seçici"
          >
            <input type="hidden" name="site" value={site.id} />
            <label className="grid min-w-64 grow gap-1 text-sm font-semibold">
              Düzenlenecek form
              <select
                className={settingsField}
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
            <button className={`${settingsPill} border-ink`}>Formu aç</button>
          </form>
        </section>
      ) : null}
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(19rem,0.7fr)]">
        <form
          action={saveConversionDraft}
          className="border-line grid min-w-0 gap-6 rounded-[1.25rem] border bg-paper p-5 sm:p-7"
        >
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="schemaId" value={schema?.id ?? ""} />
          <input type="hidden" name="expectedDraftId" value={draft?.id ?? ""} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid min-w-0 grow gap-1 text-sm font-medium">
              Form adı
              <input
                className={settingsField}
                name="name"
                minLength={2}
                maxLength={120}
                required
                defaultValue={schema?.name ?? "Müşteri nitelendirme"}
              />
            </label>
            <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-semibold text-amber-ink">
              {draft ? `Taslak v${draft.version_number}` : "Yeni taslak"}
            </span>
          </div>
          <SchemaEditor initial={definition} disabled={!canManage} />
          {canManage ? (
            <SubmitButton
              label="Yeni taslağı kaydet"
              pendingLabel="Taslak kaydediliyor…"
            />
          ) : (
            <p className="text-sm text-body">
              Görüntüleyici erişimi salt okunurdur.
            </p>
          )}
        </form>
        <aside className="grid min-w-0 content-start gap-6">
          <section className="border-line min-w-0 rounded-[1.25rem] border bg-paper p-5">
            <h2 className="text-xl font-medium">Yayın kontrolleri</h2>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="text-body">Yayındaki sürüm</dt>
                <dd className="font-medium">
                  {published
                    ? `Sürüm ${published.version_number}`
                    : "Yayınlanmadı"}
                </dd>
              </div>
              <div>
                <dt className="text-body">Açık oturumlar</dt>
                <dd>Başladıkları sürümü kullanmaya devam eder.</dd>
              </div>
            </dl>
            {canManage && draft && schema ? (
              <form action={publishConversionVersion} className="mt-4">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="schemaId" value={schema.id} />
                <input type="hidden" name="versionId" value={draft.id} />
                <SubmitButton
                  label={`Taslak v${draft.version_number} sürümünü yayınla`}
                  pendingLabel="Yayınlanıyor…"
                />
              </form>
            ) : null}
          </section>
          {schema && published ? (
            <section className="border-line min-w-0 rounded-[1.25rem] border bg-paper p-5">
              <h2 className="text-xl font-medium">Yayınlanan yüzeyler</h2>
              <p className="mt-2 text-sm text-body">
                Bu sürüm tek doğrulama sözleşmesiyle sohbet, satır içi, açılır
                pencere ve bağımsız bağlantıyı çalıştırır.
              </p>
              <Link
                className="focus-ring text-link mt-3 inline-flex min-h-11 items-center"
                href={`${publicPath}?surface=standalone`}
                target="_blank"
              >
                Bağımsız formu aç
              </Link>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-body">
                Satır içi yerleştirme
              </p>
              <code
                className="focus-ring mt-2 block overflow-x-auto rounded-xl bg-mist p-3 text-xs text-ink"
                tabIndex={0}
              >
                {`<script async src="${publicOrigin}/conversion/v1/loader.js" data-schema-id="${schema.id}" data-surface="inline"></script>`}
              </code>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-body">
                Açılır pencere tetikleyicisi
              </p>
              <code
                className="focus-ring mt-2 block overflow-x-auto rounded-xl bg-mist p-3 text-xs text-ink"
                tabIndex={0}
              >
                {`<script async src="${publicOrigin}/conversion/v1/loader.js" data-schema-id="${schema.id}" data-surface="modal" data-label="Formu aç"></script>`}
              </code>
              <p className="mt-3 text-xs text-body">
                Tema anahtarları: data-accent, data-surface, data-ink,
                data-muted ve data-radius. Son yayınlanan site formu sohbette
                kart olarak görünür.
              </p>
            </section>
          ) : null}
          <section className="border-line min-w-0 rounded-[1.25rem] border bg-paper p-5">
            <h2 className="text-xl font-medium">Sürüm geçmişi</h2>
            {versions?.length ? (
              <ol className="mt-4 grid gap-3">
                {versions.map((version) => (
                  <li
                    key={version.id}
                    className="border-line rounded-xl border p-3"
                  >
                    <p className="font-medium">
                      Sürüm {version.version_number}
                    </p>
                    <p className="text-xs text-body">
                      {versionStateLabels[version.state] ?? version.state} ·
                      sözleşme v{version.contract_version}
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
                          label={`v${version.version_number} sürümüne dön`}
                          pendingLabel="Geri alınıyor…"
                        />
                      </form>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-body">Henüz sürüm yok.</p>
            )}
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
