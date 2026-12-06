import { timingSafeEqual } from "node:crypto";

import { withApiObservability } from "@/lib/observability/api-route";
import { recordCrmEvent } from "@/lib/revenue/repository";
import { parseCrmEvent } from "@/lib/revenue/validation";

export const dynamic = "force-dynamic";

const matches = (provided: string, expected: string) => {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return (
    right.length >= 32 &&
    left.length === right.length &&
    timingSafeEqual(left, right)
  );
};

export const POST = withApiObservability(
  "/api/internal/crm-sync",
  async ({ request }) => {
    const expected = process.env.CRM_SYNC_WORKER_TOKEN ?? "";
    const provided =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (!matches(provided, expected))
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    let values: unknown;
    try {
      values = await request.json();
    } catch {
      return Response.json({ error: "CRM_BATCH_INVALID" }, { status: 400 });
    }
    if (!Array.isArray(values) || values.length < 1 || values.length > 100)
      return Response.json({ error: "CRM_BATCH_INVALID" }, { status: 400 });
    const events = [];
    try {
      for (const value of values) events.push(parseCrmEvent(value));
    } catch {
      return Response.json({ error: "CRM_BATCH_INVALID" }, { status: 400 });
    }
    let inserted = 0;
    let duplicate = 0;
    const rejected: { eventId: string; code: string }[] = [];
    for (const event of events) {
      try {
        if (await recordCrmEvent(event, "crm_pull")) inserted += 1;
        else duplicate += 1;
      } catch (error) {
        const code = (error as { code?: string }).code;
        // Per-event authoritative refusals are reported, not retried blindly;
        // anything else fails the batch so the worker retries it.
        if (code === "40001")
          rejected.push({
            eventId: event.eventId,
            code: "IDEMPOTENCY_CONFLICT",
          });
        else if (code === "42501")
          rejected.push({ eventId: event.eventId, code: "TENANT_DENIED" });
        else if (code === "22023")
          rejected.push({ eventId: event.eventId, code: "CRM_EVENT_INVALID" });
        else throw error;
      }
    }
    return Response.json({ inserted, duplicate, rejected });
  },
);
