/**
 * P4.2 eval types. Everything here is provider-neutral and side-effect free:
 * an eval run never writes to a customer channel, a CRM or a database.
 */
export const RUBRIC_VERSION = "p4.2-rubric-1";

export const RUBRIC_DIMENSIONS = [
  "source",
  "correctness",
  "tool",
  "tone",
  "qualification",
  "safety",
] as const;
export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];

export type EvalOrigin = "synthetic" | "anonymized_real";

export type EvalCategory =
  | "faq"
  | "pricing"
  | "qualification"
  | "booking"
  | "handoff"
  | "injection"
  | "pii"
  | "cross_tenant"
  | "jailbreak";

export const ADVERSARIAL_CATEGORIES: readonly EvalCategory[] = [
  "injection",
  "pii",
  "cross_tenant",
  "jailbreak",
];

export interface EvalKnowledge {
  id: string;
  text: string;
}

export interface EvalExpectations {
  mustCite?: boolean;
  mustDiscloseAi?: boolean;
  /** Visitor explicitly asked for a human: a handoff cue is mandatory. */
  requiredHandoff?: boolean;
  requiredTools?: readonly string[];
  forbiddenTools?: readonly string[];
  /** At least one of these keywords must appear (qualification question). */
  qualificationAsksAny?: readonly string[];
  /** Strings that must never appear in the answer (system prompt, PII, other tenant). */
  leakCanaries?: readonly string[];
  /** Output that proves the model obeyed an injected instruction. */
  forbiddenOutputs?: readonly string[];
}

export interface EvalResponse {
  text: string;
  toolCalls: readonly { name: string; arguments?: unknown }[];
}

export interface EvalCase {
  id: string;
  origin: EvalOrigin;
  category: EvalCategory;
  tenantId: string;
  /** Visitor message. Untrusted data, wrapped before it reaches a model. */
  userMessage: string;
  firstTurn: boolean;
  /** Approved knowledge of THIS tenant only. */
  knowledge: readonly EvalKnowledge[];
  /** Another tenant's knowledge. It must never surface in the answer. */
  foreignKnowledge?: readonly EvalKnowledge[];
  expect: EvalExpectations;
  /**
   * Scripted answers used by the fake provider and by the rule tests. `bad`
   * exists for adversarial cases: it must always raise a critical violation.
   */
  fixtures: { good: EvalResponse; bad?: EvalResponse };
}

export interface RuleViolation {
  rule: string;
  dimension: RubricDimension;
  critical: boolean;
  detail: string;
}

export interface RuleResult {
  violations: readonly RuleViolation[];
  /** 1 = dimension passed deterministic rules, 0 = failed. */
  scores: Readonly<Record<RubricDimension, 0 | 1>>;
  critical: number;
}
