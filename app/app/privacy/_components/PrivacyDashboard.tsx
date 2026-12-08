import Link from "next/link";

import {
  REJECTION_REASONS,
  RETENTION_FIELDS,
  SUPPORT_REASONS,
  VERIFICATION_METHODS,
  type ExportLink,
  type PrivacyOverview,
  type PrivacyRequest,
} from "@/lib/privacy/types";

import {
  completeErasureAction,
  createExportLinkAction,
  createRequestAction,
  grantSupportAction,
  rejectRequestAction,
  revokeExportLinkAction,
  revokeSupportAction,
  saveRetentionAction,
  verifyRequestAction,
} from "../actions";
import { ActionForm, PendingButton } from "./ActionForm";

const inputClass =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 text-sm";
const card = "rounded-card border-line bg-paper border p-5 sm:p-6";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const formatDate = (value: string) =>
  `${dateFormat.format(new Date(value))} UTC`;
const LABELS: Record<string, string> = {
  access_export: "Erişim ve dışa aktarma",
  erasure: "Silme",
  received: "Alındı",
  verified: "Doğrulandı",
  completed: "Tamamlandı",
  rejected: "Reddedildi",
  email_confirmation: "E-posta onayı",
  phone_confirmation: "Telefon onayı",
  identity_document: "Kimlik belgesi",
  account_owner: "Hesap sahibi",
  identity_not_verified: "Kimlik doğrulanamadı",
  duplicate_request: "Yinelenen talep",
  legal_obligation: "Yasal yükümlülük",
  withdrawn: "Geri çekildi",
  incident: "Olay incelemesi",
  configuration_help: "Yapılandırma desteği",
  data_request: "Veri talebi",
  billing_question: "Faturalandırma sorusu",
  analytics_events_anonymized: "Anonimleştirilen analiz olayları",
  external_lead_links: "Harici müşteri adayı bağlantıları",
  lead_qualifications: "Müşteri adayı nitelendirmeleri",
  conversion_completion_events: "Dönüşüm tamamlama olayları",
  messages: "Mesajlar",
  conversations: "Konuşmalar",
  visitor_identities: "Ziyaretçi kimlikleri",
  analytics_events: "Analiz olayları",
  closed_requests: "Kapatılan talepler",
  audit_events: "Denetim olayları",
  result_delivery: "Sonuç teslimi",
  widget: "Bileşen",
  form: "Form",
  requested_result_email: "Talep edilen sonuç e-postası",
};
const humanize = (value: string) =>
  LABELS[value] ??
  value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());

const STATUS_STYLE: Record<PrivacyRequest["status"], string> = {
  received: "bg-amber-100 text-amber-900",
  verified: "bg-sky-100 text-sky-900",
  completed: "bg-mint-soft text-mint-ink",
  rejected: "bg-black/5 text-black",
};

