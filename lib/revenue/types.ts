export const crmSources = ["crm_webhook", "crm_pull", "manual"] as const;
export type CrmSource = (typeof crmSources)[number];

export const crmOutcomes = ["open", "won", "lost", "no_show"] as const;
export type CrmOutcome = (typeof crmOutcomes)[number];

export type CrmEventInput = {
  eventId: string;
  organizationId: string;
  siteId: string;
  connectorConfigId: string;
  externalId: string;
  qualificationId?: string | null;
  leadId?: string | null;
  sessionId?: string | null;
  schemaVersionId?: string | null;
  variantKey?: string | null;
  eventKind: "stage" | "outcome" | "revenue" | "snapshot";
  stageKey?: string | null;
  stageName?: string | null;
  outcome?: CrmOutcome | null;
  lostReasonCode?: string | null;
  lostReasonLabel?: string | null;
  revenueMinor?: number | null;
  currency?: string | null;
  occurredAt: string;
};

export type RevenueOpportunity = {
  id: string;
  qualificationId: string | null;
  leadId: string | null;
  sessionId: string | null;
  schemaVersionId: string | null;
  variantKey: string | null;
  outcome: CrmOutcome | null;
  revenueMinor: number | null;
  currency: string | null;
  openedAt: string | null;
  closedAt: string | null;
  syncStatus:
    "never_synced" | "synced" | "manual_only" | "stale" | "error" | "conflict";
};

export type CrmSyncState = {
  siteId: string;
  status: "never_synced" | "syncing" | "synced" | "stale" | "error";
  lastSuccessAt: string | null;
  receivedCount: number;
};
