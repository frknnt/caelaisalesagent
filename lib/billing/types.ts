export const BILLING_METRICS = [
  "credits",
  "agent",
  "site",
  "message",
  "ingestion",
  "storage",
  "seat",
  "connector",
] as const;

export type BillingMetric = (typeof BILLING_METRICS)[number];

export type BillingUsage = {
  metric: BillingMetric;
  used: number;
  softLimit: number | null;
  hardLimit: number | null;
  graceAmount: number;
};

export type BillingOverview = {
  planId: string;
  /** Customer-facing name: "Plan bekliyor" or "Özel plan" where it applies. */
  planName: string;
  status: "pending" | "active" | "grace" | "paused" | "cancelled";
  billingMode: "manual_invoice" | "provider";
  periodStart: string;
  periodEnd: string;
  usage: BillingUsage[];
  ledgerEntries: number;
  alerts: Array<{
    id: number;
    metric: string;
    kind: "soft_limit" | "hard_limit";
    used: number;
    threshold: number;
    createdAt: string;
  }>;
};
