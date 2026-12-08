import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { hasPermission } from "@/lib/auth/permissions";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { AgentPreview } from "./_components/AgentPreview";
import {
  publishAgentVersion,
  rollbackAgentVersion,
  saveAgentDraft,
  setAgentEmergencyStop,
  setAgentOperationMode,
} from "./actions";

export const metadata: Metadata = {
  title: "AI temsilcisi ayarları",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const input =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const notices: Record<string, string> = {
  "draft-saved": "Taslak kaydedildi. Yayındaki AI temsilcisi değişmedi.",
  published:
    "Taslak yayınlandı. Yeni widget konuşmaları artık bu sürümü kullanıyor.",
  "rolled-back": "Yayındaki AI temsilcisi başarıyla geri alındı.",
  "emergency-stop-updated": "Acil durdurma anında güncellendi.",
  "operation-mode-updated":
    "Çalışma modu güncellendi ve denetim kaydına işlendi.",
};
const errors: Record<string, string> = {
  INVALID_AGENT_SETTINGS: "AI temsilcisi ayarları geçersiz.",
  SITE_NOT_FOUND: "Site bulunamadı.",
  DRAFT_CONFLICT:
    "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin.",
  SAVE_FAILED: "Taslak kaydedilemedi.",
  INVALID_ACTION: "İşlem geçersiz.",
  AGENT_NOT_FOUND: "AI temsilcisi bulunamadı.",
  PUBLISH_CONFLICT: "Yayın sürümü başka bir işlemle değişti.",
  PUBLISH_FAILED: "Taslak yayınlanamadı.",
  ROLLBACK_CONFLICT: "Geri alma hedefi başka bir işlemle değişti.",
  ROLLBACK_FAILED: "Sürüm geri alınamadı.",
  EMERGENCY_STOP_FAILED: "Acil durdurma güncellenemedi.",
  INVALID_AGENT_MODE: "Çalışma modu seçimi geçersiz.",
  MODE_PERMISSION_DENIED: "Bu çalışma modu için yetkiniz yok.",
  MODE_GATE_REQUIRED: "Otomatik mod için yayın kapısı henüz geçilmedi.",
  MODE_UPDATE_FAILED: "Çalışma modu güncellenemedi.",
};
const operationModeLabels: Record<string, string> = {
  off: "Kapalı",
  shadow: "Gölge mod",
  automatic: "Otomatik",
};
const versionStateLabels: Record<string, string> = {
  draft: "Taslak",
  published: "Yayında",
  archived: "Arşivlendi",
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
  const canAutomatic = ["owner", "admin"].includes(
    context.activeMembership.role,
  );
  const { data: reportRows } = agent
    ? await client.rpc("shadow_review_report", {
        p_site_id: site.id,
        p_from: "2020-01-01T00:00:00.000Z",
        p_to: "9999-12-31T23:59:59.999Z",
      })
    : { data: [] };
  const report = reportRows?.[0] ?? null;
  const { data: gateRows } = agent
    ? await client
        .from("release_gate_reports")
        .select("passed, simulated, critical_violations, created_at")
        .eq("agent_id", agent.id)
        .order("created_at", { ascending: false })
        .limit(1)
    : { data: [] };
  const gate = gateRows?.[0] ?? null;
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
    <PageContainer width="wide" className="py-8 sm:py-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-ink">
            AI temsilcisi kontrolü
          </p>
          <h1 className="display-md mt-1">AI temsilcisi ayarları</h1>
          <p className="mt-2 max-w-2xl text-body">
            Yalıtılmış bir taslağı test edin, bilinçli olarak yayınlayın ve
            geçmiş sürümleri değiştirmeden geri alın.
          </p>
        </div>
        <Link
          href="/app"
          className="focus-ring text-link inline-flex min-h-11 items-center"
        >
          Çalışma alanına dön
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
          {errors[error] ?? "İşlem başarısız oldu."} Yeniden denemeden önce
          sayfayı yenileyin.
        </p>
      ) : null}
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        aria-label="Site seçici"
      >
        <label className="grid min-w-64 gap-1 text-sm font-medium">
          Site
          <select className={input} name="site" defaultValue={site.id}>
            {(sites ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="focus-ring min-h-11 border border-ink bg-ink px-5 text-white"
          type="submit"
        >
          Siteyi aç
        </button>
      </form>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
        <form
          action={saveAgentDraft}
          className="border-line grid gap-6 border bg-paper p-5 sm:p-7"
          aria-labelledby="configuration-title"
        >
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="expectedDraftId" value={draft?.id ?? ""} />
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="configuration-title" className="text-2xl font-medium">
                Taslak yapılandırması
              </h2>
              <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-semibold text-amber-ink">
                {draft ? `Taslak v${draft.version_number}` : "Yeni taslak"}
              </span>
            </div>
            <p className="mt-1 text-sm text-body">
              Kaydetme işlemi değiştirilemez yeni bir taslak sürümü oluşturur.
              Canlı ortam,{" "}
              {published
                ? `v${published.version_number}`
                : "site varsayılanlarını"}
              .
            </p>
          </div>
          <fieldset
            disabled={!canManage}
            className="grid gap-5 disabled:opacity-70"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium">
                AI temsilcisi adı
                <input
                  className={input}
                  name="agentName"
                  minLength={2}
                  maxLength={80}
                  required
                  defaultValue={
                    defaults?.agent_name ?? `${site.public_name} AI`
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Ton
                <select
                  className={input}
                  name="tone"
                  defaultValue={defaults?.tone ?? "professional"}
                >
                  <option value="professional">Profesyonel</option>
                  <option value="friendly">Samimi</option>
                  <option value="concise">Öz</option>
                  <option value="consultative">Danışman</option>
                </select>
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Karşılama mesajı
              <textarea
                className={`${input} min-h-24`}
                name="welcomeMessage"
                minLength={10}
                maxLength={500}
                required
                defaultValue={
                  defaults?.welcome_message ??
                  "Merhaba, ben bir yapay zekâ asistanıyım. Bugün size nasıl yardımcı olabilirim?"
                }
              />
              <span className="font-normal text-body">
                AI açıklaması bu mesajdan bağımsız olarak görünür kalır.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Yasak konular
              <textarea
                className={`${input} min-h-24`}
                name="forbiddenTopics"
                defaultValue={(defaults?.forbidden_topics ?? []).join("\n")}
                placeholder="Her satıra bir konu, en fazla 30 konu"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              İnsan devri politikası
              <select
                className={input}
                name="handoffPolicy"
                defaultValue={defaults?.handoff_policy ?? "risk_or_request"}
              >
                <option value="always_offer">Her zaman temsilci sun</option>
                <option value="risk_or_request">
                  Riskte veya ziyaretçi isteğinde
                </option>
                <option value="request_only">
                  Yalnızca ziyaretçi isteğinde
                </option>
              </select>
            </label>
            <fieldset className="border-line border p-4">
              <legend className="px-2 font-medium">
                Onaylı bilgi kaynakları
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {sources?.length ? (
                  sources.map((source) => (
                    <label
                      key={source.id}
                      className="flex min-h-11 items-center gap-3 border border-line px-3"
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
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium">
                Sağlayıcı
                <input
                  className={input}
                  name="provider"
                  required
                  defaultValue={defaults?.provider ?? "demo"}
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Model
                <input
                  className={input}
                  name="model"
                  required
                  defaultValue={defaults?.model ?? "grounded-demo-v1"}
                />
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="grid gap-1 text-sm font-medium">
                Çağrı başına sınır (USD)
                <input
                  className={input}
                  name="perCallCostLimit"
                  inputMode="decimal"
                  required
                  defaultValue={
                    defaults
                      ? Number(defaults.per_call_cost_limit_micros) / 1_000_000
                      : 0
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Günlük sınır (USD)
                <input
                  className={input}
                  name="dailyCostLimit"
                  inputMode="decimal"
                  required
                  defaultValue={
                    defaults
                      ? Number(defaults.daily_cost_limit_micros) / 1_000_000
                      : 0
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Dakika başına yanıt
                <input
                  className={input}
                  name="rateLimitPerMinute"
                  type="number"
                  min={1}
                  max={120}
                  required
                  defaultValue={defaults?.rate_limit_per_minute ?? 30}
                />
              </label>
            </div>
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

        <div className="grid content-start gap-6">
          {draft ? (
            <AgentPreview versionId={draft.id} />
          ) : (
            <section className="border-line border bg-mist p-5">
              <h2 className="text-xl font-medium">Yalıtılmış önizleme</h2>
              <p className="mt-2 text-sm text-body">
                Yalıtılmış önizlemeyi başlatmak için taslağı kaydedin.
              </p>
            </section>
          )}
          <section
            className="border-line border bg-paper p-5"
            aria-labelledby="release-title"
          >
            <h2 id="release-title" className="text-xl font-medium">
              Yayın kontrolleri
            </h2>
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
                <dt className="text-body">Çalışma modu</dt>
                <dd className="font-medium">
                  {operationModeLabels[agent?.operation_mode ?? "automatic"]}
                </dd>
              </div>
              <div>
                <dt className="text-body">Acil durdurma</dt>
                <dd
                  className={
                    agent?.emergency_stop
                      ? "font-semibold text-rose-ink"
                      : "font-medium text-mint-ink"
                  }
                >
                  {agent?.emergency_stop
                    ? "AÇIK — sağlayıcı çağrıları engellendi"
                    : "Kapalı"}
                </dd>
              </div>
            </dl>
            {agent ? (
              <p className="border-line mt-4 border p-3 text-sm">
                <span className="font-medium">Yayın kapısı: </span>
                {gate
                  ? gate.passed
                    ? "geçti — otomatik mod çalışma alanı sahibi/yöneticisi tarafından açılabilir."
                    : gate.simulated
                      ? "yalnızca simülasyon çalışması var; otomatik mod kapalı kalır."
                      : `başarısız (${gate.critical_violations} kritik ihlal); otomatik mod kapalı kalır.`
                  : "rapor yok; otomatik mod kapalı kalır."}
              </p>
            ) : null}
            {agent ? (
              <div className="border-line mt-4 border p-3 text-sm">
                <p className="font-medium">Pilot inceleme kanıtı</p>
                <p className="mt-1 text-body">
                  {report
                    ? `${report.pilot_conversations} konuşma · ${report.decided} karar · ${report.accepted} gönderildi · ${report.edited} düzenlendi · ${report.rejected} reddedildi`
                    : "Henüz inceleme kararı yok."}
                </p>
                <p className="mt-1 font-medium">
                  {report?.sample_ready
                    ? "Değerlendirme için 100+ gerçek pilot konuşması hazır."
                    : "100 gerçek pilot konuşması hazır olana kadar pilot kapısı açık kalır."}
                </p>
              </div>
            ) : null}
            {canManage && agent ? (
              <form action={setAgentOperationMode} className="mt-4 grid gap-3">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <label className="grid gap-1 text-sm font-medium">
                  Teslim modu
                  <select
                    className={input}
                    name="mode"
                    defaultValue={agent.operation_mode}
                  >
                    <option value="off">Kapalı — model yanıtı yok</option>
                    <option value="shadow">
                      Gölge — insan incelemesi gerekir
                    </option>
                    <option value="automatic" disabled={!canAutomatic}>
                      Otomatik — yalnızca sahip/yönetici
                    </option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Değişiklik nedeni
                  <select
                    className={input}
                    name="reason"
                    defaultValue="pilot_start"
                  >
                    <option value="pilot_start">Pilotu başlat</option>
                    <option value="approved_automation">
                      Onaylı otomasyon
                    </option>
                    <option value="pause">Duraklat</option>
                    <option value="incident">Olay müdahalesi</option>
                    <option value="rollback">Geri alma</option>
                  </select>
                </label>
                <SubmitButton
                  label="Modu güncelle"
                  pendingLabel="Güncelleniyor…"
                />
              </form>
            ) : null}
            {canManage && draft && agent ? (
              <form action={publishAgentVersion} className="mt-4">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <input type="hidden" name="versionId" value={draft.id} />
                <SubmitButton
                  label={`Taslak v${draft.version_number} sürümünü yayınla`}
                  pendingLabel="Yayınlanıyor…"
                />
              </form>
            ) : null}
            {canManage && agent ? (
              <form action={setAgentEmergencyStop} className="mt-3">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <input
                  type="hidden"
                  name="enabled"
                  value={String(!agent.emergency_stop)}
                />
                <SubmitButton
                  label={
                    agent.emergency_stop
                      ? "AI temsilcisini devam ettir"
                      : "Acil durdur"
                  }
                  pendingLabel="Güncelleniyor…"
                />
              </form>
            ) : null}
          </section>
          <section
            className="border-line border bg-paper p-5"
            aria-labelledby="history-title"
          >
            <h2 id="history-title" className="text-xl font-medium">
              Sürüm geçmişi
            </h2>
            {versions?.length ? (
              <ol className="mt-4 grid gap-3">
                {versions.map((version) => (
                  <li key={version.id} className="border-line border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          Sürüm {version.version_number}
                        </p>
                        <p className="text-xs text-body">
                          {versionStateLabels[version.state] ?? version.state} ·{" "}
                          {version.agent_name}
                        </p>
                      </div>
                      {canManage && agent && version.state === "archived" ? (
                        <form action={rollbackAgentVersion}>
                          <input type="hidden" name="siteId" value={site.id} />
                          <input
                            type="hidden"
                            name="agentId"
                            value={agent.id}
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
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-body">Henüz sürüm yok.</p>
            )}
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
