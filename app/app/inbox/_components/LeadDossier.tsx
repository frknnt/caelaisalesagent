import { SubmitButton } from "@/components/forms/SubmitButton";
import type { StoredQualification } from "@/lib/qualification/repository";
import type { RouteKind } from "@/lib/qualification/types";
import type { IntegrationPanelData } from "@/lib/connectors/runtime/panel";

import {
  bookLeadAppointment,
  retryConnectorJob,
  selectLeadRoute,
} from "../actions";

const labels: Record<RouteKind, string> = {
  human: "İnsan takibi",
  booking: "Randevu sun",
  quote_request: "Teklif iste",
  nurture: "Takip akışına ekle",
  self_service: "Self servis gönder",
};

const dossierLabels = {
  need: "İhtiyaç",
  budget: "Bütçe",
  timeline: "Zaman çizelgesi",
  authority: "Yetki",
  source: "Kaynak",
} as const;

const bandLabels: Record<string, string> = {
  qualified: "Nitelikli",
  promising: "Umut verici",
  developing: "Gelişiyor",
};
const jobStatusLabels: Record<string, string> = {
  queued: "Kuyrukta",
  running: "Çalışıyor",
  retry_wait: "Yeniden deneme bekliyor",
  delivered: "Teslim edildi",
  failed: "Başarısız",
  dead_letter: "İşlem dışı kuyruğunda",
};
const appointmentStatusLabels: Record<string, string> = {
  booked: "rezerve edildi",
  pending: "bekliyor",
  cancelled: "iptal edildi",
};

