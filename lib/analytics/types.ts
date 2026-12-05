export const eventTypes = [
  "view",
  "open",
  "message",
  "field",
  "form",
  "result",
  "lead",
  "route",
  "booking",
  "handoff",
] as const;
export type AnalyticsEventType = (typeof eventTypes)[number];

export const analyticsSurfaces = [
  "chat",
  "inline",
  "modal",
  "standalone",
  "page",
] as const;
export type AnalyticsSurface = (typeof analyticsSurfaces)[number];

export type AnalyticsProperties = Partial<{
  step: string;
  outcome: string;
  reason_code: string;
  schema_key: string;
  route: string;
  source: string;
  qualified: boolean;
  duration_ms: number;
}>;

export type AnalyticsEventInput = {
  id: string;
  type: AnalyticsEventType;
  sessionId: string;
  leadId?: string | null;
  surface: AnalyticsSurface;
  campaign?: string | null;
  fieldKey?: string | null;
  properties?: AnalyticsProperties;
  occurredAt: string;
};

export type AnalyticsEvent = AnalyticsEventInput & {
  organizationId: string;
  siteId: string;
};

export interface AnalyticsEventWriter {
  record(input: {
    organizationId: string;
    siteId: string;
    event: AnalyticsEventInput;
  }): Promise<"inserted" | "duplicate">;
}
