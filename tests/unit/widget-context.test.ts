import { describe, expect, it } from "vitest";

import {
  cleanContext,
  emptyMemory,
  mayPrompt,
  muteAll,
  parseMemory,
  parseRule,
  readPage,
  recordPrompt,
  recordVisit,
  ruleMatches,
  type TriggerRule,
} from "@/widget/context";
import {
  resolveMapping,
  storedContext,
  type TriggerRow,
} from "@/lib/widget/triggers";

const id = "a0000000-0000-4000-8000-000000000851";
const schemaId = "a0000000-0000-4000-8000-000000000831";

function row(overrides: Partial<TriggerRow> = {}): TriggerRow {
  return {
    id,
    kind: "page",
    priority: 50,
    match_path_prefix: "/pricing",
    match_utm_source: "google",
    match_utm_campaign: "spring",
    match_campaign: "partner-launch",
    match_referrer_host: null,
    match_custom_key: "segment",
    match_custom_value: "enterprise",
    dwell_seconds: null,
    scroll_percent: null,
    cta_text: "Get a quote",
    conversion_schema_id: schemaId,
    result_template_key: "agency_roi",
    max_per_window: 1,
    window_hours: 24,
    quiet_start_hour: null,
    quiet_end_hour: null,
    time_zone: "Europe/Istanbul",
    ...overrides,
  };
}

describe("page context minimization", () => {
  it("keeps only bounded routing data and removes query, identifiers and PII", () => {
    const context = cleanContext({
      path: "/customers/ada@example.test/550e8400-e29b-41d4-a716-446655440000?secret=1",
      title: "Call +90 555 123 45 67 or ada@example.test",
      referrerHost: "News.Example.",
      utmSource: "Google Ads",
      utmMedium: "CPC",
      utmCampaign: "Spring",
      campaign: "Partner Launch",
      utmTerm: "private",
      custom: {
        segment: "enterprise",
        email: "ada@example.test",
        note: "+90 555 123 45 67",
      },
    });

    expect(context).toEqual({
      path: "/customers/:id/:id",
      title: "Call [number] or [email]",
      referrerHost: "news.example",
      utmSource: "google-ads",
      utmMedium: "cpc",
      utmCampaign: "spring",
      campaign: "partner-launch",
      custom: { segment: "enterprise" },
    });
    expect(storedContext(context)).toHaveProperty(
      "title",
      "Call [number] or [email]",
    );
    expect(storedContext(context)).not.toHaveProperty("custom");
    expect(JSON.stringify(storedContext(context))).not.toContain("private");
  });

  it("reads only the three routing UTM values", () => {
    const context = readPage(
      {
        pathname: "/pricing",
        search:
          "?utm_source=Google&utm_medium=CPC&utm_campaign=Spring&utm_term=secret&utm_content=person",
      },
      "Pricing",
      "https://news.example/story",
      { segment: "enterprise" },
      "Partner Launch",
    );
    expect(context).toMatchObject({
      path: "/pricing",
      referrerHost: "news.example",
      utmSource: "google",
      utmMedium: "cpc",
      utmCampaign: "spring",
      campaign: "partner-launch",
    });
    expect(context).not.toHaveProperty("utmTerm");
    expect(context).not.toHaveProperty("utmContent");
  });
});

describe("trigger decisions", () => {
  const context = cleanContext({
    path: "/pricing/team",
    utmSource: "google",
    utmCampaign: "spring",
    campaign: "partner-launch",
    custom: { segment: "enterprise" },
  });

  it("requires every named condition and maps only a server-owned rule", () => {
    const parsed = parseRule({
      id,
      kind: "page",
      priority: 50,
      match: {
        pathPrefix: "/pricing",
        utmSource: "google",
        utmCampaign: "spring",
        campaign: "partner-launch",
        customKey: "segment",
        customValue: "enterprise",
      },
      cta: "Get a quote",
      maxPerWindow: 1,
      windowHours: 24,
    });
    expect(parsed && ruleMatches(parsed, context)).toBe(true);
    expect(resolveMapping([row()], context, id)).toEqual({
      triggerId: id,
      conversionSchemaId: schemaId,
      resultTemplateKey: "agency_roi",
      cta: "Get a quote",
    });
    expect(
      resolveMapping([row()], context, "b0000000-0000-4000-8000-000000000851")
        .triggerId,
    ).toBeNull();
  });

  it("does not let a spoofed UTM choose an unmatched mapping", () => {
    const spoofed = cleanContext({
      ...context,
      path: "/pricing",
      utmSource: "evil",
      utmCampaign: "spring",
      campaign: "partner-launch",
      custom: { segment: "enterprise" },
    });
    expect(resolveMapping([row()], spoofed, id)).toEqual({
      triggerId: null,
      conversionSchemaId: null,
      resultTemplateKey: null,
      cta: null,
    });
  });

  it("caps repeats, mutes dismissal, gates return visits on consent and fails quiet", () => {
    const rule = parseRule({
      id,
      kind: "return_visit",
      priority: 1,
      match: {},
      cta: "Welcome back",
      maxPerWindow: 1,
      windowHours: 24,
    }) as TriggerRule;
    const now = Date.parse("2026-12-01T10:00:00Z");
    let memory = recordVisit(emptyMemory(), now - 31 * 60 * 1000);
    memory = recordVisit(memory, now);
    expect(mayPrompt(rule, memory, now, { remembered: false })).toBe(false);
    expect(mayPrompt(rule, memory, now, { remembered: true })).toBe(true);
    memory = recordPrompt(memory, id, now);
    expect(mayPrompt(rule, memory, now + 61_000, { remembered: true })).toBe(
      false,
    );
    expect(
      mayPrompt(rule, muteAll(memory, now), now + 2 * 60_000, {
        remembered: true,
      }),
    ).toBe(false);

    const quiet = { ...rule, quiet: { start: 0, end: 0, timeZone: "UTC" } };
    expect(mayPrompt(quiet, emptyMemory(), now, { remembered: true })).toBe(
      false,
    );
    expect(parseMemory({ shown: { nope: [now] }, visits: "many" })).toEqual(
      emptyMemory(),
    );
  });
});
