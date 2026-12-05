import type { Logger } from "@/lib/observability/logger";
import { requireWidgetSession, type WidgetDeps } from "@/lib/widget/handlers";
import type { AnalyticsEventWriter } from "./types";
import { parseAnalyticsEvent } from "./validation";

export interface AnalyticsIngestionDeps extends WidgetDeps {
  writer: AnalyticsEventWriter;
  logger: Logger;
}

export async function handleAnalyticsEvents(
  request: Request,
  deps: AnalyticsIngestionDeps,
) {
  const guard = await requireWidgetSession(request, deps);
  if (!guard.ok) return guard.response;
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return Response.json({ code: "ANALYTICS_BAD_REQUEST" }, { status: 415 });
  const text = await request.text();
  if (text.length > 65536)
    return Response.json({ code: "ANALYTICS_BAD_REQUEST" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ code: "ANALYTICS_BAD_REQUEST" }, { status: 400 });
  }
  const raw =
    body &&
    typeof body === "object" &&
    Array.isArray((body as { events?: unknown }).events)
      ? (body as { events: unknown[] }).events
      : null;
  if (!raw || raw.length < 1 || raw.length > 50)
    return Response.json({ code: "ANALYTICS_BAD_REQUEST" }, { status: 400 });
  const events = raw.map((item) => parseAnalyticsEvent(item, deps.now()));
  if (
    events.some(
      (event) => event === null || event.sessionId !== guard.session.sessionId,
    )
  )
    return Response.json(
      { code: "ANALYTICS_PAYLOAD_REJECTED" },
      { status: 422 },
    );
  let inserted = 0;
  try {
    for (const event of events)
      if (
        (await deps.writer.record({
          organizationId: guard.session.organizationId,
          siteId: guard.session.siteId,
          event: event!,
        })) === "inserted"
      )
        inserted += 1;
  } catch {
    deps.logger.warn("analytics.ingestion_failed", {
      siteId: guard.session.siteId,
      count: events.length,
    });
    return Response.json({ code: "ANALYTICS_UNAVAILABLE" }, { status: 503 });
  }
  deps.logger.info("analytics.ingested", {
    siteId: guard.session.siteId,
    count: events.length,
    inserted,
  });
  return Response.json(
    { accepted: events.length, inserted, duplicates: events.length - inserted },
    { status: 202, headers: { "cache-control": "no-store" } },
  );
}
