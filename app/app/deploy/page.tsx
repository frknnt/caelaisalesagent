import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { widgetDeployment } from "@/lib/widget/deployment";
import { embedSnippet, installGuides } from "@/lib/workspace/assistant-setup";

import {
  AssistantPage,
  NotConnected,
  card,
} from "../_components/AssistantPage";
import { WidgetHealthAlert } from "../_components/WidgetHealthAlert";
import { AgentPreview } from "../agent/_components/AgentPreview";
import {
  publishAgentVersion,
  rollbackAgentVersion,
  setAgentEmergencyStop,
  setAgentOperationMode,
} from "../agent/actions";
import { InstallCode } from "./_components/InstallCode";

export const metadata: Metadata = {
  title: "Test ve yayın",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const environments = [
  { key: "production", label: "Canlı" },
  { key: "preview", label: "Önizleme" },
] as const;
const notices: Record<string, string> = {
  published: "Taslak yayınlandı. Yeni konuşmalar artık bu sürümü kullanıyor.",
  "rolled-back": "Yayındaki temsilci önceki sürüme geri alındı.",
  "emergency-stop-updated": "Temsilcinin çalışma durumu güncellendi.",
  "operation-mode-updated":
    "Çalışma modu güncellendi ve denetim kaydına işlendi.",
  "key-rotated":
    "Yeni canlı anahtar oluşturuldu. Aşağıdaki canlı kurulum kodunu sitenize ekleyin; eski kod yeni anahtarla değişene kadar açılmaz.",
};
const errors: Record<string, string> = {
  INVALID_ACTION: "İşlem geçersiz.",
  AGENT_NOT_FOUND: "AI temsilcisi bulunamadı.",
  PUBLISH_CONFLICT: "Yayın sürümü başka bir işlemle değişti.",
  PUBLISH_FAILED: "Taslak yayınlanamadı.",
  ROLLBACK_CONFLICT: "Geri alma hedefi başka bir işlemle değişti.",
  ROLLBACK_FAILED: "Sürüm geri alınamadı.",
  EMERGENCY_STOP_FAILED: "Temsilcinin çalışma durumu güncellenemedi.",
  INVALID_AGENT_MODE: "Çalışma modu seçimi geçersiz.",
  MODE_PERMISSION_DENIED: "Bu çalışma modu için yetkiniz yok.",
  MODE_GATE_REQUIRED: "Otomatik mod için yayın kapısı henüz geçilmedi.",
  MODE_UPDATE_FAILED: "Çalışma modu güncellenemedi.",
  KEY_ROTATION_FAILED: "Yeni anahtar oluşturulamadı.",
  TOO_MANY_KEYS:
    "Bu site için en fazla beş etkin canlı anahtar olabilir. Kullanılmayan bir anahtarı iptal edin.",
};
const operationModeLabels: Record<string, string> = {
  off: "Kapalı",
  shadow: "Gölge mod",
  automatic: "Otomatik",
};
const versionStateLabels: Record<string, string> = {
  draft: "Taslak",
  published: "Yayında",
  archived: "Önceki sürüm",
};

export default async function DeployPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/deploy");
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const params = await searchParams;
  const client = await createClient();
  const { data: sites, error } = await client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error("deploy_unavailable");
  const site =
    sites.find((item) => item.id === params.site) ?? sites.at(-1) ?? null;
  if (!site) redirect("/app/setup");

  const [
    { data: siteKeys, error: keyError },
    { data: domains, error: domainError },
    { data: agents, error: agentError },
  ] = await Promise.all([
    client
      .from("site_keys")
      .select("public_key, environment, created_at, revoked_at, expires_at")
      .eq("organization_id", organizationId)
      .eq("site_id", site.id)
      .order("created_at", { ascending: false }),
    client
      .from("domains")
      .select(
        "hostname, environment, verified_at, verification_method, expires_at",
      )
      .eq("organization_id", organizationId)
      .eq("site_id", site.id)
      .order("created_at", { ascending: true }),
    client
      .from("agents")
      .select(
        "id, draft_version_id, published_version_id, emergency_stop, operation_mode",
      )
      .eq("organization_id", organizationId)
      .eq("site_id", site.id),
  ]);
  if (keyError || domainError || agentError)
    throw new Error("deploy_unavailable");
  const now = new Date().getTime();
  // Revoked and expired keys never reach the install code.
  const { active: keys } = widgetDeployment(
    siteKeys,
    process.env.CAEL_WIDGET_SITE_KEY,
    now,
  );
  const agent = agents?.[0] ?? null;
  const { data: versions, error: versionError } = agent
    ? await client
        .from("agent_versions")
        .select("id, version_number, state, agent_name")
        .eq("agent_id", agent.id)
        .order("version_number", { ascending: false })
    : { data: [], error: null };
  if (versionError) throw new Error("deploy_unavailable");
  const draft =
    (versions ?? []).find((item) => item.id === agent?.draft_version_id) ??
    null;
  const published =
    (versions ?? []).find((item) => item.id === agent?.published_version_id) ??
    null;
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
  const actionError =
    typeof params.error === "string" ? errors[params.error] : null;
  const origin = (process.env.APP_BASE_URL ?? "").replace(/\/$/, "");

  return (
    <AssistantPage
      title="Test ve yayın"
      intro={`${site.name} asistanını deneyin ve sitenize ekleyin. Widget yalnız bu ortama kayıtlı alan adlarında açılır.`}
    >
      <WidgetHealthAlert
        organizationId={organizationId}
        role={context.activeMembership.role}
        siteId={site.id}
        withActions
      />
      {notice ? (
        <p
          role="status"
          className="border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          {notice}
        </p>
      ) : null}
      {actionError ? (
        <p
          role="alert"
          className="border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          {actionError} Sayfayı yenileyip tekrar deneyin.
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {draft ? (
          <AgentPreview versionId={draft.id} />
        ) : (
          <section className={card} aria-labelledby="test-title">
            <h2 id="test-title" className="text-xl font-medium">
              Taslak önizleme
            </h2>
            <p className="text-body mt-3">
              Teste başlamak için önce Rol ve davranış bölümünde bir taslak
              kaydedin.
            </p>
            <Link
              href={`/app/agent?site=${site.id}`}
              className="focus-ring border-ink mt-4 inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold"
            >
              Rol ve davranışa git
            </Link>
          </section>
        )}

        <section className={card} aria-labelledby="publish-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="publish-title" className="text-xl font-medium">
                Yayın durumu
              </h2>
              <p className="text-body mt-1 text-sm">
                Test ettiğiniz taslağı canlıya alın veya temsilciyi geçici
                olarak durdurun.
              </p>
            </div>
            <span
              className={
                agent?.emergency_stop
                  ? "rounded-full bg-rose-soft px-3 py-1 text-xs font-semibold text-rose-ink"
                  : "rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-mint-ink"
              }
            >
              {agent?.emergency_stop ? "Durduruldu" : "Çalışıyor"}
            </span>
          </div>
          <dl className="mt-5 grid gap-3 text-sm">
            <div>
              <dt className="text-body">Canlı sürüm</dt>
              <dd className="font-medium">
                {published
                  ? `Sürüm ${published.version_number}`
                  : "Henüz yayınlanmadı"}
              </dd>
            </div>
            <div>
              <dt className="text-body">Hazır taslak</dt>
              <dd className="font-medium">
                {draft ? `Sürüm ${draft.version_number}` : "Taslak yok"}
              </dd>
            </div>
          </dl>
          {canManage && draft && agent ? (
            <form action={publishAgentVersion} className="mt-5">
              <input type="hidden" name="returnTo" value="deploy" />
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
              <input type="hidden" name="returnTo" value="deploy" />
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
                    ? "Temsilciyi yeniden başlat"
                    : "Temsilciyi durdur"
                }
                pendingLabel="Güncelleniyor…"
              />
            </form>
          ) : null}
        </section>
      </div>

      {agent ? (
        <section className={card} aria-labelledby="mode-title">
          <h2 id="mode-title" className="text-xl font-medium">
            Çalışma modu ve yayın kapısı
          </h2>
          <p className="mt-2 text-sm">
            <span className="font-medium">Çalışma modu: </span>
            {operationModeLabels[agent.operation_mode] ?? agent.operation_mode}
          </p>
          <p className="border-line mt-3 rounded-xl border p-3 text-sm">
            <span className="font-medium">Yayın kapısı: </span>
            {gate
              ? gate.passed
                ? "geçti — otomatik mod çalışma alanı sahibi/yöneticisi tarafından açılabilir."
                : gate.simulated
                  ? "yalnızca simülasyon çalışması var; otomatik mod kapalı kalır."
                  : `başarısız (${gate.critical_violations} kritik ihlal); otomatik mod kapalı kalır.`
              : "rapor yok; otomatik mod kapalı kalır."}
          </p>
          <div className="border-line mt-3 rounded-xl border p-3 text-sm">
            <p className="font-medium">Pilot inceleme kanıtı</p>
            <p className="text-body mt-1">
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
          {canManage ? (
            <form action={setAgentOperationMode} className="mt-4 grid gap-3">
              <input type="hidden" name="returnTo" value="deploy" />
              <input type="hidden" name="siteId" value={site.id} />
              <input type="hidden" name="agentId" value={agent.id} />
              <label className="grid gap-1 text-sm font-medium">
                Teslim modu
                <select
                  className="focus-ring border-edge min-h-11 w-full rounded-xl border bg-paper px-3 py-2"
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
                  className="focus-ring border-edge min-h-11 w-full rounded-xl border bg-paper px-3 py-2"
                  name="reason"
                  defaultValue="pilot_start"
                >
                  <option value="pilot_start">Pilotu başlat</option>
                  <option value="approved_automation">Onaylı otomasyon</option>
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
        </section>
      ) : null}

      <section className={card} aria-labelledby="history-title">
        <h2 id="history-title" className="text-xl font-medium">
          Sürüm geçmişi
        </h2>
        <p className="text-body mt-1 text-sm">
          Önceki bir sürümü seçerek canlı temsilciyi güvenle geri alabilirsiniz.
        </p>
        {versions?.length ? (
          <ol className="mt-4 grid gap-3 md:grid-cols-2">
            {versions.map((version) => (
              <li key={version.id} className="border-line border p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      Sürüm {version.version_number}
                    </p>
                    <p className="text-body text-xs">
                      {versionStateLabels[version.state] ?? version.state} ·{" "}
                      {version.agent_name}
                    </p>
                  </div>
                  {canManage && agent && version.state === "archived" ? (
                    <form action={rollbackAgentVersion}>
                      <input type="hidden" name="returnTo" value="deploy" />
                      <input type="hidden" name="siteId" value={site.id} />
                      <input type="hidden" name="agentId" value={agent.id} />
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
          <p className="text-body mt-3 text-sm">Henüz kayıtlı sürüm yok.</p>
        )}
      </section>

      {environments.map((environment) => {
        const key = keys.find((item) => item.environment === environment.key);
        const hosts = domains.filter(
          (item) => item.environment === environment.key,
        );
        const isReady = (host: (typeof hosts)[number]) =>
          environment.key === "production"
            ? Boolean(host.verification_method && host.verified_at)
            : Boolean(host.expires_at && Date.parse(host.expires_at) > now);
        return (
          <section
            key={environment.key}
            className={card}
            aria-labelledby={`deploy-${environment.key}`}
          >
            <h2
              id={`deploy-${environment.key}`}
              className="text-xl font-medium"
            >
              Yayın · {environment.label}
            </h2>
            {hosts.length ? (
              <ul className="mt-3 space-y-2">
                {hosts.map((host) => (
                  <li
                    key={host.hostname}
                    className="flex flex-wrap items-center gap-3 text-sm"
                  >
                    <span className="font-medium">{host.hostname}</span>
                    <span
                      className={
                        isReady(host)
                          ? "bg-cael-soft text-cael-ink rounded-full px-3 py-1 text-xs font-semibold"
                          : "bg-amber-soft text-amber-ink rounded-full px-3 py-1 text-xs font-semibold"
                      }
                    >
                      {environment.key === "preview"
                        ? isReady(host)
                          ? "Önizleme açık"
                          : "Süresi doldu"
                        : isReady(host)
                          ? "Doğrulandı"
                          : "Doğrulama bekliyor"}
                    </span>
                    {isReady(host) ? (
                      <a
                        href={
                          host.hostname.endsWith(".localhost") &&
                          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(
                            origin,
                          )
                            ? origin.replace(
                                /localhost|127\.0\.0\.1/,
                                host.hostname,
                              )
                            : `https://${host.hostname}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="focus-ring text-cael-ink underline underline-offset-4"
                      >
                        Sitede aç
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-3">Bu ortama kayıtlı alan adı yok.</p>
            )}
            {key && origin ? (
              <InstallCode
                snippet={embedSnippet(origin, key.public_key)}
                guides={installGuides}
              />
            ) : (
              <p className="text-body mt-3">
                Bu ortam için geçerli bir kurulum anahtarı yok.
              </p>
            )}
          </section>
        );
      })}

      <NotConnected
        title="Paylaşılabilir test bağlantısı ve QR kod"
        body="Widget güvenlik gereği yalnız doğrulanmış alan adlarında açılır. Herkese açık bir test sayfası için süreli, geri alınabilir bir bağlantı izni gerekir; bu izin henüz yok."
        nextStep="Şimdilik doğrulanmış alan adınızda 'Sitede aç' bağlantısıyla deneyin. Süreli test bağlantısı ve QR kod ayrı bir güvenlik incelemesiyle eklenecek."
      />
      <NotConnected
        title="Mesajlaşma kanalları"
        body="WhatsApp Business, Facebook Messenger ve Instagram için kanal sağlayıcısı bağlı değil."
        nextStep="Her kanal, işletme hesabı ve sağlayıcı onayıyla ayrı ayrı eklenecek."
      />
    </AssistantPage>
  );
}
