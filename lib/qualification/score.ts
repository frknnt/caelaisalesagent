import type {
  ConsentReceipt,
  EvidenceSource,
  QualificationCriterion,
  QualificationEvidence,
  QualificationInput,
  QualificationResult,
  QualificationRubric,
  RouteKind,
} from "./types";

export const DEFAULT_RUBRIC: QualificationRubric = {
  key: "cael-default",
  version: 1,
  criteria: [
    {
      key: "need",
      weight: 30,
      fields: ["need", "goal", "challenge", "intent"],
      required: true,
    },
    {
      key: "budget",
      weight: 25,
      fields: ["budget", "budget_range"],
      required: false,
    },
    {
      key: "timeline",
      weight: 20,
      fields: ["timeline", "timeframe", "start_date"],
      required: false,
    },
    {
      key: "authority",
      weight: 15,
      fields: ["authority", "role", "decision_role"],
      required: false,
    },
    {
      key: "engagement",
      weight: 10,
      fields: ["engagement", "result", "completed_form"],
      required: false,
    },
  ],
  thresholds: { qualified: 75, promising: 45 },
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const bounded = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, 240) : null;
};

const first = (...values: unknown[]) => {
  for (const value of values) {
    const clean = bounded(value);
    if (clean) return clean;
  }
  return null;
};

function findEvidence(
  criterion: QualificationCriterion,
  sources: Array<[EvidenceSource, Record<string, unknown>]>,
) {
  for (const [source, values] of sources) {
    for (const field of criterion.fields) {
      const value = bounded(values[field]);
      if (value) return { criterion: criterion.key, field, source, value };
    }
  }
  return null;
}

function consent(receipts: unknown) {
  const items = Array.isArray(receipts) ? (receipts as ConsentReceipt[]) : [];
  const valid = items.flatMap((item) => {
    const purpose = bounded(item.purpose);
    const textVersion = bounded(item.textVersion);
    const timestamp = bounded(item.acceptedAt) ?? bounded(item.timestamp);
    const source = bounded(item.source);
    return (item.granted === true || bounded(item.acceptedAt) !== null) &&
      purpose &&
      textVersion &&
      timestamp &&
      source
      ? [{ purpose, textVersion, timestamp, source }]
      : [];
  });
  return {
    marketing: valid.some(({ purpose }) => purpose === "marketing"),
    purposes: [...new Set(valid.map(({ purpose }) => purpose))].sort(),
    receipts: valid.sort((a, b) => a.purpose.localeCompare(b.purpose)),
  };
}

const objections = (value: unknown) => {
  const values = Array.isArray(value)
    ? value
    : (bounded(value)?.split(/[,;\n]/) ?? []);
  return [
    ...new Set(
      values.map(bounded).filter((item): item is string => Boolean(item)),
    ),
  ].sort();
};

export function qualifyLead(
  rubric: QualificationRubric,
  input: QualificationInput,
): QualificationResult {
  const confirmed = record(input.confirmedFields);
  const answers = record(input.answers);
  const context = record(input.leadContext);
  const page = record(input.pageContext);
  const sources: Array<[EvidenceSource, Record<string, unknown>]> = [
    ["confirmed_field", confirmed],
    ["submitted_answer", answers],
    ["lead_context", context],
  ];
  const evidence: QualificationEvidence[] = [];
  const reasonCodes: string[] = [];
  let score = 0;

  for (const criterion of rubric.criteria) {
    const found = findEvidence(criterion, sources);
    if (found) {
      evidence.push(found);
      score += criterion.weight;
      reasonCodes.push(`QUAL_${criterion.key.toUpperCase()}_CAPTURED`);
    } else {
      reasonCodes.push(`QUAL_${criterion.key.toUpperCase()}_MISSING`);
    }
  }
  score = Math.max(0, Math.min(100, score));
  const band =
    score >= rubric.thresholds.qualified
      ? "qualified"
      : score >= rubric.thresholds.promising
        ? "promising"
        : "developing";
  reasonCodes.push(`QUAL_BAND_${band.toUpperCase()}`);

  const consentState = consent(input.consentReceipts);
  for (const receipt of consentState.receipts) {
    evidence.push({
      criterion: "consent",
      field: receipt.purpose,
      source: "consent_receipt",
      value: `${receipt.textVersion} · ${receipt.timestamp} · ${receipt.source}`,
    });
  }
  const dossier = {
    need: first(
      confirmed.need,
      answers.need,
      answers.goal,
      context.need,
      context.intent,
    ),
    budget: first(
      confirmed.budget,
      answers.budget,
      answers.budget_range,
      context.budget,
    ),
    timeline: first(
      confirmed.timeline,
      answers.timeline,
      answers.timeframe,
      context.timeline,
    ),
    authority: first(
      confirmed.authority,
      answers.authority,
      answers.role,
      context.authority,
    ),
    objections: objections(answers.objections ?? context.objections),
    source: first(
      context.source,
      page.utm_source,
      page.referrerHost,
      "conversation",
    ),
    consent: consentState,
  };

  const allowedRoutes: RouteKind[] = ["self_service"];
  if (dossier.timeline) allowedRoutes.unshift("booking");
  if (dossier.budget && dossier.authority)
    allowedRoutes.unshift("quote_request");
  if (consentState.marketing) allowedRoutes.push("nurture");
  if (band === "qualified" || dossier.objections.length)
    allowedRoutes.unshift("human");
  const recommendedRoute = allowedRoutes[0] ?? "self_service";
  reasonCodes.push(`ROUTE_${recommendedRoute.toUpperCase()}_RECOMMENDED`);

  // Deliberately no read of input.narrativeSummary: model prose cannot become evidence.
  return {
    score,
    band,
    reasonCodes,
    evidence,
    dossier,
    recommendedRoute,
    allowedRoutes,
  };
}
