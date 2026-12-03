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
  human: "Human follow-up",
  booking: "Offer booking",
  quote_request: "Request a quote",
  nurture: "Add to nurture",
  self_service: "Send self-service",
};

const dossierLabels = {
  need: "Need",
  budget: "Budget",
  timeline: "Timeline",
  authority: "Authority",
  source: "Source",
} as const;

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
            Lead dossier
          </p>
          <h2 id="lead-dossier-title" className="mt-1 text-lg font-medium">
            Next best action
          </h2>
        </div>
        <div className={`min-w-16 border px-3 py-2 text-center ${scoreTone}`}>
          <strong className="block text-2xl leading-none">
            {qualification.score}
          </strong>
          <span className="text-xs capitalize">{qualification.band}</span>
        </div>
      </div>
      <p className="mt-3 text-sm">
        Recommended: <strong>{labels[qualification.recommendedRoute]}</strong>
      </p>
      <p className="mt-1 text-xs text-body">
        Rubric {qualification.rubricKey} v{qualification.rubricVersion}
      </p>

      <dl className="border-line mt-4 grid gap-3 border-y py-4 text-sm">
        {Object.entries(dossierLabels).map(([key, label]) => (
          <div key={key}>
            <dt className="text-body">{label}</dt>
            <dd className="mt-0.5 font-medium">
              {qualification.dossier[key as keyof typeof dossierLabels] ??
                "Not captured"}
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-body">Objections</dt>
          <dd className="mt-0.5 font-medium">
            {qualification.dossier.objections.join(", ") || "None captured"}
          </dd>
        </div>
        <div>
          <dt className="text-body">Consent</dt>
          <dd className="mt-0.5 font-medium">
            {qualification.dossier.consent.purposes.join(", ") ||
              "No recorded consent"}
          </dd>
        </div>
      </dl>

      <details className="border-line mt-4 border-b pb-4">
        <summary className="focus-ring min-h-11 cursor-pointer py-2 font-medium">
          Reasons and evidence ({qualification.evidence.length})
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
            No qualifying evidence captured.
          </p>
        )}
      </details>

      {qualification.narrativeSummary ? (
        <div className="mt-4 border border-violet bg-violet-soft p-3 text-sm">
          <p className="font-medium">AI summary — context only</p>
          <p className="mt-1 text-body">{qualification.narrativeSummary}</p>
          <p className="mt-2 text-xs text-body">
            This text is not scoring evidence.
          </p>
        </div>
      ) : null}

      <div className="mt-4 grid gap-2" aria-label="Allowed lead routes">
        {qualification.allowedRoutes.map((route) => (
          <form action={selectLeadRoute} key={route}>
            <input
              type="hidden"
              name="qualificationId"
              value={qualification.id}
            />
            <input type="hidden" name="route" value={route} />
            <SubmitButton
              label={`${route === qualification.recommendedRoute ? "Recommended · " : ""}${labels[route]}`}
              pendingLabel="Recording…"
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
          Recorded route: {labels[qualification.selectedRoute]}
        </p>
      ) : null}

      <section
        className="border-line mt-5 border-t pt-4"
        aria-labelledby="delivery-title"
      >
        <h3 id="delivery-title" className="font-medium">
          External delivery
        </h3>
        {!integration?.jobs.length && !integration?.appointment ? (
          <p className="mt-2 text-sm text-body">
            No connector jobs yet. Recording an allowed route queues configured
            CRM and webhook destinations.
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
            Appointment {integration.appointment.status}:{" "}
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
          <ul className="mt-3 space-y-2" aria-label="Connector run status">
            {integration.jobs.map((job) => (
              <li key={job.id} className="border-line border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{job.connectorName}</span>
                  <span className="rounded-full bg-mist px-2 py-1 text-xs">
                    {job.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-body">
                  {job.operation} · attempt {job.attemptCount}/{job.maxAttempts}
                </p>
                {job.lastErrorCode ? (
                  <p className="mt-2 text-xs text-rose-ink">
                    Error: {job.lastErrorCode}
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
                      label="Retry delivery"
                      pendingLabel="Queueing retry…"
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
            Calendar booking
          </h3>
          {!integration?.calendar ? (
            <p className="mt-2 text-sm text-body">
              No calendar connector is configured for this lead.
            </p>
          ) : integration.calendar.errorCode ? (
            <p
              role="alert"
              className="mt-2 border border-rose-ink bg-rose-soft p-3 text-sm"
            >
              Calendar unavailable: {integration.calendar.errorCode}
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
                Available time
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
                label="Book appointment"
                pendingLabel="Queueing booking…"
              />
            </form>
          ) : (
            <p className="mt-2 text-sm text-body">No available slots.</p>
          )}
        </section>
      ) : null}
    </section>
  );
}
