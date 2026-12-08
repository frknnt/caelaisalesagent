import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import {
  MIN_SESSIONS,
  SETUP_LIMIT_MINUTES,
  TARGET_PAID_INTENT,
  TARGET_SITES,
  buildCohortSummary,
  buildPilotSiteMetrics,
  issueCategories,
  issueSeverities,
  verticals,
  type PilotSiteMetrics,
} from "@/lib/pilot/report";
import { loadPilotData } from "@/lib/pilot/repository";
import { submitPilotRecord } from "./actions";

export const metadata: Metadata = {
  title: "Pilot programı",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const field =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const notices: Record<string, string> = {
  register: "Pilot site kaydedildi.",
  baseline: "Temel form metrikleri kaydedildi.",
  setup: "Kurulum süresi kaydedildi.",
  consent: "Pilot onayı kaydedildi.",
  issue: "Sorun açıldı.",
  "issue-status": "Sorun güncellendi.",
  interview: "Geri bildirim görüşmesi kaydedildi.",
  "lead-flag": "Müşteri kararı kaydedildi.",
  "weekly-review": "Haftalık inceleme özeti kaydedildi.",
};
const errors: Record<string, string> = {
  PERMISSION_DENIED: "Rolünüz bu işlemi yapamaz.",
  INTERVIEW_CONSENT_REQUIRED:
    "Görüşmeden önce verilmiş bir geri bildirim görüşmesi onayı kaydedin.",
  UNKNOWN_LEAD: "Bu müşteri kimliği için sitede izlenen bir müşteri olayı yok.",
  PILOT_RECORD_IMMUTABLE: "Bu kayıt değiştirilemez.",
  INVALID_INPUT: "Form değerlerini kontrol edin.",
  SAVE_FAILED: "Kaydedilemedi. Değerleri kontrol edip tekrar deneyin.",
};
const pct = (value: number | null) =>
  value === null ? "—" : `${(value * 100).toFixed(1)}%`;
const valueLabels: Record<string, string> = {
  real_estate: "Gayrimenkul",
  health_beauty: "Sağlık ve güzellik",
  professional_services: "Profesyonel hizmetler",
  software_b2b: "B2B yazılım",
  automotive: "Otomotiv",
  agency_consulting: "Ajans ve danışmanlık",
  b2b_manufacturer: "B2B üretici",
  education: "Eğitim",
  b2b_saas: "B2B yazılım",
  real_customer: "Gerçek müşteri",
  internal_test: "İç test",
  active: "Aktif",
  paused: "Duraklatıldı",
  completed: "Tamamlandı",
  pilot_participation: "Pilot katılımı",
  feedback_interview: "Geri bildirim görüşmesi",
  case_study: "Vaka çalışması",
  yes: "Evet",
  no: "Hayır",
  contract: "Sözleşme",
  email_confirmation: "E-posta onayı",
  dashboard: "Panel",
  meeting_notes: "Toplantı notları",
  critical: "Kritik",
  high: "Yüksek",
  medium: "Orta",
  low: "Düşük",
  maybe: "Belki",
  undecided: "Kararsız",
  valid: "Geçerli",
  false_lead: "Yanlış müşteri",
  spam: "Spam",
  useful: "Yararlı",
  neutral: "Nötr",
  not_useful: "Yararlı değil",
  no_contact: "İletişim kurulamadı",
  product: "Ürün",
  onboarding: "Kurulum",
  integration: "Entegrasyon",
  data_quality: "Veri kalitesi",
  performance: "Performans",
  security: "Güvenlik",
  other: "Diğer",
};
const label = (value: string) =>
  valueLabels[value] ?? value.replaceAll("_", " ");

function Stat({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="border-edge border p-3">
      <dt className="text-label">{name}</dt>
      <dd className="mt-1 text-lg font-medium">{value}</dd>
    </div>
  );
}

function Select({
  name,
  options,
  labelText,
}: {
  name: string;
  options: readonly string[];
  labelText: string;
}) {
  return (
    <label className="block text-sm">
      {labelText}
      <select name={name} className={field} defaultValue={options[0]}>
        {options.map((option) => (
          <option key={option} value={option}>
            {label(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextField({
  name,
  labelText,
  type = "text",
  required = true,
}: {
  name: string;
  labelText: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      {labelText}
      <input name={name} type={type} required={required} className={field} />
    </label>
  );
}

function MiniForm({
  kind,
  pilotSiteId,
  title,
  children,
  button,
}: {
  kind: string;
  pilotSiteId: string;
  title: string;
  children: ReactNode;
  button: string;
}) {
  return (
    <form
      action={submitPilotRecord}
      className="border-edge grid gap-3 border p-3 sm:grid-cols-2"
    >
      <h4 className="font-medium sm:col-span-2">{title}</h4>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="pilotSiteId" value={pilotSiteId} />
      {children}
      <div className="sm:col-span-2">
        <SubmitButton label={button} pendingLabel="Kaydediliyor…" />
      </div>
    </form>
  );
}

function SiteMetrics({ metrics }: { metrics: PilotSiteMetrics }) {
  if (metrics.status === "no_data")
    return (
      <p className="text-muted mt-3 text-sm">
        Henüz veri yok. Widget bu sitede olay kaydettiğinde metrikler görünür.
      </p>
    );
  return (
    <>
      {metrics.status === "insufficient_sample" ? (
        <p className="text-muted mt-3 text-sm">
          Örneklem çok küçük: {metrics.sessions}/{MIN_SESSIONS} oturum. Oranlar
          yalnızca referans için gösterilir; artış iddiasında bulunulmaz.
        </p>
      ) : null}
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat name="Oturumlar" value={metrics.sessions} />
        <Stat name="Tamamlama" value={pct(metrics.completionRate)} />
        <Stat name="Nitelikli müşteriler" value={metrics.qualifiedLeads} />
        <Stat name="Randevular" value={metrics.bookings} />
        <Stat name="Yanlış / spam" value={pct(metrics.falseLeadRate)} />
        <Stat name="Dosya kullanımı" value={pct(metrics.dossierUsageRate)} />
        <Stat
          name="Temel tamamlama"
          value={pct(metrics.baselineCompletionRate)}
        />
        <Stat name="Artış (puan)" value={metrics.completionLiftPoints ?? "—"} />
      </dl>
    </>
  );
}

export default async function PilotPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/pilot");
    throw error;
  }
  const params = await searchParams;
  const windowKey = params.window === "week" ? "week" : "all";
  const data = await loadPilotData({
    organizationId: context.activeMembership.organization_id,
    windowDays: windowKey === "week" ? 7 : null,
  });
  const cohort = buildCohortSummary(data);
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : null;
  const error =
    typeof params.error === "string"
      ? (errors[params.error] ?? errors.SAVE_FAILED)
      : null;
  const role = context.activeMembership.role;
  const canManage = role === "owner" || role === "admin";
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <p className="text-label text-accent">Pilot programı</p>
      <h1 className="text-h2 mt-2">10 sitelik pilot ve dönüşüm doğrulaması</h1>
      <p className="text-muted mt-3 max-w-3xl">
        Pilot kayıtları ve haftalık incelemeler. Rakamlar yalnızca izlenen
        olaylardan ve kaydedilen pilot satırlarından gelir; iç test siteleri
        listelenir ancak hiçbir zaman pilot kanıtı sayılmaz.
      </p>
      {notice ? (
        <p role="status" className="border-edge mt-4 border p-3">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="border-edge mt-4 border p-3">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="cohort" className="mt-8">
        <h2 id="cohort" className="text-h3">
          Kohort ve çıkış kriterleri
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat
            name="Gerçek pilot siteler"
            value={`${cohort.realSites}/${TARGET_SITES}`}
          />
          <Stat name="Dikeyler (hedef 3-4)" value={cohort.verticalCount} />
          <Stat
            name={`Ücretli devam niyeti (hedef ${TARGET_PAID_INTENT})`}
            value={cohort.paidIntentSites}
          />
          <Stat
            name={`Kurulum ölçümü (sınır ${SETUP_LIMIT_MINUTES / 60} sa)`}
            value={`${cohort.setupMeasured}/${cohort.realSites}${cohort.setupWorstMinutes === null ? "" : `, en uzun ${cohort.setupWorstMinutes} dk`}`}
          />
          <Stat
            name="Kritik güvenlik sorunları"
            value={cohort.criticalSecurityIssues}
          />
          <Stat name="İç test siteleri" value={cohort.testSites} />
        </dl>
        <p className="mt-3" data-testid="closure-state">
          {cohort.closureReady
            ? "Çıkış kriterleri karşılandı."
            : `Çıkış kriterleri karşılanmadı: ${cohort.blockers.join("; ")}.`}
        </p>
      </section>

      {canManage ? (
        <section aria-labelledby="register" className="mt-8">
          <h2 id="register" className="text-h3">
            Pilot site kaydet
          </h2>
          {data.availableSites.length === 0 ? (
            <p className="text-muted mt-2 text-sm">
              Bu çalışma alanındaki tüm siteler zaten kayıtlı.
            </p>
          ) : (
            <form
              action={submitPilotRecord}
              className="mt-3 grid gap-3 sm:grid-cols-4"
            >
              <input type="hidden" name="kind" value="register" />
              <label className="block text-sm">
                Site
                <select name="siteId" className={field}>
                  {data.availableSites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </label>
              <Select name="vertical" options={verticals} labelText="Dikey" />
              <Select
                name="evidenceKind"
                options={["real_customer", "internal_test"]}
                labelText="Kanıt türü"
              />
              <div className="flex items-end">
                <SubmitButton
                  label="Siteyi kaydet"
                  pendingLabel="Kaydediliyor…"
                />
              </div>
            </form>
          )}
        </section>
      ) : null}

      <section aria-labelledby="sites" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sites" className="text-h3">
            Pilot siteler
          </h2>
          <nav aria-label="Rapor aralığı" className="flex gap-4 text-sm">
            <Link className="focus-ring text-link" href="/app/pilot">
              Tüm zamanlar
            </Link>
            <Link
              className="focus-ring text-link"
              href="/app/pilot?window=week"
            >
              Son 7 gün
            </Link>
          </nav>
        </div>
        {data.sites.length === 0 ? (
          <p className="border-edge mt-3 border p-4" data-testid="empty-state">
            Henüz pilot site kaydedilmedi. Gerçek pilot verisi olmadan her rapor
            boş kalır; buradaki hiçbir şey yer tutucu değildir.
          </p>
        ) : (
          <ul className="mt-3 grid gap-4">
            {data.sites.map((site) => {
              const metrics = buildPilotSiteMetrics({
                site,
                events: data.events,
                flags: data.flags,
                issues: data.issues,
              });
              const issues = data.issues.filter(
                (i) => i.pilotSiteId === site.id,
              );
              return (
                <li key={site.id} className="border-edge border p-4">
                  <h3 className="font-medium">
                    {data.siteNames.get(site.siteId) ?? site.siteId}{" "}
                    <span className="text-muted text-sm">
                      · {label(site.vertical)} · {label(site.status)} ·{" "}
                      {site.evidenceKind === "real_customer"
                        ? "gerçek müşteri"
                        : "iç test (pilot kanıtı değil)"}
                    </span>
                  </h3>
                  <p className="text-muted mt-1 text-sm">
                    Kurulum:{" "}
                    {metrics.setupMinutes === null
                      ? "ölçülmedi"
                      : `${metrics.setupMinutes} dk`}{" "}
                    · Açık sorunlar: {metrics.openIssues} · Onaylar:{" "}
                    {
                      data.consents.filter((c) => c.pilotSiteId === site.id)
                        .length
                    }{" "}
                    · Haftalık incelemeler:{" "}
                    {
                      data.reviews.filter((r) => r.pilotSiteId === site.id)
                        .length
                    }
                  </p>
                  <SiteMetrics metrics={metrics} />
                  {issues.length ? (
                    <ul className="mt-3 text-sm">
                      {issues.map((issue, index) => (
                        <li key={index}>
                          {label(issue.category)} · {issue.severity} ·{" "}
                          {issue.status}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <details className="mt-3">
                    <summary className="focus-ring min-h-11 cursor-pointer py-2">
                      Pilot verisi kaydet
                    </summary>
                    <div className="mt-2 grid gap-3">
                      <MiniForm
                        kind="baseline"
                        pilotSiteId={site.id}
                        title="Temel form metrikleri"
                        button="Temel veriyi kaydet"
                      >
                        <TextField
                          name="periodStart"
                          labelText="Dönem başlangıcı"
                          type="date"
                        />
                        <TextField
                          name="periodEnd"
                          labelText="Dönem bitişi"
                          type="date"
                        />
                        <TextField
                          name="views"
                          labelText="Form görüntülemeleri"
                          type="number"
                        />
                        <TextField
                          name="starts"
                          labelText="Form başlangıçları"
                          type="number"
                        />
                        <TextField
                          name="completions"
                          labelText="Tamamlamalar"
                          type="number"
                        />
                        <TextField
                          name="qualified"
                          labelText="Nitelikli müşteriler"
                          type="number"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="setup"
                        pilotSiteId={site.id}
                        title="Kurulum süresi"
                        button="Kurulum süresini kaydet"
                      >
                        <TextField
                          name="startedAt"
                          labelText="Kurulum başlangıcı"
                          type="datetime-local"
                        />
                        <TextField
                          name="completedAt"
                          labelText="Kurulum tamamlandı"
                          type="datetime-local"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="consent"
                        pilotSiteId={site.id}
                        title="Pilot onayı"
                        button="Onayı kaydet"
                      >
                        <Select
                          name="purpose"
                          options={[
                            "pilot_participation",
                            "feedback_interview",
                            "case_study",
                          ]}
                          labelText="Amaç"
                        />
                        <Select
                          name="granted"
                          options={["yes", "no"]}
                          labelText="Verildi"
                        />
                        <TextField
                          name="textVersion"
                          labelText="Metin sürümü"
                        />
                        <Select
                          name="source"
                          options={[
                            "contract",
                            "email_confirmation",
                            "dashboard",
                            "meeting_notes",
                          ]}
                          labelText="Kaynak"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="issue"
                        pilotSiteId={site.id}
                        title="Sorun (başlıkta kişisel veri olmasın)"
                        button="Sorun aç"
                      >
                        <Select
                          name="category"
                          options={issueCategories}
                          labelText="Kategori"
                        />
                        <Select
                          name="severity"
                          options={issueSeverities}
                          labelText="Önem"
                        />
                        <TextField name="title" labelText="Başlık" />
                      </MiniForm>
                      <MiniForm
                        kind="interview"
                        pilotSiteId={site.id}
                        title="Geri bildirim görüşmesi"
                        button="Görüşmeyi kaydet"
                      >
                        <TextField
                          name="interviewedOn"
                          labelText="Görüşme tarihi"
                          type="date"
                        />
                        <Select
                          name="paidContinuation"
                          options={["yes", "maybe", "no", "undecided"]}
                          labelText="Ücretli devam"
                        />
                        <TextField
                          name="easeScore"
                          labelText="Kolaylık puanı (1-5)"
                          type="number"
                        />
                        <Select
                          name="topBlocker"
                          options={issueCategories}
                          labelText="En büyük engel"
                        />
                        <TextField
                          name="notes"
                          labelText="Notlar (kişisel veri yok)"
                          required={false}
                        />
                      </MiniForm>
                      <MiniForm
                        kind="lead-flag"
                        pilotSiteId={site.id}
                        title="Müşteri kararı ve satış geri bildirimi"
                        button="Kararı kaydet"
                      >
                        <TextField name="leadId" labelText="Müşteri kimliği" />
                        <Select
                          name="verdict"
                          options={["valid", "false_lead", "spam"]}
                          labelText="Karar"
                        />
                        <Select
                          name="salesFeedback"
                          options={[
                            "useful",
                            "neutral",
                            "not_useful",
                            "no_contact",
                          ]}
                          labelText="Satış geri bildirimi"
                        />
                        <Select
                          name="dossierUsed"
                          options={["no", "yes"]}
                          labelText="Dosya kullanıldı"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="weekly-review"
                        pilotSiteId={site.id}
                        title="Haftalık inceleme (son 7 günün rakamlarını kaydeder)"
                        button="Haftalık incelemeyi kaydet"
                      >
                        <TextField name="summary" labelText="İnceleme özeti" />
                      </MiniForm>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
