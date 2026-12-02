import { SubmitButton } from "@/components/forms/SubmitButton";
import type { StoredQualification } from "@/lib/qualification/repository";
import type { RouteKind } from "@/lib/qualification/types";

import { selectLeadRoute } from "../actions";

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
}: {
  qualification: StoredQualification;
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
    </section>
  );
}
