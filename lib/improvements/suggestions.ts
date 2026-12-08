import type { AnalyticsReport } from "@/lib/analytics/report";
import {
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

import type { SuggestionEvidence } from "./types";

export const MIN_SUGGESTION_SAMPLE = 30;
export const DROP_OFF_THRESHOLD = 0.35;
const CONTACT_TYPES = new Set(["email", "phone"]);

export type SuggestionAction = "make_optional" | "move_later" | "review_copy";

export type Bottleneck =
  | {
      kind: "question";
      fieldKey: string;
      label: string;
      action: SuggestionAction;
      summary: string;
      evidence: SuggestionEvidence;
      /** Present only when the change can be drafted automatically. */
      proposedDefinition: ConversionSchemaDefinition | null;
    }
  | {
      kind: "insufficient_sample";
      fieldKey: string;
      label: string;
      summary: string;
      evidence: SuggestionEvidence;
    }
  | {
      kind: "funnel";
      stage: string;
      summary: string;
      evidence: SuggestionEvidence;
    };

function questionEvidence(
  row: AnalyticsReport["questionDropOff"][number],
  window: string,
): SuggestionEvidence {
  return {
    metric: "question_drop_off",
    fieldKey: row.fieldKey,
    value: Number(row.dropOffRate.toFixed(4)),
    numerator: row.viewed - row.completed,
    denominator: row.viewed,
    sampleSize: row.viewed,
    window,
  };
}

function withField(
  definition: ConversionSchemaDefinition,
  fieldId: string,
  action: Exclude<SuggestionAction, "review_copy">,
): ConversionSchemaDefinition | null {
  const next: ConversionSchemaDefinition = structuredClone(definition);
  if (action === "make_optional") {
    const field = next.fields.find((item) => item.id === fieldId);
    if (!field) return null;
    field.required = false;
  } else {
    if (next.steps.length < 2) return null;
    const from = next.steps.find((step) => step.fieldIds.includes(fieldId));
    const last = next.steps[next.steps.length - 1]!;
    if (!from || from === last || from.fieldIds.length < 2) return null;
    from.fieldIds = from.fieldIds.filter((id) => id !== fieldId);
    last.fieldIds = [...last.fieldIds, fieldId];
  }
  return validateSchemaDefinition(next).ok ? next : null;
}

/**
 * Turns the analytics report into evidence-backed bottlenecks. No sample, no
 * suggestion: questions below the minimum are reported as such and are never
 * drafted. Suggestions are proposals only; nothing is applied here.
 */
export function analyzeBottlenecks(input: {
  report: AnalyticsReport;
  definition: ConversionSchemaDefinition;
  window: string;
  minSample?: number;
  threshold?: number;
}): Bottleneck[] {
  const minSample = input.minSample ?? MIN_SUGGESTION_SAMPLE;
  const threshold = input.threshold ?? DROP_OFF_THRESHOLD;
  const fields = new Map(
    input.definition.fields.map((field) => [field.id, field]),
  );
  const firstStep = new Set(input.definition.steps[0]?.fieldIds ?? []);
  const out: Bottleneck[] = [];

  for (const row of input.report.questionDropOff) {
    const field = fields.get(row.fieldKey);
    if (!field) continue;
    const evidence = questionEvidence(row, input.window);
    if (row.viewed < minSample) {
      if (row.dropOffRate >= threshold)
        out.push({
          kind: "insufficient_sample",
          fieldKey: field.id,
          label: field.label,
          summary: `Bu soruyu yalnızca ${row.viewed} ziyaretçi gördü (${minSample} gerekli). Henüz değişiklik önerilmiyor.`,
          evidence,
        });
      continue;
    }
    if (row.dropOffRate < threshold) continue;
    const isContact = CONTACT_TYPES.has(field.type) || field.type === "consent";
    const action: SuggestionAction =
      field.required && !isContact
        ? "make_optional"
        : !isContact && firstStep.has(field.id)
          ? "move_later"
          : "review_copy";
    const proposedDefinition =
      action === "review_copy"
        ? null
        : withField(input.definition, field.id, action);
    const rate = `${Math.round(row.dropOffRate * 100)}%`;
    out.push({
      kind: "question",
      fieldKey: field.id,
      label: field.label,
      action: proposedDefinition ? action : "review_copy",
      summary:
        proposedDefinition && action === "make_optional"
          ? `${row.viewed} ziyaretçinin ${rate} kadarı bu zorunlu soruda ayrılıyor. Soruyu isteğe bağlı yapın.`
          : proposedDefinition && action === "move_later"
            ? `${row.viewed} ziyaretçinin ${rate} kadarı bu erken soruda ayrılıyor. Soruyu son adımda sorun.`
            : `${row.viewed} ziyaretçinin ${rate} kadarı burada ayrılıyor. Metni inceleyin; bu soru otomatik değiştirilmez.`,
      evidence,
      proposedDefinition,
    });
  }

  // Largest relative drop between consecutive funnel stages with traffic.
  const stages = input.report.funnel.filter((stage) => stage.count > 0);
  let worst: Bottleneck | null = null;
  let worstRate = 0;
  for (let index = 1; index < stages.length; index += 1) {
    const from = stages[index - 1]!;
    const to = stages[index]!;
    if (from.count < minSample || to.count >= from.count) continue;
    const rate = (from.count - to.count) / from.count;
    if (rate > worstRate) {
      worstRate = rate;
      worst = {
        kind: "funnel",
        stage: `${from.type}->${to.type}`,
        summary: `${from.count} oturumun %${Math.round(rate * 100)} kadarı ${from.type} adımından ${to.type} adımına geçmiyor.`,
        evidence: {
          metric: "funnel_step_drop",
          stage: `${from.type}->${to.type}`,
          value: Number(rate.toFixed(4)),
          numerator: from.count - to.count,
          denominator: from.count,
          sampleSize: from.count,
          window: input.window,
        },
      };
    }
  }
  if (worst) out.push(worst);
  return out;
}
