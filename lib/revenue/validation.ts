import { crmOutcomes, type CrmEventInput } from "./types";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoWithOffset =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const bounded = (value: unknown, max: number) =>
  typeof value === "string" && value.length > 0 && value.length <= max;

export function parseCrmEvent(value: unknown): CrmEventInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("CRM_EVENT_INVALID");
  const item = value as Record<string, unknown>;
  for (const key of [
    "eventId",
    "organizationId",
    "siteId",
    "connectorConfigId",
  ])
    if (typeof item[key] !== "string" || !uuid.test(item[key]))
      throw new Error("CRM_EVENT_INVALID");
  if (!bounded(item.externalId, 240)) throw new Error("CRM_EVENT_INVALID");
  if (
    !["stage", "outcome", "revenue", "snapshot"].includes(
      String(item.eventKind),
    )
  )
    throw new Error("CRM_EVENT_INVALID");
  if (item.outcome != null && !crmOutcomes.includes(item.outcome as never))
    throw new Error("CRM_EVENT_INVALID");
  if ((item.revenueMinor == null) !== (item.currency == null))
    throw new Error("CRM_EVENT_INVALID");
  if (
    item.revenueMinor != null &&
    (!Number.isSafeInteger(item.revenueMinor) || Number(item.revenueMinor) < 0)
  )
    throw new Error("CRM_EVENT_INVALID");
  if (item.currency != null && !/^[A-Z]{3}$/.test(String(item.currency)))
    throw new Error("CRM_EVENT_INVALID");
  // CRM timestamps must carry an explicit UTC offset; a bare local time is
  // ambiguous across tenant timezones and is rejected instead of guessed.
  if (
    typeof item.occurredAt !== "string" ||
    !isoWithOffset.test(item.occurredAt)
  )
    throw new Error("CRM_EVENT_INVALID");
  const occurredAt = new Date(item.occurredAt);
  if (!Number.isFinite(occurredAt.getTime()))
    throw new Error("CRM_EVENT_INVALID");
  for (const key of [
    "qualificationId",
    "leadId",
    "sessionId",
    "schemaVersionId",
  ])
    if (
      item[key] != null &&
      (typeof item[key] !== "string" || !uuid.test(item[key]))
    )
      throw new Error("CRM_EVENT_INVALID");
  return { ...(item as CrmEventInput), occurredAt: occurredAt.toISOString() };
}
