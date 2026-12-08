import type {
  ConversionField,
  ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

import type { DiffEntry } from "./types";

const MAX = 200;
const FIELD_TYPE_LABEL: Record<string, string> = {
  text: "Metin",
  textarea: "Uzun metin",
  email: "E-posta",
  phone: "Telefon",
  number: "Sayı",
  select: "Seçim",
  multi: "Çoklu seçim",
  date: "Tarih",
  file: "Dosya",
  consent: "İzin",
};
const show = (value: unknown) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > MAX ? `${text.slice(0, MAX - 1)}…` : text;
};

const FIELD_KEYS: (keyof ConversionField)[] = [
  "type",
  "label",
  "required",
  "placeholder",
  "options",
  "validations",
  "conditions",
  "consent",
];

/** Human-readable change list between the published base and a draft. */
export function diffSchemas(
  base: ConversionSchemaDefinition | null,
  next: ConversionSchemaDefinition,
): DiffEntry[] {
  const entries: DiffEntry[] = [];
  if (!base) {
    entries.push({ kind: "added", path: "form", after: next.title });
    for (const field of next.fields)
      entries.push({
        kind: "added",
        path: `fields.${field.id}`,
        after: `${FIELD_TYPE_LABEL[field.type] ?? field.type}: ${field.label}${field.required ? " (zorunlu)" : ""}`,
      });
    return entries;
  }
  if (base.title !== next.title)
    entries.push({
      kind: "changed",
      path: "title",
      before: show(base.title),
      after: show(next.title),
    });
  const before = new Map(base.fields.map((field) => [field.id, field]));
  const after = new Map(next.fields.map((field) => [field.id, field]));
  for (const field of base.fields)
    if (!after.has(field.id))
      entries.push({
        kind: "removed",
        path: `fields.${field.id}`,
        before: `${FIELD_TYPE_LABEL[field.type] ?? field.type}: ${field.label}`,
      });
  for (const field of next.fields) {
    const previous = before.get(field.id);
    if (!previous) {
      entries.push({
        kind: "added",
        path: `fields.${field.id}`,
        after: `${FIELD_TYPE_LABEL[field.type] ?? field.type}: ${field.label}${field.required ? " (zorunlu)" : ""}`,
      });
      continue;
    }
    for (const key of FIELD_KEYS) {
      const a = JSON.stringify(previous[key] ?? null);
      const b = JSON.stringify(field[key] ?? null);
      if (a !== b)
        entries.push({
          kind: "changed",
          path: `fields.${field.id}.${key}`,
          before: show(previous[key] ?? null),
          after: show(field[key] ?? null),
        });
    }
  }
  const stepOf = (definition: ConversionSchemaDefinition) =>
    new Map(
      definition.steps.flatMap((step) =>
        step.fieldIds.map((fieldId) => [fieldId, step.id] as const),
      ),
    );
  const oldSteps = stepOf(base);
  for (const [fieldId, stepId] of stepOf(next)) {
    const previous = oldSteps.get(fieldId);
    if (previous && previous !== stepId)
      entries.push({
        kind: "changed",
        path: `fields.${fieldId}.step`,
        before: previous,
        after: stepId,
      });
  }
  if (JSON.stringify(base.successAction) !== JSON.stringify(next.successAction))
    entries.push({
      kind: "changed",
      path: "successAction",
      before: show(base.successAction),
      after: show(next.successAction),
    });
  return entries;
}
