export const BILLING_METRICS = [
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