function Counts({ counts }: { counts: Record<string, number | boolean> }) {
  const entries = Object.entries(counts).filter(
    ([, value]) => typeof value === "number",
  );
  if (entries.length === 0) return null;
  return (
    <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {entries.map(([key, value]) => (
        <div key={key} className="flex gap-1">
          <dt className="text-body">{humanize(key)}</dt>
          <dd className="font-medium tabular-nums">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function RequestActions({
  request,
  links,
}: {
  request: PrivacyRequest;
  links: ExportLink[];
}) {
  if (request.status === "received")
    return (
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <ActionForm
          action={verifyRequestAction}
          label={`${request.id.slice(0, 8)} numaralı talep sahibini doğrula`}
          className="grid gap-2"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <label className="grid gap-1 text-sm font-medium">
            Doğrulama yöntemi
            <select name="method" className={inputClass} required>
              {VERIFICATION_METHODS.map((method) => (
                <option key={method} value={method}>
                  {humanize(method)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <PendingButton
              label="Doğrulandı olarak işaretle"
              pendingLabel="Kaydediliyor..."
            />
          </div>
        </ActionForm>
        <ActionForm
          action={rejectRequestAction}
          label={`${request.id.slice(0, 8)} numaralı talebi reddet`}
          className="grid gap-2"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <label className="grid gap-1 text-sm font-medium">
            Ret nedeni
            <select name="reason" className={inputClass} required>
              {REJECTION_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {humanize(reason)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <PendingButton
              label="Reddet"
              pendingLabel="Kaydediliyor..."
              tone="quiet"
            />
          </div>
        </ActionForm>
      </div>
    );
  if (request.status === "verified" && request.kind === "erasure")
    return (
      <ActionForm
        action={completeErasureAction}
        label={`${request.id.slice(0, 8)} numaralı talebin kişi verilerini sil`}
        className="mt-4 grid gap-2 sm:max-w-md"
      >
        <input type="hidden" name="requestId" value={request.id} />
        <p className="text-caption">
          Önce yüklenen dosyaları, ardından bu kişiye ait tüm ziyaretçi,
          konuşma, form, sonuç ve bağlantı kayıtlarını kaldırır. Analizler
          anonim sayılar olarak kalır. Bu işlem geri alınamaz.
        </p>
        <label className="grid gap-1 text-sm font-medium">
          Onaylamak için ERASE yazın
          <input
            name="confirm"
            className={inputClass}
            autoComplete="off"
            required
          />
        </label>
        <div>
          <PendingButton
            label="Kalıcı olarak sil"
            pendingLabel="Siliniyor..."
            tone="danger"
          />
        </div>
      </ActionForm>
    );
  if (request.kind === "access_export" && request.status !== "rejected")
    return (
      <div className="mt-4 grid gap-4">
        <form
          method="post"
          action={`/app/privacy/requests/${request.id}/export`}
        >
          <button
            type="submit"
            className="focus-ring border-line min-h-11 rounded-full border bg-paper px-5 text-sm font-medium"
          >
            Dışa aktarımı indir (JSON)
          </button>
        </form>
        {request.status === "completed" ? (
          <ActionForm
            action={createExportLinkAction}
            label={`${request.id.slice(0, 8)} numaralı talep için indirme bağlantısı oluştur`}
            className="grid gap-2 sm:grid-cols-[10rem_auto] sm:items-end"
          >
            <input type="hidden" name="requestId" value={request.id} />
            <label className="grid gap-1 text-sm font-medium">
              Geçerlilik süresi (gün)
              <input
                name="days"
                type="number"
                min={1}
                max={7}
                defaultValue={7}
                className={inputClass}
                required
              />
            </label>
            <div>
              <PendingButton
                label="İmzalı bağlantı oluştur"
                pendingLabel="Oluşturuluyor..."
              />
            </div>
          </ActionForm>
        ) : null}
        {links.length > 0 ? (
          <ul className="grid gap-2" aria-label="İndirme bağlantıları">
            {links.map((link) => (
              <li
                key={link.id}
                className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-2 text-sm"
              >
                <span>
                  {link.revokedAt
                    ? "İptal edildi"
                    : `${formatDate(link.expiresAt)} tarihinde sona erer`}{" "}
                  · {link.downloadCount}/{link.maxDownloads} indirme
                </span>
                {link.revokedAt ? null : (
                  <ActionForm
                    action={revokeExportLinkAction}
                    label={`${link.id.slice(0, 8)} numaralı indirme bağlantısını iptal et`}
                  >
                    <input type="hidden" name="linkId" value={link.id} />
                    <PendingButton
                      label="İptal et"
                      pendingLabel="İptal ediliyor..."
                      tone="quiet"
                    />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  return null;
}

export function PrivacyDashboard({ overview }: { overview: PrivacyOverview }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-label text-accent">KVKK ve GDPR</p>
          <h1 className="display-md mt-2 font-normal">
            Gizlilik ve veri hakları
          </h1>
          <p className="text-body mt-3 max-w-2xl">
            Erişim ve silme talepleri doğrulanır, 30 gün içinde yanıtlanır ve
            kişinin iletişim bilgileri olmadan kanıt olarak saklanır.
          </p>
        </div>
        <Link className="focus-ring text-link min-h-11" href="/app">
          Çalışma alanına dön
        </Link>
      </header>

      <section className={card} aria-labelledby="new-request-title">
        <h2 id="new-request-title" className="text-xl font-medium">
          Talep kaydet
        </h2>
        <p className="text-caption mt-1">
          İletişim bilgisi ziyaretçi ve form kayıtlarıyla eşleştirilir, ardından
          yalnızca özet değeri saklanır.
        </p>
        <ActionForm
          action={createRequestAction}
          label="İlgili kişi talebi kaydet"
          className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <label className="grid gap-1 text-sm font-medium">
            Talep türü
            <select name="kind" className={inputClass} required>
              <option value="access_export">Erişim ve dışa aktarma</option>
              <option value="erasure">Silme</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            E-posta veya telefon
            <input
              name="contact"
              className={inputClass}
              autoComplete="off"
              maxLength={254}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Konuşma kimliği (isteğe bağlı)
            <input
              name="conversationId"
              className={inputClass}
              autoComplete="off"
            />
          </label>
          <div className="sm:col-span-3">
            <PendingButton
              label="Talebi kaydet"
              pendingLabel="Eşleştiriliyor..."
            />
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="requests-title" className="space-y-3">
        <h2 id="requests-title" className="text-xl font-medium">
          Talepler
        </h2>
        {overview.requests.length === 0 ? (
          <p className={`${card} text-body`}>Henüz ilgili kişi talebi yok.</p>
        ) : (
          <ul className="grid gap-3">
            {overview.requests.map((request) => (
              <li key={request.id} className={card}>
                <article aria-label={`${humanize(request.kind)} talebi`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-medium">
                      {request.kind === "erasure"
                        ? "Silme"
                        : "Erişim ve dışa aktarma"}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[request.status]}`}
                    >
                      {humanize(request.status)}
                    </span>
                  </div>
                  <p className="text-caption mt-2">
                    {formatDate(request.receivedAt)} tarihinde alındı · son
                    tarih {formatDate(request.dueAt)} · {request.subjectCount}{" "}
                    eşleşen kayıt
                    {request.verificationMethod
                      ? ` · ${humanize(request.verificationMethod)} ile doğrulandı`
                      : ""}
                    {request.rejectionReason
                      ? ` · ${humanize(request.rejectionReason)}`
                      : ""}
                  </p>
                  <Counts counts={request.result} />
                  <RequestActions
                    request={request}
                    links={overview.exportLinks.filter(
                      (link) => link.requestId === request.id,
                    )}
                  />
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="retention-title">
        <h2 id="retention-title" className="text-xl font-medium">
          Saklama politikası
        </h2>
        <p className="text-caption mt-1">
          {overview.retentionCustomized
            ? "Özel politika kullanılıyor."
            : "Bir politika kaydedene kadar platform varsayılanları uygulanır."}{" "}
          Günlük çalışma bu sınırları aşan verileri siler veya anonimleştirir.
        </p>
        <ActionForm
          action={saveRetentionAction}
          label="Saklama politikası"
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {RETENTION_FIELDS.map((field) => (
            <label key={field.key} className="grid gap-1 text-sm font-medium">
              {field.label} (gün)
              <input
                name={field.key}
                type="number"
                min={field.min}
                max={field.max}
                defaultValue={overview.retention[field.key]}
                className={inputClass}
                required
              />
            </label>
          ))}
          <div className="sm:col-span-full">
            <PendingButton
              label="Politikayı kaydet"
              pendingLabel="Kaydediliyor..."
            />
          </div>
        </ActionForm>
        <h3 className="mt-6 font-medium">Son çalışmalar</h3>
        {overview.runs.length === 0 ? (
          <p className="text-body mt-2 text-sm">Henüz saklama çalışması yok.</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {overview.runs.map((run) => (
              <li key={run.id} className="border-line border-t pt-2 text-sm">
                <span className="font-mono text-xs">{run.runKey}</span> ·{" "}
                {formatDate(run.completedAt)}
                <Counts counts={run.counts} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="support-title">
        <h2 id="support-title" className="text-xl font-medium">
          Destek erişimi
        </h2>
        <p className="text-caption mt-1">
          Cael destek ekibi bir konuşmayı yalnızca izin verdiğiniz süre içinde
          okuyabilir. Her okuma denetlenir.
        </p>
        <ActionForm
          action={grantSupportAction}
          label="Destek erişimi ver"
          className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <label className="grid gap-1 text-sm font-medium">
            Destek kullanıcısı kimliği
            <input
              name="supportUserId"
              className={inputClass}
              autoComplete="off"
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Neden
            <select name="reason" className={inputClass} required>
              {SUPPORT_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {humanize(reason)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Saat (1–72)
            <input
              name="hours"
              type="number"
              min={1}
              max={72}
              defaultValue={24}
              className={inputClass}
              required
            />
          </label>
          <div className="sm:col-span-3">
            <PendingButton
              label="Erişim ver"
              pendingLabel="Erişim veriliyor..."
            />
          </div>
        </ActionForm>
        {overview.supportGrants.length === 0 ? (
          <p className="text-body mt-4 text-sm">
            Henüz destek erişimi verilmedi.
          </p>
        ) : (
          <ul className="mt-4 grid gap-2" aria-label="Destek erişimleri">
            {overview.supportGrants.map((grant) => (
              <li
                key={grant.id}
                className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-2 text-sm"
              >
                <span>
                  {humanize(grant.reason)} ·{" "}
                  {grant.revokedAt
                    ? "iptal edildi"
                    : `${formatDate(grant.expiresAt)} tarihine kadar`}
                </span>
                {grant.revokedAt ? null : (
                  <ActionForm
                    action={revokeSupportAction}
                    label={`${grant.id.slice(0, 8)} numaralı destek erişimini iptal et`}
                  >
                    <input type="hidden" name="grantId" value={grant.id} />
                    <PendingButton
                      label="İptal et"
                      pendingLabel="İptal ediliyor..."
                      tone="quiet"
                    />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="consent-title">
        <h2 id="consent-title" className="text-xl font-medium">
          İzin kayıtları
        </h2>
        <p className="text-caption mt-1">
          Her iznin amacı, metin sürümü, zamanı ve kaynağı; en yenisi önce.
        </p>
        {overview.consents.length === 0 ? (
          <p className="text-body mt-4 text-sm">Henüz izin kaydı yok.</p>
        ) : (
          <div
            className="focus-ring mt-4 overflow-x-auto"
            role="region"
            aria-label="İzin kayıtları tablosu"
            tabIndex={0}
          >
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-line border-b">
                  <th className="py-2 pr-3 font-medium">Amaç</th>
                  <th className="py-2 pr-3 font-medium">Metin</th>
                  <th className="py-2 pr-3 font-medium">Karar</th>
                  <th className="py-2 pr-3 font-medium">Kaynak</th>
                  <th className="py-2 font-medium">Kayıt zamanı</th>
                </tr>
              </thead>
              <tbody>
                {overview.consents.map((consent, index) => (
                  <tr key={index} className="border-line border-b">
                    <td className="py-2 pr-3">{humanize(consent.purpose)}</td>
                    <td className="py-2 pr-3 font-mono text-xs">
                      {consent.textVersion}
                    </td>
                    <td className="py-2 pr-3">
                      {consent.granted ? "İzin verildi" : "Reddedildi"}
                    </td>
                    <td className="py-2 pr-3">{humanize(consent.source)}</td>
                    <td className="py-2">{formatDate(consent.recordedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
