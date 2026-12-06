import type {
  ConversionField,
  ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

import type { RiskFlag } from "./types";

/**
 * Mirrors `private.improvement_risk_codes` in the P5.3 migration. The
 * database recomputes these codes and never trusts this preview; keep the
 * pattern identical (a pgTAP + unit pair checks both sides).
 */
export const SENSITIVE_FIELD_PATTERN =
  /tc[ _-]?kimlik|kimlik[ _-]?no|national[ _-]?id|ssn|passport|pasaport|health|saglik|sağlık|diagnos|teshis|teşhis|religio|inanc|inanç|ethnic|etnik|political|siyasi|sexual|cinsel|criminal|sabika|sabıka|biometric|biyometrik|iban|credit[ _-]?card|kredi[ _-]?kart|card[ _-]?number|password|sifre|şifre/i;

const CONTACT_TYPES = new Set(["email", "phone"]);

const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
            a.localeCompare(b),
          ),
        )
      : item,
  );

function consentSignature(definition: ConversionSchemaDefinition | null) {
  return stable(
    (definition?.fields ?? [])
      .filter((field) => field.type === "consent")
      .map((field) => ({
        id: field.id,
        required: field.required,
        consent: field.consent,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
}

/** Fields that are new or changed compared with the published base. */
export function changedFields(
  base: ConversionSchemaDefinition | null,
  next: ConversionSchemaDefinition,
): ConversionField[] {
  const previous = new Set((base?.fields ?? []).map(stable));
  return next.fields.filter((field) => !previous.has(stable(field)));
}

/** Codes the database computes on its own (subset of `assessRisks`). */
export function authoritativeRiskCodes(
  base: ConversionSchemaDefinition | null,
  next: ConversionSchemaDefinition,
): string[] {
  const changed = changedFields(base, next);
  const codes = new Set<string>();
  if (consentSignature(base) !== consentSignature(next))
    codes.add("consent_changed");
  if (
    changed.some((field) =>
      SENSITIVE_FIELD_PATTERN.test(`${field.id} ${field.label}`),
    )
  )
    codes.add("sensitive_field");
  if (changed.some((field) => field.type === "file")) codes.add("file_upload");
  if (
    next.successAction.type === "redirect" &&
    stable(base?.successAction ?? null) !== stable(next.successAction)
  )
    codes.add("redirect_changed");
  return [...codes].sort();
}

/** Risk preview with field detail. Publishing must acknowledge every flag. */
export function assessRisks(
  base: ConversionSchemaDefinition | null,
  next: ConversionSchemaDefinition,
): RiskFlag[] {
  const changed = changedFields(base, next);
  const flags: RiskFlag[] = [];
  const codes = authoritativeRiskCodes(base, next);
  if (codes.includes("consent_changed"))
    flags.push({
      code: "consent_changed",
      severity: "high",
      message:
        "Consent fields, purposes or text versions change. Check the legal text before publishing.",
      fieldIds: next.fields
        .filter((field) => field.type === "consent")
        .map((field) => field.id),
    });
  const sensitive = changed.filter((field) =>
    SENSITIVE_FIELD_PATTERN.test(`${field.id} ${field.label}`),
  );
  if (sensitive.length)
    flags.push({
      code: "sensitive_field",
      severity: "high",
      message:
        "Collects special-category or identity data. Confirm a lawful basis or remove the question.",
      fieldIds: sensitive.map((field) => field.id),
    });
  const files = changed.filter((field) => field.type === "file");
  if (files.length)
    flags.push({
      code: "file_upload",
      severity: "medium",
      message: "Adds or changes a file upload. Check size and type limits.",
      fieldIds: files.map((field) => field.id),
    });
  if (codes.includes("redirect_changed"))
    flags.push({
      code: "redirect_changed",
      severity: "medium",
      message: "Visitors are sent to a new address after submitting.",
    });
  const forced = next.fields.filter(
    (field) =>
      field.type === "consent" &&
      field.required &&
      field.consent?.purpose === "marketing",
  );
  if (forced.length)
    flags.push({
      code: "forced_marketing_consent",
      severity: "medium",
      message:
        "Marketing permission is required to submit. Consent must be optional.",
      fieldIds: forced.map((field) => field.id),
    });
  const hadContact = (base?.fields ?? []).some((field) =>
    CONTACT_TYPES.has(field.type),
  );
  if (hadContact && !next.fields.some((field) => CONTACT_TYPES.has(field.type)))
    flags.push({
      code: "contact_removed",
      severity: "medium",
      message: "The form no longer asks for an email or phone number.",
    });
  const baseIds = new Set((base?.fields ?? []).map((field) => field.id));
  const newRequired = next.fields.filter(
    (field) => field.required && base !== null && !baseIds.has(field.id),
  );
  if (newRequired.length)
    flags.push({
      code: "required_added",
      severity: "low",
      message: "Adds required questions, which can lower completion.",
      fieldIds: newRequired.map((field) => field.id),
    });
  return flags;
}
