import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import type { AgentTone, HandoffPolicy } from "@/lib/agent-settings/types";
import { hasPermission } from "@/lib/auth/permissions";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { SettingsPageHeader } from "../_components/SettingsPageHeader";
import { RoleBehaviorEditor } from "./_components/RoleBehaviorEditor";
import { saveAgentDraft } from "./actions";

export const metadata: Metadata = {
  title: "AI temsilcisi ayarları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  "draft-saved": "Taslak kaydedildi. Yayındaki AI temsilcisi değişmedi.",
};
const errors: Record<string, string> = {
  INVALID_AGENT_SETTINGS: "AI temsilcisi ayarları geçersiz.",
  SITE_NOT_FOUND: "Site bulunamadı.",
  DRAFT_CONFLICT:
    "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin.",
  SAVE_FAILED: "Taslak kaydedilemedi.",
};

export default async function AgentSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/agent");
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
        <h1 className="display-md">AI temsilcisi ayarları</h1>
        <p className="mt-4 text-body">
          AI temsilcisini yapılandırmadan önce aktif bir site oluşturun.
        </p>
      </PageContainer>
    );

  const [{ data: agents }, { data: sources }] = await Promise.all([
    client
      .from("agents")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("site_id", site.id),
    client
      .from("knowledge_sources")
      .select("id, name")
      .eq("organization_id", organizationId)
      .eq("site_id", site.id)
      .eq("publication_status", "approved")
      .eq("status", "ready")
      .gt("fresh_until", new Date().toISOString())
      .order("name"),
  ]);
  const agent = agents?.[0] ?? null;
  const { data: versions } = agent
    ? await client
        .from("agent_versions")
        .select("*")
        .eq("agent_id", agent.id)
        .order("version_number", { ascending: false })
    : { data: [] };
  const versionIds = (versions ?? []).map((item) => item.id);
  const { data: versionSources } = versionIds.length
    ? await client
        .from("agent_version_sources")
        .select("version_id, source_id")
        .in("version_id", versionIds)
    : { data: [] };
  const sourceMap = new Map<string, string[]>();
  for (const row of versionSources ?? [])
    sourceMap.set(row.version_id, [
      ...(sourceMap.get(row.version_id) ?? []),
      row.source_id,
    ]);
  const draft =
    (versions ?? []).find((item) => item.id === agent?.draft_version_id) ??
    null;
  const published =
    (versions ?? []).find((item) => item.id === agent?.published_version_id) ??
    null;
  const defaults = draft ?? published;
  const canManage = hasPermission(
    context.activeMembership.role,
    "agent:manage",
  );
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : null;
  const error = typeof params.error === "string" ? params.error : null;
  const selectedSources = new Set(
    draft
      ? (sourceMap.get(draft.id) ?? [])
      : published
        ? (sourceMap.get(published.id) ?? [])
        : (sources ?? []).map((item) => item.id),
  );

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Rol ve davranış"
        description="Temsilcinizin rolünü, konuşma biçimini ve kullanacağı bilgi kaynaklarını düzenleyin. Değişiklikler siz yayınlayana kadar taslakta kalır."
        sites={sites ?? []}
        activeSiteId={site.id}
        basePath="/app/agent"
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
          {errors[error] ?? "İşlem başarısız oldu."} Yeniden denemeden önce
          sayfayı yenileyin.
        </p>
      ) : null}
      <div className="grid gap-6">
        <form
          action={saveAgentDraft}
          className="border-line grid gap-6 rounded-[1.25rem] border bg-paper p-5 sm:p-7"
          aria-labelledby="configuration-title"
        >
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="expectedDraftId" value={draft?.id ?? ""} />
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="configuration-title" className="text-2xl font-medium">
                Temsilci yapılandırması
              </h2>
              <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-semibold text-amber-ink">
                {draft ? `Taslak v${draft.version_number}` : "Yeni taslak"}
              </span>
            </div>
            <p className="mt-1 text-sm text-body">
              Değişiklikler yeni bir taslak olarak kaydedilir; siz yayınlayana
              kadar canlı temsilci etkilenmez.
            </p>
          </div>
          <fieldset
            disabled={!canManage}
            className="grid gap-5 disabled:opacity-70"
          >
            <RoleBehaviorEditor
              siteName={site.public_name}
              initialAgentName={
                defaults?.agent_name ?? `${site.public_name} AI`
              }
              initialTone={
                (defaults?.tone as AgentTone | undefined) ?? "professional"
              }
              initialWelcomeMessage={
                defaults?.welcome_message ??
                "Merhaba, ben bir yapay zekâ asistanıyım. Bugün size nasıl yardımcı olabilirim?"
              }
              initialForbiddenTopics={defaults?.forbidden_topics ?? []}
              initialHandoffPolicy={
                (defaults?.handoff_policy as HandoffPolicy | undefined) ??
                "risk_or_request"
              }
              canManage={canManage}
            />
            <fieldset className="border-line rounded-[1.25rem] border p-4 sm:p-5">
              <legend className="px-2 font-medium">
                Onaylı bilgi kaynakları
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {sources?.length ? (
                  sources.map((source) => (
                    <label
                      key={source.id}
                      className="border-line flex min-h-11 items-center gap-3 rounded-xl border px-3"
                    >
                      <input
                        type="checkbox"
                        name="sourceIds"
                        value={source.id}
                        defaultChecked={selectedSources.has(source.id)}
                      />
                      {source.name}
                    </label>
                  ))
                ) : (
                  <p className="text-sm text-body">
                    Onaylı ve güncel kaynak yok. Kanıt eksik olduğunda AI
                    temsilcisi konuşmayı insana devreder.
                  </p>
                )}
              </div>
            </fieldset>
            {canManage ? (
              <SubmitButton
                label="Yeni taslağı kaydet"
                pendingLabel="Taslak kaydediliyor…"
              />
            ) : (
              <p className="text-sm text-body">
                Görüntüleyici erişimi salt okunurdur. Kaydedilmiş taslakları
                inceleyebilir ve önizleyebilirsiniz.
              </p>
            )}
          </fieldset>
        </form>

        <section className="border-line flex flex-wrap items-center justify-between gap-4 rounded-[1.25rem] border bg-mist p-5">
          <div>
            <h2 className="text-xl font-medium">
              Taslağı denemeye hazır mısınız?
            </h2>
            <p className="mt-1 text-sm text-body">
              Yanıtları test etmek, yayınlamak veya eski bir sürüme dönmek için
              Test ve yayın bölümünü kullanın.
            </p>
          </div>
          <Link
            href={`/app/deploy?site=${site.id}`}
            className="focus-ring border-ink inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold"
          >
            Test ve yayına git
          </Link>
        </section>
      </div>
    </PageContainer>
  );
}
