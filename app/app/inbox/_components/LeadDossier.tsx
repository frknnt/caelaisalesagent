import { ChevronDown, Sparkles } from "lucide-react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { cn } from "@/lib/cn";
import type { IntegrationPanelData } from "@/lib/connectors/runtime/panel";
import type { StoredQualification } from "@/lib/qualification/repository";
import type { RouteKind } from "@/lib/qualification/types";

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
  timeline: "Zaman",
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
      ? "bg-cael-soft text-cael-ink"
      : qualification.band === "promising"
        ? "bg-amber-soft text-amber-ink"
        : "bg-mist text-ink";

  return (
    <section aria-labelledby="lead-dossier-title" className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-body text-xs font-semibold uppercase">
            Müşteri dosyası
          </p>
          <h2
            id="lead-dossier-title"
            className="mt-0.5 text-sm font-semibold tracking-tight"
          >
            En iyi sonraki aksiyon
          </h2>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
            scoreTone,
          )}
        >
          <span>{qualification.score}</span>
          <span aria-hidden="true">·</span>
          <span>{bandLabels[qualification.band] ?? qualification.band}</span>
        </span>
      </div>

      <dl className="space-y-2 text-xs">
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-2">
          <dt className="text-body">Önerilen</dt>
          <dd className="font-semibold">
            {labels[qualification.recommendedRoute]}
          </dd>
        </div>
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-2">
          <dt className="text-body">Ölçüt</dt>
          <dd className="text-body font-mono">
            {qualification.rubricKey} v{qualification.rubricVersion}
          </dd>
        </div>
        {Object.entries(dossierLabels).map(([key, label]) => {
          const value =
            qualification.dossier[key as keyof typeof dossierLabels];
          return (
            <div
              key={key}
              className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-2"
            >
              <dt className="text-body">{label}</dt>
              <dd
                className={cn(
                  "break-words",
                  value ? "font-medium text-ink" : "text-body",
                )}
              >
                {value ?? "Yakalanmadı"}
              </dd>
            </div>
          );
        })}
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-2">
          <dt className="text-body">İtirazlar</dt>
          <dd
            className={
              qualification.dossier.objections.length
                ? "font-medium text-ink"
                : "text-body"
            }
          >
            {qualification.dossier.objections.join(", ") || "Yakalanmadı"}
          </dd>
        </div>
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-2">
          <dt className="text-body">Onay</dt>
          <dd
            className={
              qualification.dossier.consent.purposes.length
                ? "font-medium text-ink"
                : "text-body"
            }
          >
            {qualification.dossier.consent.purposes.join(", ") ||
              "Kaydedilmiş onay yok"}
          </dd>
        </div>
      </dl>

      {qualification.narrativeSummary ? (
        <div className="bg-mist/70 rounded-xl p-3 text-xs">
          <p className="flex items-center gap-1.5 font-semibold">
            <Sparkles aria-hidden="true" className="text-cael size-3.5" />
            AI özeti — yalnızca bağlam
          </p>
          <p className="text-body mt-1 leading-relaxed">
            {qualification.narrativeSummary}
          </p>
          <p className="text-body mt-1.5 text-[0.6875rem]">
            Bu metin puanlama kanıtı değildir.
          </p>
        </div>
      ) : null}

      <details className="border-line group border-t pt-3 text-xs">
        <summary className="focus-ring text-body hover:text-ink flex cursor-pointer list-none items-center justify-between gap-2 font-medium">
          <span>Nedenler ve kanıtlar ({qualification.evidence.length})</span>
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 transition group-open:rotate-180"
          />
        </summary>
        <ul className="mt-2.5 flex flex-wrap gap-1">
          {qualification.reasonCodes.map((reason) => (
            <li
              key={reason}
              className="bg-mist text-body rounded-md px-1.5 py-0.5 font-mono text-[0.6875rem]"
            >
              {reason}
            </li>
          ))}
        </ul>
        {qualification.evidence.length ? (
          <ul className="mt-2.5 space-y-2">
            {qualification.evidence.map((item) => (
              <li
                key={`${item.criterion}:${item.field}:${item.source}`}
                className="border-line border-l-2 pl-2.5"
              >
                <span className="font-medium capitalize">{item.criterion}</span>
                : {item.value}
                <span className="text-body mt-0.5 block text-[0.6875rem]">
                  {item.source} · {item.field}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body mt-2">Nitelendirme kanıtı yakalanmadı.</p>
        )}
      </details>

      <div
        className="space-y-1.5 border-t border-line pt-3"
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
              className="min-h-9 w-full rounded-full px-3.5 py-2 text-xs"
            />
          </form>
        ))}
      </div>

      {qualification.selectedRoute ? (
        <p
          role="status"
          className="bg-cael-soft text-cael-ink rounded-xl px-3 py-2 text-xs font-medium"
        >
          Kaydedilen yönlendirme: {labels[qualification.selectedRoute]}
        </p>
      ) : null}

      <section
        className="border-line space-y-2 border-t pt-3 text-xs"
        aria-labelledby="delivery-title"
      >
        <h3 id="delivery-title" className="text-body font-semibold uppercase">
          Harici teslimat
        </h3>
        {!integration?.jobs.length && !integration?.appointment ? (
          <p className="text-body leading-relaxed">
            Henüz bağlayıcı işi yok. İzin verilen bir yönlendirme
            kaydedildiğinde yapılandırılmış CRM ve webhook hedefleri kuyruğa
            alınır.
          </p>
        ) : null}
        {integration?.externalIds.length ? (
          <ul className="text-body space-y-1">
            {integration.externalIds.map((link) => (
              <li
                key={`${link.kind}:${link.externalId}`}
                className="flex items-baseline justify-between gap-2"
              >
                <span>{link.kind}</span>
                <span className="truncate font-mono text-ink">
                  {link.externalId}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {integration?.appointment ? (
          <p className="bg-cael-soft text-cael-ink rounded-xl p-2.5">
            Randevu{" "}
            {appointmentStatusLabels[integration.appointment.status] ??
              integration.appointment.status}
            :{" "}
            {new Intl.DateTimeFormat("tr-TR", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Europe/Istanbul",
            }).format(new Date(integration.appointment.startsAt))}
            <span className="mt-1 block font-mono text-[0.6875rem]">
              {integration.appointment.externalId}
            </span>
          </p>
        ) : null}
        {integration?.jobs.length ? (
          <ul className="space-y-2" aria-label="Bağlayıcı çalışma durumu">
            {integration.jobs.map((job) => (
              <li
                key={job.id}
                className="border-line bg-mist/40 rounded-xl border p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{job.connectorName}</span>
                  <span className="bg-paper border-line rounded-full border px-2 py-0.5 text-[0.6875rem]">
                    {jobStatusLabels[job.status] ??
                      job.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="text-body mt-1">
                  {job.operation} · deneme {job.attemptCount}/{job.maxAttempts}
                </p>
                {job.lastErrorCode ? (
                  <p className="text-rose-ink mt-1 font-medium">
                    Hata: {job.lastErrorCode}
                  </p>
                ) : null}
                {job.externalId ? (
                  <p className="mt-1 font-mono">{job.externalId}</p>
                ) : null}
                {["retry_wait", "dead_letter"].includes(job.status) ? (
                  <form action={retryConnectorJob} className="mt-2">
                    <input type="hidden" name="jobId" value={job.id} />
                    <input
                      type="hidden"
                      name="conversationId"
                      value={conversationId}
                    />
                    <SubmitButton
                      label="Teslimatı yeniden dene"
                      pendingLabel="Yeniden deneme kuyruğa alınıyor…"
                      className="min-h-8 w-full rounded-full px-3 py-1.5 text-xs"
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
          className="border-line space-y-2 border-t pt-3 text-xs"
          aria-labelledby="booking-title"
        >
          <h3 id="booking-title" className="text-body font-semibold uppercase">
            Takvim randevusu
          </h3>
          {!integration?.calendar ? (
            <p className="text-body">
              Bu müşteri için takvim bağlayıcısı yapılandırılmamış.
            </p>
          ) : integration.calendar.errorCode ? (
            <p
              role="alert"
              className="bg-rose-soft text-rose-ink rounded-xl p-2.5"
            >
              Takvim kullanılamıyor: {integration.calendar.errorCode}
            </p>
          ) : integration.calendar.slots.length ? (
            <form action={bookLeadAppointment} className="space-y-2">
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
              <label className="grid gap-1 font-medium">
                Uygun saat
                <select
                  name="slotId"
                  className="border-line bg-paper focus-ring w-full rounded-xl border px-3 py-2 text-xs"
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
                className="min-h-9 w-full rounded-full px-3.5 py-2 text-xs"
              />
            </form>
          ) : (
            <p className="text-body">Uygun saat yok.</p>
          )}
        </section>
      ) : null}
    </section>
  );
}
