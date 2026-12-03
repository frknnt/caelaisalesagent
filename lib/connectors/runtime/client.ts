import { mapPayload } from "./mapping";
import {
  connectorFetch,
  validateConnectorEndpoint,
  type ConnectorFetch,
} from "./http";
import { signedWebhookHeaders } from "./signature";
import {
  ConnectorFailure,
  type CalendarSlot,
  type ConnectorJob,
  type ConnectorRuntime,
} from "./types";

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function assertToken(runtime: ConnectorRuntime, now = new Date()) {
  if (
    runtime.tokenExpiresAt &&
    new Date(runtime.tokenExpiresAt).getTime() <= now.getTime()
  )
    throw new ConnectorFailure("EXPIRED_TOKEN", false);
}

function allowLoopback() {
  return (
    process.env.CAEL_TEST_HARNESS === "enabled" &&
    ["localhost", "127.0.0.1"].includes(
      new URL(process.env.APP_BASE_URL ?? "http://invalid").hostname,
    )
  );
}

function endpoint(runtime: ConnectorRuntime, path = "") {
  const base = validateConnectorEndpoint(runtime.endpointUrl, allowLoopback());
  return path
    ? new URL(path.replace(/^\//, ""), `${base.toString().replace(/\/$/, "")}/`)
    : base;
}

function externalId(data: unknown, keys: string[]) {
  if (!isObject(data)) throw new ConnectorFailure("INVALID_RESPONSE", false);
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.length > 0 && value.length <= 240)
      return value;
  }
  throw new ConnectorFailure("INVALID_RESPONSE", false);
}

export async function deliverConnectorJob(
  runtime: ConnectorRuntime,
  job: ConnectorJob,
  fetcher: ConnectorFetch = connectorFetch,
): Promise<{ externalId: string; responseStatus: number }> {
  assertToken(runtime);
  if (runtime.kind === "generic_crm" && job.operation === "crm_upsert") {
    const body = JSON.stringify(mapPayload(job.payload, runtime.mapping));
    const response = await fetcher(endpoint(runtime, "contacts/upsert"), {
      method: "POST",
      headers: {
        authorization: `Bearer ${runtime.secret}`,
        "content-type": "application/json",
        "idempotency-key": job.idempotencyKey,
      },
      body,
    });
    return {
      externalId: externalId(response.data, ["externalId", "id"]),
      responseStatus: response.status,
    };
  }
  if (runtime.kind === "webhook" && job.operation === "webhook_delivery") {
    const body = JSON.stringify(job.payload);
    const headers = signedWebhookHeaders(runtime.secret, job.id, body);
    const response = await fetcher(endpoint(runtime), {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body,
    });
    return {
      externalId: isObject(response.data)
        ? externalId(response.data, ["deliveryId", "externalId", "id"])
        : job.id,
      responseStatus: response.status,
    };
  }
  if (runtime.kind === "calendar" && job.operation === "calendar_booking") {
    const payload = isObject(job.payload) ? job.payload : {};
    const slot = isObject(payload.slot) ? payload.slot : {};
    const body = JSON.stringify({
      qualificationId: job.qualificationId,
      slotId: slot.id,
      startsAt: slot.startsAt,
    });
    const response = await fetcher(endpoint(runtime, "bookings"), {
      method: "POST",
      headers: {
        authorization: `Bearer ${runtime.secret}`,
        "content-type": "application/json",
        "idempotency-key": job.idempotencyKey,
      },
      body,
    });
    return {
      externalId: externalId(response.data, ["bookingId", "externalId", "id"]),
      responseStatus: response.status,
    };
  }
  throw new ConnectorFailure("REMOTE_REJECTED", false);
}

export async function listCalendarSlots(
  runtime: ConnectorRuntime,
  qualificationId: string,
  fetcher: ConnectorFetch = connectorFetch,
): Promise<CalendarSlot[]> {
  assertToken(runtime);
  if (runtime.kind !== "calendar")
    throw new ConnectorFailure("REMOTE_REJECTED", false);
  const url = endpoint(runtime, "slots");
  url.searchParams.set("qualificationId", qualificationId);
  const response = await fetcher(url, {
    headers: { authorization: `Bearer ${runtime.secret}` },
  });
  if (!isObject(response.data) || !Array.isArray(response.data.slots))
    throw new ConnectorFailure("INVALID_RESPONSE", false, response.status);
  return response.data.slots.flatMap((item) => {
    if (!isObject(item)) return [];
    const id = item.id;
    const startsAt = item.startsAt;
    if (
      typeof id !== "string" ||
      !id ||
      typeof startsAt !== "string" ||
      !Number.isFinite(new Date(startsAt).getTime()) ||
      new Date(startsAt).getTime() <= Date.now()
    )
      return [];
    return [
      {
        id: id.slice(0, 160),
        startsAt,
        label:
          typeof item.label === "string" && item.label
            ? item.label.slice(0, 120)
            : new Intl.DateTimeFormat("tr-TR", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Europe/Istanbul",
              }).format(new Date(startsAt)),
      },
    ];
  });
}
