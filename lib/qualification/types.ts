export const routeKinds = [
  "human",
  "booking",
  "quote_request",
  "nurture",
  "self_service",
] as const;

export type RouteKind = (typeof routeKinds)[number];

export type EvidenceSource =
  | "confirmed_field"
  | "submitted_answer"
  | "lead_context"
  | "consent_receipt"
  | "page_context";

export type QualificationEvidence = {
  criterion: string;
  field: string;
  source: EvidenceSource;
  value: string;
};

export type QualificationCriterion = {
  key: "need" | "budget" | "timeline" | "authority" | "engagement";
  weight: number;
  fields: string[];
  required: boolean;
};

export type QualificationRubric = {
  key: string;
  version: number;
  criteria: QualificationCriterion[];
  thresholds: { qualified: number; promising: number };
};

export type ConsentReceipt = {
  purpose?: unknown;
  granted?: unknown;
  textVersion?: unknown;
  timestamp?: unknown;
  acceptedAt?: unknown;
  source?: unknown;
};

export type QualificationInput = {
  leadContext?: unknown;
  answers?: unknown;
  confirmedFields?: Record<string, unknown>;
  consentReceipts?: unknown;
  pageContext?: unknown;
  /** Model-written text is display-only and is never inspected as evidence. */
  narrativeSummary?: string | null;
};

export type LeadDossier = {
  need: string | null;
  budget: string | null;
  timeline: string | null;
  authority: string | null;
  objections: string[];
  source: string | null;
  consent: {
    marketing: boolean;
    purposes: string[];
    receipts: Array<{
      purpose: string;
      textVersion: string;
      timestamp: string;
      source: string;
    }>;
  };
};

export type QualificationResult = {
  score: number;
  band: "qualified" | "promising" | "developing";
  reasonCodes: string[];
  evidence: QualificationEvidence[];
  dossier: LeadDossier;
  recommendedRoute: RouteKind;
  allowedRoutes: RouteKind[];
};
