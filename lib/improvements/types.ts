import type { ConversionSchemaDefinition } from "@/lib/conversion-schema/types";
import type { ResultTemplateDefinition } from "@/lib/instant-results/types";
import type { QualificationCriterion } from "@/lib/qualification/types";

export const IMPROVEMENT_DRAFT_PURPOSE = "improvement_draft";
export const IMPROVEMENT_PROMPT_VERSION = "improvement-draft-v1";

export type ProposalOrigin = "prompt_to_form" | "analytics_suggestion";
export type ProposalStatus = "draft" | "rejected" | "published" | "rolled_back";

/** A draft rubric: same criteria shape as P2.6, without a version number. */
export type DraftRubric = {
  key: string;
  criteria: QualificationCriterion[];
  thresholds: { qualified: number; promising: number };
};

/** What the model is allowed to return. Everything is validated before use. */
export type GeneratedDraft = {
  title: string;
  schema: ConversionSchemaDefinition;
  rubric: DraftRubric;
  resultTemplate: ResultTemplateDefinition;
};

export type RiskSeverity = "low" | "medium" | "high";
export type RiskFlag = {
  code: string;
  severity: RiskSeverity;
  message: string;
  fieldIds?: string[];
  /** Set by the database for the codes it computes itself. */
  authoritative?: boolean;
};

export type DiffEntry = {
  kind: "added" | "removed" | "changed";
  path: string;
  before?: string;
  after?: string;
};

export type QualityCheck = {
  id: string;
  status: "pass" | "warn" | "fail";
  message: string;
};
export type QualityEvaluation = {
  score: number;
  passed: boolean;
  checks: QualityCheck[];
};

export type SuggestionEvidence = {
  metric: "question_drop_off" | "funnel_step_drop";
  fieldKey?: string;
  stage?: string;
  value: number;
  numerator: number;
  denominator: number;
  sampleSize: number;
  window: string;
};

export type GeneratorInfo = {
  provider: string;
  model: string;
  simulated: boolean;
  promptVersion: string;
};

export type ImprovementProposal = {
  id: string;
  siteId: string;
  origin: ProposalOrigin;
  status: ProposalStatus;
  title: string;
  promptText: string | null;
  schemaId: string | null;
  schemaName: string;
  baseVersionId: string | null;
  definition: ConversionSchemaDefinition;
  rubric: DraftRubric | null;
  resultTemplate: ResultTemplateDefinition | null;
  diff: DiffEntry[];
  riskFlags: RiskFlag[];
  quality: QualityEvaluation;
  evidence: SuggestionEvidence[];
  generator: GeneratorInfo;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  acknowledgedRisks: string[];
  publishedVersionId: string | null;
  previousPublishedVersionId: string | null;
  rolledBackAt: string | null;
};
