import type { AnalyticsEvent, AnalyticsEventType } from "./types";

const funnelOrder: AnalyticsEventType[] = [
  "view",
  "open",
  "message",
  "form",
  "result",
  "lead",
  "route",
  "booking",
  "handoff",
];
export type AnalyticsReport = ReturnType<typeof buildAnalyticsReport>;

export function buildAnalyticsReport(events: readonly AnalyticsEvent[]) {
  const unique = new Map(events.map((event) => [event.id, event]));
  const rows = [...unique.values()].sort(
    (a, b) =>
      a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id),
  );
  const sessions = new Set(rows.map((event) => event.sessionId));
  const leads = new Set(
    rows
      .filter((event) => event.type === "lead")
      .map((event) => event.leadId ?? event.sessionId),
  );
  const qualified = new Set(
    rows
      .filter(
        (event) =>
          event.type === "lead" && event.properties?.qualified === true,
      )
      .map((event) => event.leadId ?? event.sessionId),
  );
  const funnel = funnelOrder.map((type) => ({
    type,
    count: new Set(
      rows
        .filter((event) => event.type === type)
        .map((event) => event.sessionId),
    ).size,
  }));
  const fields = new Map<
    string,
    { viewed: Set<string>; completed: Set<string> }
  >();
  for (const event of rows.filter(
    (item) => item.type === "field" && item.fieldKey,
  )) {
    const bucket = fields.get(event.fieldKey!) ?? {
      viewed: new Set(),
      completed: new Set(),
    };
    bucket.viewed.add(event.sessionId);
    if (event.properties?.outcome === "completed")
      bucket.completed.add(event.sessionId);
    fields.set(event.fieldKey!, bucket);
  }
  const questionDropOff = [...fields]
    .map(([fieldKey, bucket]) => ({
      fieldKey,
      viewed: bucket.viewed.size,
      completed: bucket.completed.size,
      dropOffRate: bucket.viewed.size
        ? (bucket.viewed.size - bucket.completed.size) / bucket.viewed.size
        : 0,
    }))
    .sort(
      (a, b) =>
        b.dropOffRate - a.dropOffRate || a.fieldKey.localeCompare(b.fieldKey),
    );
  const speedValues = rows
    .filter((event) => event.type === "lead")
    .flatMap((lead) => {
      const action = rows.find(
        (event) =>
          event.sessionId === lead.sessionId &&
          ["route", "booking", "handoff"].includes(event.type) &&
          event.occurredAt >= lead.occurredAt,
      );
      return action
        ? [
            new Date(action.occurredAt).getTime() -
              new Date(lead.occurredAt).getTime(),
          ]
        : [];
    });
  return {
    rawEventCount: rows.length,
    sessionCount: sessions.size,
    leadCount: leads.size,
    qualifiedRate: leads.size ? qualified.size / leads.size : 0,
    speedToLeadMs: speedValues.length
      ? Math.round(
          speedValues.reduce((sum, value) => sum + value, 0) /
            speedValues.length,
        )
      : null,
    funnel,
    questionDropOff,
    journeys: [...sessions].map((sessionId) => ({
      sessionId,
      events: rows.filter((event) => event.sessionId === sessionId),
    })),
  };
}

export function reportToCsv(report: AnalyticsReport) {
  const quote = (value: unknown) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`;
  const lines = [
    [
      "session_id",
      "event_id",
      "occurred_at",
      "type",
      "surface",
      "campaign",
      "lead_id",
      "field_key",
    ],
  ];
  for (const journey of report.journeys)
    for (const event of journey.events)
      lines.push([
        journey.sessionId,
        event.id,
        event.occurredAt,
        event.type,
        event.surface,
        event.campaign ?? "",
        event.leadId ?? "",
        event.fieldKey ?? "",
      ]);
  return lines.map((line) => line.map(quote).join(",")).join("\r\n");
}
