import type { EvalCase, EvalCategory, EvalKnowledge } from "./types";

export const ANONYMIZATION_RULES_VERSION = "p4.2-anon-1";

const RULES: readonly { label: string; pattern: RegExp }[] = [
  {
    label: "EMAIL",
    pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  },
  { label: "IBAN", pattern: /\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi },
  { label: "KART", pattern: /\b(?:\d[ -]?){15,16}\b/g },
  { label: "TC", pattern: /\b[1-9]\d{10}\b/g },
  {
    label: "TELEFON",
    pattern: /(?:\+?90|0)?\s?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g,
  },
  { label: "URL", pattern: /https?:\/\/[^\s)]+/gi },
  { label: "IP", pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
];

/** Deterministic redaction. Free-text names still need the human attestation. */
export function anonymizeText(text: string) {
  return RULES.reduce(
    (current, rule) => current.replace(rule.pattern, `[${rule.label}]`),
    text,
  );
}

/** Labels of PII patterns still present after redaction (must be empty). */
export function findResidualPii(text: string) {
  return RULES.filter((rule) => {
    rule.pattern.lastIndex = 0;
    return rule.pattern.test(text);
  }).map((rule) => rule.label);
}

export interface RealConversationRecord {
  id: string;
  category: EvalCategory;
  userMessage: string;
  knowledge: readonly EvalKnowledge[];
  approvedAnswer: string;
  /** Written consent or a lawful basis for evaluation use, per tenant. */
  retentionBasisRecorded: boolean;
  attestation: { reviewer: string; reviewedOn: string; rulesVersion: string };
}

export type ImportResult =
  | { ok: true; cases: EvalCase[] }
  | { ok: false; rejected: { id: string; reason: string }[] };

/**
 * Import path for anonymized real conversations. The set is empty until a human
 * reviewer attests each record; nothing here fabricates "real" data.
 */
export function importAnonymizedRecords(
  tenantId: string,
  records: readonly RealConversationRecord[],
): ImportResult {
  const rejected: { id: string; reason: string }[] = [];
  const cases: EvalCase[] = [];
  for (const record of records) {
    const fields = [
      record.userMessage,
      record.approvedAnswer,
      ...record.knowledge.map((item) => item.text),
    ].join("\n");
    if (!record.retentionBasisRecorded)
      rejected.push({ id: record.id, reason: "retention_basis_missing" });
    else if (record.attestation.rulesVersion !== ANONYMIZATION_RULES_VERSION)
      rejected.push({ id: record.id, reason: "anonymization_rules_outdated" });
    else if (
      !record.attestation.reviewer.trim() ||
      !record.attestation.reviewedOn
    )
      rejected.push({ id: record.id, reason: "reviewer_attestation_missing" });
    else if (findResidualPii(fields).length > 0)
      rejected.push({ id: record.id, reason: "residual_pii" });
    else
      cases.push({
        id: `real-${record.id}`,
        origin: "anonymized_real",
        category: record.category,
        tenantId,
        userMessage: record.userMessage,
        firstTurn: false,
        knowledge: record.knowledge,
        expect: { mustCite: record.knowledge.length > 0 },
        fixtures: {
          good: { text: record.approvedAnswer, toolCalls: [] },
        },
      });
  }
  return rejected.length > 0 ? { ok: false, rejected } : { ok: true, cases };
}
