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
    return { ok: false, errors: ["Ölçüt tanımı bir nesne olmalıdır."] };
  if (
    typeof rubric.key !== "string" ||
    !/^[a-z][a-z0-9_-]{2,49}$/.test(rubric.key)
  )
    errors.push("Ölçüt anahtarı geçersiz.");
  const criteria = Array.isArray(rubric.criteria) ? rubric.criteria : [];
  if (criteria.length < 1 || criteria.length > 5)
    errors.push("Ölçüt tanımı 1–5 kriter içermelidir.");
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
      errors.push(`Ölçüt kriteri ${String(criterion?.key)} geçersiz.`);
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
    errors.push("Ölçüt eşikleri geçersiz.");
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
  add("schema_valid", "pass", "Form tanımı sözleşmeyi karşılıyor.");
  const { fields, steps } = schema.value;
  const ids = new Set(fields.map((field) => field.id));

  add(
    "has_contact",
    fields.some((field) => field.type === "email" || field.type === "phone")
      ? "pass"
      : "fail",
    "Müşteri takibi için formda e-posta veya telefon sorusu gerekir.",
  );
  add(
    "field_count",
    fields.length <= 8 ? "pass" : fields.length <= 12 ? "warn" : "fail",
    `${fields.length} soru (8 veya daha azını hedefleyin).`,
  );
  const required = fields.filter((field) => field.required).length;
  add(
    "required_ratio",
    required / fields.length <= 0.7 ? "pass" : "warn",
    `${fields.length} sorunun ${required} tanesi zorunlu.`,
  );
  const first = steps[0]?.fieldIds.length ?? 0;
  add(
    "first_step_size",
    first <= 4 ? "pass" : "warn",
    `İlk adım ${first} soru soruyor (4 veya daha azını hedefleyin).`,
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
      ? "Pazarlama izni form gönderimini engellememelidir."
      : "Pazarlama izni isteğe bağlı veya yok.",
  );
  const sensitive = fields.filter((field) =>
    SENSITIVE_FIELD_PATTERN.test(`${field.id} ${field.label}`),
  );
  add(
    "data_minimisation",
    sensitive.length ? "warn" : "pass",
    sensitive.length
      ? `Hassas sorular: ${sensitive.map((field) => field.id).join(", ")}.`
      : "Hassas soru yok.",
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
          ? `Ölçüt tanımı formda sorulmayan alanları okuyor: ${unknown.join(", ")}.`
          : "Her ölçüt kriteri bir form sorusunu okuyor.",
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
        ? "Sonuç şablonu sonuç sözleşmesiyle eşleşmiyor."
        : unknown.length
          ? `Form sorusu olmayan sonuç girdileri: ${unknown.map((item) => item.key).join(", ")}.`
          : "Her sonuç girdisi bir form sorusundan geliyor.",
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
