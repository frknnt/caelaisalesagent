import {
  validateSubmission,
  type ConversionAnswers,
  type ConversionField,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

/** Where a known value came from. Mirrors the database check constraint. */
export const FIELD_SOURCES = [
  "conversation_rule",
  "conversation_model",
  "visitor_form",
] as const;
export type FieldSource = (typeof FIELD_SOURCES)[number];

/**
 * suggested: extracted from the conversation, not yet accepted by the visitor.
 * provided: the visitor typed or accepted it in the form.
 * confirmed: a critical value the visitor explicitly confirmed on review.
 * rejected: the visitor dismissed or cleared it; never prefilled again.
 */
export type FieldStatus = "suggested" | "provided" | "confirmed" | "rejected";

export type FieldValue = Exclude<ConversionAnswers[string], object> | string[];

export type FieldState = {
  value: FieldValue;
  source: FieldSource;
  confidence: number;
  status: FieldStatus;
  updatedAt: string;
};

export type FieldStateMap = Record<string, FieldState>;

/** At or above this a suggestion is placed in the input; below it is only offered. */
export const PREFILL_CONFIDENCE = 0.6;

const budgetPattern = /(budget|butce|bütçe)/i;

/**
 * Values a visitor must confirm before a submission may store them. The SQL
 * function private.conversion_critical_field_ids applies the same rule.
 */
export function isCriticalField(field: ConversionField) {
  if (field.type === "email" || field.type === "phone" || field.type === "date")
    return true;
  return (
    field.type === "number" &&
    (budgetPattern.test(field.id) || budgetPattern.test(field.label))
  );
}

export function criticalFieldIds(schema: ConversionSchemaDefinition) {
  return schema.fields.filter(isCriticalField).map((field) => field.id);
}

/** Consent is always an explicit act and files are uploads: never prefilled. */
export function isPrefillable(field: ConversionField) {
  return field.type !== "consent" && field.type !== "file";
}

/** Runs the published field's own validation on one value; null when valid. */
export function fieldValueError(
  field: ConversionField,
  value: unknown,
): string | null {
  const single: ConversionSchemaDefinition = {
    contractVersion: 1,
    title: "field",
    steps: [{ id: "one", title: "one", fieldIds: [field.id] }],
    fields: [{ ...field, required: true, conditions: [] }],
    successAction: { type: "message", message: "ok" },
  };
  const result = validateSubmission(
    single,
    { [field.id]: value },
    { acceptedAt: new Date(0).toISOString(), source: "prefill" },
  );
  return result.ok ? null : (result.errors[field.id] ?? "Invalid value.");
}

export function validateFieldValue(field: ConversionField, value: unknown) {
  return fieldValueError(field, value) === null;
}

export function sameValue(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** What the form should show for a field from its stored state. */
export function prefillOf(state: FieldState | undefined) {
  if (!state || state.status === "rejected") return { kind: "none" as const };
  if (state.status === "suggested" && state.confidence < PREFILL_CONFIDENCE)
    return { kind: "offer" as const, value: state.value };
  return { kind: "fill" as const, value: state.value };
}