export function LeadDossier({
  qualification,
  integration = null,
  conversationId = "",
}: {
  qualification: StoredQualification;
  integration?: IntegrationPanelData | null;
  conversationId?: string;
}) {
  const scoreTone =
    qualification.band === "qualified"
      ? "border-mint bg-mint-soft"
      : qualification.band === "promising"
        ? "border-violet bg-violet-soft"
        : "border-line bg-mist";
  return (
    <section
      className="border-line border bg-paper p-4"
      aria-labelledby="lead-dossier-title"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-violet-ink">
            Müşteri dosyası
          </p>
          <h2 id="lead-dossier-title" className="mt-1 text-lg font-medium">
            En iyi sonraki aksiyon
          </h2>
        </div>
        <div className={`min-w-16 border px-3 py-2 text-center ${scoreTone}`}>
          <strong className="block text-2xl leading-none">
            {qualification.score}
          </strong>
          <span className="text-xs">
            {bandLabels[qualification.band] ?? qualification.band}
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm">
        Önerilen: <strong>{labels[qualification.recommendedRoute]}</strong>
      </p>
      <p className="mt-1 text-xs text-body">
        Ölçüt {qualification.rubricKey} v{qualification.rubricVersion}
      </p>

      <dl className="border-line mt-4 grid gap-3 border-y py-4 text-sm">
        {Object.entries(dossierLabels).map(([key, label]) => (
          <div key={key}>
            <dt className="text-body">{label}</dt>
            <dd className="mt-0.5 font-medium">
              {qualification.dossier[key as keyof typeof dossierLabels] ??
                "Yakalanmadı"}
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-body">İtirazlar</dt>
          <dd className="mt-0.5 font-medium">
            {qualification.dossier.objections.join(", ") || "Yakalanmadı"}
          </dd>
        </div>
        <div>
          <dt className="text-body">Onay</dt>
          <dd className="mt-0.5 font-medium">
            {qualification.dossier.consent.purposes.join(", ") ||
              "Kaydedilmiş onay yok"}
          </dd>
        </div>
      </dl>

      <details className="border-line mt-4 border-b pb-4">
        <summary className="focus-ring min-h-11 cursor-pointer py-2 font-medium">
          Nedenler ve kanıtlar ({qualification.evidence.length})
        </summary>
        <ul className="mt-2 space-y-2 text-sm">
          {qualification.reasonCodes.map((reason) => (
            <li key={reason} className="font-mono text-xs text-body">
              {reason}
            </li>
          ))}
        </ul>
        {qualification.evidence.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {qualification.evidence.map((item) => (
              <li
                key={`${item.criterion}:${item.field}:${item.source}`}
                className="border-line border-l-2 pl-3"
              >
                <span className="font-medium capitalize">{item.criterion}</span>
                : {item.value}
                <span className="mt-0.5 block text-xs text-body">
                  {item.source} · {item.field}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-body">
            Nitelendirme kanıtı yakalanmadı.
          </p>
        )}
      </details>

      {qualification.narrativeSummary ? (
        <div className="mt-4 border border-violet bg-violet-soft p-3 text-sm">
          <p className="font-medium">AI özeti — yalnızca bağlam</p>
          <p className="mt-1 text-body">{qualification.narrativeSummary}</p>
          <p className="mt-2 text-xs text-body">
            Bu metin puanlama kanıtı değildir.
          </p>
        </div>
      ) : null}

      <div
        className="mt-4 grid gap-2"
        aria-label="İzin verilen müşteri yönlendirmeleri"
      >
        {qualification.allowedRoutes.map((route) => (
          <form action={selectLeadRoute} key={route}>
            <input
              type="hidden"
              name="qualificationId"
              value={qualification.id}
            />
            <input type="hidden" name="route" value={route} />
            <SubmitButton
              label={`${route === qualification.recommendedRoute ? "Önerilen · " : ""}${labels[route]}`}
              pendingLabel="Kaydediliyor…"
              className="w-full"
            />
          </form>
        ))}
      </div>
      {qualification.selectedRoute ? (
        <p
          role="status"
          className="mt-3 border border-mint bg-mint-soft px-3 py-2 text-sm"
        >
          Kaydedilen yönlendirme: {labels[qualification.selectedRoute]}
        </p>
      ) : null}

      <section
        className="border-line mt-5 border-t pt-4"
        aria-labelledby="delivery-title"
      >
        <h3 id="delivery-title" className="font-medium">
          Harici teslimat
        </h3>
        {!integration?.jobs.length && !integration?.appointment ? (
          <p className="mt-2 text-sm text-body">
            Henüz bağlayıcı işi yok. İzin verilen bir yönlendirme
            kaydedildiğinde yapılandırılmış CRM ve webhook hedefleri kuyruğa
            alınır.
          </p>
        ) : null}
        {integration?.externalIds.length ? (
          <ul className="mt-3 space-y-1 text-xs text-body">
            {integration.externalIds.map((link) => (
              <li key={`${link.kind}:${link.externalId}`}>
                {link.kind}:{" "}
                <span className="font-mono">{link.externalId}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {integration?.appointment ? (
          <p className="mt-3 border border-mint bg-mint-soft p-3 text-sm">
            Randevu{" "}
            {appointmentStatusLabels[integration.appointment.status] ??
              integration.appointment.status}
            :{" "}
            {new Intl.DateTimeFormat("tr-TR", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Europe/Istanbul",
            }).format(new Date(integration.appointment.startsAt))}
            <span className="mt-1 block font-mono text-xs">
              {integration.appointment.externalId}
            </span>
          </p>
        ) : null}
        {integration?.jobs.length ? (
          <ul className="mt-3 space-y-2" aria-label="Bağlayıcı çalışma durumu">
            {integration.jobs.map((job) => (
              <li key={job.id} className="border-line border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{job.connectorName}</span>
                  <span className="rounded-full bg-mist px-2 py-1 text-xs">
                    {jobStatusLabels[job.status] ??
                      job.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-body">
                  {job.operation} · deneme {job.attemptCount}/{job.maxAttempts}
                </p>
                {job.lastErrorCode ? (
                  <p className="mt-2 text-xs text-rose-ink">
                    Hata: {job.lastErrorCode}
                  </p>
                ) : null}
                {job.externalId ? (
                  <p className="mt-2 font-mono text-xs">{job.externalId}</p>
                ) : null}
                {["retry_wait", "dead_letter"].includes(job.status) ? (
                  <form action={retryConnectorJob} className="mt-3">
                    <input type="hidden" name="jobId" value={job.id} />
                    <input
                      type="hidden"
                      name="conversationId"
                      value={conversationId}
                    />
                    <SubmitButton
                      label="Teslimatı yeniden dene"
                      pendingLabel="Yeniden deneme kuyruğa alınıyor…"
                    />
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {qualification.selectedRoute === "booking" &&
      !integration?.appointment ? (
        <section
          className="border-line mt-5 border-t pt-4"
          aria-labelledby="booking-title"
        >
          <h3 id="booking-title" className="font-medium">
            Takvim randevusu
          </h3>
          {!integration?.calendar ? (
            <p className="mt-2 text-sm text-body">
              Bu müşteri için takvim bağlayıcısı yapılandırılmamış.
            </p>
          ) : integration.calendar.errorCode ? (
            <p
              role="alert"
              className="mt-2 border border-rose-ink bg-rose-soft p-3 text-sm"
            >
              Takvim kullanılamıyor: {integration.calendar.errorCode}
            </p>
          ) : integration.calendar.slots.length ? (
            <form action={bookLeadAppointment} className="mt-3 grid gap-2">
              <input
                type="hidden"
                name="qualificationId"
                value={qualification.id}
              />
              <input
                type="hidden"
                name="configId"
                value={integration.calendar.configId}
              />
              <input
                type="hidden"
                name="conversationId"
                value={conversationId}
              />
              <label className="grid gap-1 text-sm font-medium">
                Uygun saat
                <select
                  name="slotId"
                  className="border-line focus-ring min-h-11 w-full border bg-white px-3 py-2"
                >
                  {integration.calendar.slots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton
                label="Randevu oluştur"
                pendingLabel="Randevu kuyruğa alınıyor…"
              />
            </form>
          ) : (
            <p className="mt-2 text-sm text-body">Uygun saat yok.</p>
          )}
        </section>
      ) : null}
    </section>
  );
}
