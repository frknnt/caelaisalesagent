export type ExperimentStatus =
  "draft" | "running" | "paused" | "rolled_back" | "completed";
export type PrimaryMetric = "qualified" | "revenue";
export type SecondaryMetric = "completion" | "booking";

/** Copy a variant may change on the target question. Control is always `{}`. */
export interface QuestionVariantConfig {
  label?: string;
  helpText?: string;
  placeholder?: string;
}

export interface ExperimentVariant {
  id: string;
  key: string;
  name: string;
  isControl: boolean;
  weight: number;
  config: QuestionVariantConfig;
}

export interface VariantStats {
  variantId: string;
  variantKey: string;
  isControl: boolean;
  assigned: number;
  exposed: number;
  qualified: number;
  completion: number;
  booking: number;
  /** Won revenue in minor units, never summed across currencies. */
  revenue: Record<string, number>;
}

export interface ExperimentDecision {
  action: string;
  note: string | null;
  createdAt: string;
}

export interface Experiment {
  id: string;
  siteId: string;
  key: string;
  version: number;
  name: string;
  hypothesis: string;
  targetFieldKey: string;
  primaryMetric: PrimaryMetric;
  secondaryMetrics: SecondaryMetric[];
  minSamplePerVariant: number;
  status: ExperimentStatus;
  startedAt: string | null;
  rollbackReason: string | null;
  winnerVariantId: string | null;
  winnerNote: string | null;
  variants: ExperimentVariant[];
  stats: VariantStats[];
  decisions: ExperimentDecision[];
}

export interface ServedVariant {
  experimentId: string;
  targetFieldKey: string;
  variantKey: string;
  config: QuestionVariantConfig;
  reason: "assigned" | "paused" | "rolled_back" | "published";
}
