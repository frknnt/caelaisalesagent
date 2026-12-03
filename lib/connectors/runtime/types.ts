import type { Json } from "@/db/database.types";

export const connectorKinds = ["generic_crm", "calendar", "webhook"] as const;
export type ConnectorKind = (typeof connectorKinds)[number];

export type ConnectorRuntime = {
  id: string;
  organizationId: string;
  kind: ConnectorKind;
  endpointUrl: string;
  mapping: Json;
  tokenExpiresAt: string | null;
  secret: string;
};

export type ConnectorJob = {
  id: string;
  organizationId: string;
  connectorConfigId: string;
  qualificationId: string;
  operation: "crm_upsert" | "calendar_booking" | "webhook_delivery";
  idempotencyKey: string;
  payload: Json;
  payloadHash: string;
  attemptCount: number;
  maxAttempts: number;
};

export type CalendarSlot = {
  id: string;
  startsAt: string;
  label: string;
};

export class ConnectorFailure extends Error {
  constructor(
    public readonly code:
      | "EXPIRED_TOKEN"
      | "INVALID_ENDPOINT"
      | "MAPPING_FAILED"
      | "INVALID_RESPONSE"
      | "AUTH_REJECTED"
      | "RATE_LIMITED"
      | "REMOTE_REJECTED"
      | "TIMEOUT"
      | "UNAVAILABLE",
    public readonly retryable: boolean,
    public readonly responseStatus: number | null = null,
  ) {
    super(code);
    this.name = "ConnectorFailure";
  }
}
