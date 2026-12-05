import {
  analyticsSurfaces,
  eventTypes,
  type AnalyticsEventInput,
  type AnalyticsProperties,
} from "./types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/;
const FIELD = /^[a-z][a-z0-9_-]{0,63}$/;
const PII =
  /(?:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|[0-9][0-9 ()+.-]{7,}[0-9]|bearer|password|secret|api[_-]?key|token)/i;
const propertyKeys = new Set([
  "step",
  "outcome",
  "reason_code",
  "schema_key",
  "route",
  "source",
  "qualified",
  "duration_ms",
]);

export function validateProperties(value: unknown): AnalyticsProperties | null {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return value === undefined ? {} : null;
  const entries = Object.entries(value);
  if (entries.length > 8 || entries.some(([key]) => !propertyKeys.has(key)))
    return null;
  for (const [key, item] of entries) {
    if (key === "qualified") {
      if (typeof item !== "boolean") return null;
      continue;
    }
    if (key === "duration_ms") {
      if (
        !Number.isInteger(item) ||
        Number(item) < 0 ||
        Number(item) > 86_400_000
      )
        return null;
      continue;
    }
    if (typeof item !== "string" || item.length > 80 || PII.test(item))
      return null;
  }
  return value as AnalyticsProperties;
}

export function parseAnalyticsEvent(
  value: unknown,
  now = new Date(),
): AnalyticsEventInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const occurredAt =
    typeof input.occurredAt === "string"
      ? new Date(input.occurredAt)
      : new Date(NaN);
  const properties = validateProperties(input.properties);
  if (
    !UUID.test(String(input.id)) ||
    !eventTypes.includes(input.type as never) ||
    !UUID.test(String(input.sessionId)) ||
    !analyticsSurfaces.includes(input.surface as never) ||
    !Number.isFinite(occurredAt.getTime()) ||
    occurredAt.getTime() < now.getTime() - 31 * 86400000 ||
    occurredAt.getTime() > now.getTime() + 300000 ||
    properties === null
  )
    return null;
  if (input.leadId != null && !UUID.test(String(input.leadId))) return null;
  if (
    input.campaign != null &&
    (typeof input.campaign !== "string" || !SLUG.test(input.campaign))
  )
    return null;
  if (
    input.fieldKey != null &&
    (typeof input.fieldKey !== "string" || !FIELD.test(input.fieldKey))
  )
    return null;
  return {
    id: String(input.id),
    type: input.type as AnalyticsEventInput["type"],
    sessionId: String(input.sessionId),
    leadId: input.leadId == null ? null : String(input.leadId),
    surface: input.surface as AnalyticsEventInput["surface"],
    campaign: input.campaign == null ? null : String(input.campaign),
    fieldKey: input.fieldKey == null ? null : String(input.fieldKey),
    properties,
    occurredAt: occurredAt.toISOString(),
  };
}
