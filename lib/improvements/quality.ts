import {
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import {
  validateResultTemplateDefinition,
  type ResultTemplateDefinition,
} from "@/lib/instant-results/types";

import { SENSITIVE_FIELD_PATTERN } from "./risk";
import type { DraftRubric, QualityCheck, QualityEvaluation } from "./types";

const CRITERIA = new Set([
  "need",
  "budget",
  "timeline",
  "authority",
  "engagement",
]);
const PASS_SCORE = 60;

/** Same contract the database enforces (`private.assert_improvement_rubric`). */
export function validateDraftRubric(
  value: unknown,
): { ok: true; value: DraftRubric } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const rubric = value as Partial<DraftRubric> | null;
  if (!rubric || typeof rubric !== "object" || Array.isArray(rubric))
    return { ok: false, errors: ["Rubric must be an object."] };
  if (
    typeof rubric.key !== "string" ||
    !/^[a-z][a-z0-9_-]{2,49}$/.test(rubric.key)
  )
    errors.push("Rubric key is invalid.");
  const criteria = Array.isArray(rubric.criteria) ? rubric.criteria : [];
  if (criteria.length < 1 || criteria.length > 5)
    errors.push("Rubric needs 1 to 5 criteria.");
  const keys = new Set<string>();
  for (const criterion of criteria) {
    if (
      !criterion ||
      !CRITERIA.has(String(criterion.key)) ||
      keys.has(String(criterion.key)) ||
      !Number.isInteger(criterion.weight) ||
      criterion.weight < 0 ||
      criterion.weight > 100 ||
      !Array.isArray(criterion.fields) ||
      criterion.fields.some((field) => typeof field !== "string") ||
      typeof criterion.required !== "boolean"
    )
      errors.push(`Rubric criterion ${String(criterion?.key)} is invalid.`);
    keys.add(String(criterion?.key));
  }
  const thresholds = rubric.thresholds;
  if (
    !thresholds ||
    !Number.isInteger(thresholds.qualified) ||
    !Number.isInteger(thresholds.promising) ||
    thresholds.qualified > 100 ||
    thresholds.promising < 0 ||
    thresholds.promising >= thresholds.qualified
  )
    errors.push("Rubric thresholds are invalid.");
  return errors.length
    ? { ok: false, errors }
    : { ok: true, value: rubric as DraftRubric };
}

/**
 * Template quality evaluation. Deterministic and explainable: a failing check
 * blocks publishing (enforced again by the database on `quality.passed`).
 */
export function evaluateTemplateQuality(input: {
  definition: ConversionSchemaDefinition;
  rubric?: DraftRubric | null;
  resultTemplate?: ResultTemplateDefinition | null;
}): QualityEvaluation {
  const checks: QualityCheck[] = [];
  const add = (id: string, status: QualityCheck["status"], message: string) =>
    checks.push({ id, status, message });
  const schema = validateSchemaDefinition(input.definition);
  if (!schema.ok) {
    add("schema_valid", "fail", schema.errors.slice(0, 3).join(" "));
    return { score: 0, passed: false, checks };
  }
  add("schema_valid", "pass", "Schema passes the form contract.");
  const { fields, steps } = schema.value;
  const ids = new Set(fields.map((field) => field.id));

  add(
    "has_contact",
    fields.some((field) => field.type === "email" || field.type === "phone")
      ? "pass"
      : "fail",
    "A lead form needs an email or phone question to follow up.",
  );
  add(
    "field_count",
    fields.length <= 8 ? "pass" : fields.length <= 12 ? "warn" : "fail",
    `${fields.length} questions (aim for 8 or fewer).`,
  );
  const required = fields.filter((field) => field.required).length;
  add(
    "required_ratio",
    required / fields.length <= 0.7 ? "pass" : "warn",
    `${required} of ${fields.length} questions are required.`,
  );
  const first = steps[0]?.fieldIds.length ?? 0;
  add(
    "first_step_size",
    first <= 4 ? "pass" : "warn",
    `First step asks ${first} questions (aim for 4 or fewer).`,
  );
  const forced = fields.some(
    (field) =>
      field.type === "consent" &&
      field.required &&
      field.consent?.purpose === "marketing",
  );
  add(
    "optional_marketing_consent",
    forced ? "warn" : "pass",
    forced
      ? "Marketing permission should not block submission."
      : "Marketing permission is optional or absent.",
  );
  const sensitive = fields.filter((field) =>
    SENSITIVE_FIELD_PATTERN.test(`${field.id} ${field.label}`),
  );
  add(
    "data_minimisation",
    sensitive.length ? "warn" : "pass",
    sensitive.length
      ? `Sensitive questions: ${sensitive.map((field) => field.id).join(", ")}.`
      : "No sensitive questions.",
  );
  if (input.rubric) {
    const rubric = validateDraftRubric(input.rubric);
    const unknown = rubric.ok
      ? rubric.value.criteria
          .flatMap((criterion) => criterion.fields)
          .filter((field) => !ids.has(field))
      : [];
    add(
      "rubric_references",
      !rubric.ok ? "fail" : unknown.length ? "warn" : "pass",
      !rubric.ok
        ? rubric.errors.join(" ")
        : unknown.length
          ? `Rubric reads fields the form does not ask: ${unknown.join(", ")}.`
          : "Every rubric criterion reads a form question.",
    );
  }
  if (input.resultTemplate) {
    const template = validateResultTemplateDefinition(input.resultTemplate);
    const unknown = template
      ? template.inputs.filter((item) => !ids.has(item.key))
      : [];
    add(
      "result_inputs",
      !template ? "fail" : unknown.length ? "warn" : "pass",
      !template
        ? "Result template does not match the result contract."
        : unknown.length
          ? `Result inputs without a form question: ${unknown.map((item) => item.key).join(", ")}.`
          : "Every result input comes from a form question.",
    );
  }
  const score = Math.max(
    0,
    100 -
      checks.reduce(
        (total, check) =>
          total +
          (check.status === "fail" ? 40 : check.status === "warn" ? 10 : 0),
        0,
      ),
  );
  return {
    score,
    passed:
      score >= PASS_SCORE && !checks.some((check) => check.status === "fail"),
    checks,
  };
}
