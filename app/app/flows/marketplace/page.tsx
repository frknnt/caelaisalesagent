import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  isMarketplaceReviewer,
  loadClones,
  loadTemplates,
  type FlowTemplate,
  type TemplateVersion,
} from "@/lib/flow-marketplace/repository";
import { FINDING_TEXT } from "@/lib/flow-marketplace/scan";
import { createClient } from "@/lib/supabase/server";

import { applyTemplateUpdate, cloneTemplate, reviewTemplate } from "../actions";
import { NoticeBanner } from "../_components/NoticeBanner";

export const metadata: Metadata = {
  title: "Şablon pazarı",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const primary =
  "focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white";
const input =
  "focus-ring border-line mt-1 min-h-11 w-full rounded-lg border bg-white px-3 py-2";
const panel = "rounded-card border-line bg-paper space-y-4 border p-5";

const STATUS: Record<TemplateVersion["reviewStatus"], string> = {
  not_required: "Kuruluşunuz kullanabilir",
  pending: "Cael incelemesi bekleniyor",
  approved: "Onaylandı ve listelendi",
  rejected: "İncelemede reddedildi",
  blocked: "Güvenlik taraması engelledi",
};

const VISIBILITY: Record<string, string> = {
  private: "Özel",
  public: "Herkese açık",
};

/** Template content is untrusted: shown only as text, never as HTML. */
function FieldSummary({ version }: { version: TemplateVersion }) {
  if (!version.definition)
    return <p className="text-sm">İçerik doğrulanamadığı için gizlendi.</p>;
  return (
    <ol
      className="text-sm"
      aria-label={`${version.version}. sürümdeki alanlar`}
    >
      {version.definition.steps.map((step) => (
        <li key={step.id}>
          <span className="font-semibold">{step.title}:</span>{" "}
          {step.fieldIds
            .map(
              (id) =>
                version.definition!.fields.find((field) => field.id === id)
                  ?.label ?? id,
            )
            .join(", ")}
        </li>
      ))}
    </ol>
  );
}

function Findings({ version }: { version: TemplateVersion }) {
  if (!version.findings.length) return null;
  return (
    <ul
      className="text-sm"
      aria-label={`${version.version}. sürümün tarama bulguları`}
    >
      {version.findings.map((finding) => (
        <li key={finding.code}>
          {FINDING_TEXT[finding.code] ?? finding.code} ({finding.count})
        </li>
      ))}
    </ul>
  );
}

function Attribution({ template }: { template: FlowTemplate }) {
  if (!template.partnerName) return null;
  return (
    <p className="text-caption">
      Hazırlayan:{" "}
      {template.partnerUrl ? (
        <a
          className="text-link"
          href={template.partnerUrl}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          {template.partnerName}
        </a>
      ) : (
        template.partnerName
      )}
    </p>
  );
}

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/flows/marketplace");
    throw error;
  }
  const params = await searchParams;
  const organizationId = context.activeMembership.organization_id;
  const canManage = hasPermission(
    context.activeMembership.role,
    "conversion:manage",
  );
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
  const [templates, reviewer] = await Promise.all([
    loadTemplates(organizationId),
    isMarketplaceReviewer(),
  ]);
  const clones = site ? await loadClones(site.id, templates) : [];
  const own = templates.filter((item) => item.ownTemplate);
  const listed = templates.filter(
    (item) =>
      !item.ownTemplate &&
      item.visibility === "public" &&
      item.versions.some((version) => version.reviewStatus === "approved"),
  );
  const queue = reviewer
    ? templates.flatMap((template) =>
        template.ownTemplate
          ? []
          : template.versions
              .filter((version) => version.reviewStatus === "pending")
              .map((version) => ({ template, version })),
      )
    : [];
  const notice = typeof params.notice === "string" ? params.notice : null;
  const cloneForm = (template: FlowTemplate, version: TemplateVersion) =>
    canManage && site ? (
      <form action={cloneTemplate} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="siteId" value={site.id} />
        <input type="hidden" name="versionId" value={version.id} />
        <label className="block min-w-48 flex-1 text-sm font-semibold">
          Yeni form adı
          <input
            name="schemaName"
            className={input}
            required
            minLength={2}
            maxLength={120}
            defaultValue={`${template.name} (şablon)`}
          />
        </label>
        <button type="submit" className={primary}>
          v{version.version} sürümünü taslak olarak kopyala
        </button>
      </form>
    ) : null;

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div className="space-y-6">
        <header>
          <p className="text-label text-accent">Akış şablonları</p>
          <h1 className="display-md mt-2 font-normal">Şablon pazarı</h1>
          <p className="text-body mt-3 max-w-2xl">
            İncelenmiş akış şablonlarını sitenize taslak olarak kopyalayın.
            Şablonlar başka bir müşterinin bağlantılarını, sonuçlarını,
            rotalarını veya verilerini taşımaz. Herkese açık sürümler yalnızca
            otomatik güvenlik taraması ve insan incelemesinden sonra listelenir.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              className="focus-ring border-line inline-flex min-h-11 items-center rounded-full border px-4 text-sm"
              href={`/app/flows${site ? `?site=${site.id}` : ""}`}
            >
              Akış tasarımına dön
            </Link>
          </div>
        </header>
        <NoticeBanner code={notice} />

        <section aria-labelledby="clones-heading" className={panel}>
          <h2 id="clones-heading" className="display-sm">
            {site?.name ?? "Bu site"} üzerindeki kopyalar
          </h2>
          {clones.length ? (
            <ul className="space-y-3">
              {clones.map((clone) => {
                const update =
                  clone.latestVersion !== null &&
                  clone.latestVersion > clone.templateVersion;
                return (
                  <li
                    key={clone.id}
                    className="border-line space-y-2 rounded-lg border bg-white p-4 text-sm"
                  >
                    <p>
                      <span className="font-semibold">{clone.schemaName}</span>{" "}
                      · {clone.templateName} v{clone.templateVersion}
                    </p>
                    {update ? (
                      <div
                        className="flex flex-wrap items-center gap-3"
                        role="status"
                      >
                        <span className="rounded-full border border-amber-400 bg-amber-50 px-3 py-1 font-semibold">
                          Güncelleme var: v{clone.latestVersion}
                        </span>
                        {canManage && site ? (
                          <form action={applyTemplateUpdate}>
                            <input
                              type="hidden"
                              name="siteId"
                              value={site.id}
                            />
                            <input
                              type="hidden"
                              name="cloneId"
                              value={clone.id}
                            />
                            <input
                              type="hidden"
                              name="schemaId"
                              value={clone.schemaId}
                            />
                            <input
                              type="hidden"
                              name="versionId"
                              value={clone.latestVersionId ?? ""}
                            />
                            <button type="submit" className={button}>
                              v{clone.latestVersion} sürümünü taslak olarak
                              uygula
                            </button>
                          </form>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-caption">Güncel.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm">Bu siteye henüz şablon kopyalanmadı.</p>
          )}
        </section>

        <section aria-labelledby="public-heading" className={panel}>
          <h2 id="public-heading" className="display-sm">
            Herkese açık şablonlar
          </h2>
          {listed.length ? (
            <ul className="space-y-4">
              {listed.map((template) => {
                const version = template.versions.find(
                  (item) => item.version === template.publishedVersion,
                );
                return (
                  <li
                    key={template.id}
                    className="border-line space-y-2 rounded-lg border bg-white p-4"
                    aria-label={template.name}
                  >
                    <h3 className="font-semibold">{template.name}</h3>
                    <Attribution template={template} />
                    {template.description ? (
                      <p className="text-sm">{template.description}</p>
                    ) : null}
                    {version ? (
                      <>
                        <FieldSummary version={version} />
                        {cloneForm(template, version)}
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm">Henüz incelenmiş herkese açık şablon yok.</p>
          )}
        </section>

        <section aria-labelledby="own-heading" className={panel}>
          <h2 id="own-heading" className="display-sm">
            Kuruluşunuzun şablonları
          </h2>
          <p className="text-caption">
            Akış tasarımından bir form sürümünü şablon olarak paylaşabilirsiniz.
          </p>
          {own.length ? (
            <ul className="space-y-4">
              {own.map((template) => (
                <li
                  key={template.id}
                  className="border-line space-y-3 rounded-lg border bg-white p-4"
                  aria-label={template.name}
                >
                  <h3 className="font-semibold">
                    {template.name}{" "}
                    <span className="text-caption">
                      ({VISIBILITY[template.visibility] ?? template.visibility})
                    </span>
                  </h3>
                  <Attribution template={template} />
                  <ul className="space-y-3">
                    {template.versions.map((version) => (
                      <li key={version.id} className="space-y-1 text-sm">
                        <p>
                          v{version.version} ·{" "}
                          <span className="font-semibold">
                            {STATUS[version.reviewStatus]}
                          </span>
                          {version.reviewNote
                            ? ` · “${version.reviewNote}”`
                            : ""}
                        </p>
                        <Findings version={version} />
                        {version.reviewStatus === "not_required" ||
                        version.reviewStatus === "approved"
                          ? cloneForm(template, version)
                          : null}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Henüz şablon yok.</p>
          )}
        </section>

        {reviewer ? (
          <section aria-labelledby="review-heading" className={panel}>
            <h2 id="review-heading" className="display-sm">
              İnceleme kuyruğu
            </h2>
            <p className="text-caption">
              Şablon içeriği güvenilmez veri olarak ele alınır. Tüm etiketleri
              ve tamamlama işlemini kontrol edin; onay sırasında güvenlik
              taraması yeniden çalışır.
            </p>
            {queue.length ? (
              <ul className="space-y-4">
                {queue.map(({ template, version }) => (
                  <li
                    key={version.id}
                    className="border-line space-y-3 rounded-lg border bg-white p-4"
                    aria-label={`${template.name} v${version.version} sürümünü incele`}
                  >
                    <h3 className="font-semibold">
                      {template.name} v{version.version}
                    </h3>
                    <Attribution template={template} />
                    <FieldSummary version={version} />
                    <form action={reviewTemplate} className="space-y-3">
                      <input
                        type="hidden"
                        name="siteId"
                        value={site?.id ?? ""}
                      />
                      <input
                        type="hidden"
                        name="versionId"
                        value={version.id}
                      />
                      <label className="block text-sm font-semibold">
                        İnceleme notu
                        <textarea
                          name="note"
                          className={input}
                          required
                          minLength={3}
                          maxLength={500}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          name="decision"
                          value="approved"
                          className={primary}
                        >
                          Onayla ve listele
                        </button>
                        <button
                          type="submit"
                          name="decision"
                          value="rejected"
                          className={button}
                        >
                          Reddet
                        </button>
                      </div>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">İnceleme bekleyen öğe yok.</p>
            )}
          </section>
        ) : null}
      </div>
    </PageContainer>
  );
}
