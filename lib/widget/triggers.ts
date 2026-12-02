import {
  MAX_RULES,
  parseRule,
  ruleMatches,
  type PageContext,
  type TriggerRule,
} from "@/widget/context";

/** A trigger row as the database holds it. */
export interface TriggerRow {
  id: string;
  kind: string;
  priority: number;
  match_path_prefix: string | null;
  match_utm_source: string | null;
  match_utm_campaign: string | null;
  match_campaign: string | null;
  match_referrer_host: string | null;
  match_custom_key: string | null;
  match_custom_value: string | null;
  dwell_seconds: number | null;
  scroll_percent: number | null;
  cta_text: string;
  conversion_schema_id: string | null;
  result_template_key: string | null;
  max_per_window: number;
  window_hours: number;
  quiet_start_hour: number | null;
  quiet_end_hour: number | null;
  time_zone: string;
}

export const TRIGGER_COLUMNS =
  "id, kind, priority, match_path_prefix, match_utm_source, match_utm_campaign, match_campaign, match_referrer_host, match_custom_key, match_custom_value, dwell_seconds, scroll_percent, cta_text, conversion_schema_id, result_template_key, max_per_window, window_hours, quiet_start_hour, quiet_end_hour, time_zone";

/** The public part of a trigger: what the loader needs to decide when to speak. */
export function toRule(row: TriggerRow): TriggerRule | null {
  return parseRule({
    id: row.id,
    kind: row.kind,
    priority: row.priority,
    match: {
      pathPrefix: row.match_path_prefix,
      utmSource: row.match_utm_source,
      utmCampaign: row.match_utm_campaign,
      campaign: row.match_campaign,
      referrerHost: row.match_referrer_host,
      customKey: row.match_custom_key,
      customValue: row.match_custom_value,
    },
    dwellSeconds: row.dwell_seconds,
    scrollPercent: row.scroll_percent,
    cta: row.cta_text,
    maxPerWindow: row.max_per_window,
    windowHours: row.window_hours,
    quiet:
      row.quiet_start_hour === null || row.quiet_end_hour === null
        ? null
        : {
            start: row.quiet_start_hour,
            end: row.quiet_end_hour,
            timeZone: row.time_zone,
          },
  });
}

export function publicRules(rows: readonly TriggerRow[]): TriggerRule[] {
  const rules: TriggerRule[] = [];
  for (const row of rows.slice(0, MAX_RULES)) {
    const rule = toRule(row);
    if (rule) rules.push(rule);
  }
  return rules;
}

export interface ContextMapping {
  triggerId: string | null;
  conversionSchemaId: string | null;
  resultTemplateKey: string | null;
  cta: string | null;
}

/**
 * Which form (and P2.5 result template) this context leads to. The trigger the
 * page names counts only if it is this site's own and its conditions hold for
 * the context the server cleaned itself; otherwise the best matching rule of
 * the site decides. A spoofed UTM can at most pick another of the site's own
 * published mappings, never a form of its own choosing.
 */
export function resolveMapping(
  rows: readonly TriggerRow[],
  context: PageContext,
  requestedTriggerId: string | null,
): ContextMapping {
  const candidates = rows
    .map((row) => ({ row, rule: toRule(row) }))
    .filter(
      (item): item is { row: TriggerRow; rule: TriggerRule } =>
        item.rule !== null && ruleMatches(item.rule, context),
    )
    .sort((a, b) => b.rule.priority - a.rule.priority);
  const requested = candidates.find(
    (item) => item.rule.id === requestedTriggerId,
  );
  const chosen = requested ?? candidates[0];
  if (!chosen) {
    return {
      triggerId: null,
      conversionSchemaId: null,
      resultTemplateKey: null,
      cta: null,
    };
  }
  return {
    // Only a trigger the visitor actually saw is attributed to the session.
    triggerId: requested ? requested.rule.id : null,
    conversionSchemaId: chosen.row.conversion_schema_id,
    resultTemplateKey: chosen.row.result_template_key,
    cta: chosen.rule.cta,
  };
}

/** What the database keeps: a masked title, no query, term, content or custom. */
export function storedContext(context: PageContext) {
  return {
    path: context.path,
    title: context.title,
    referrerHost: context.referrerHost,
    utmSource: context.utmSource,
    utmMedium: context.utmMedium,
    utmCampaign: context.utmCampaign,
    campaign: context.campaign,
  };
}
