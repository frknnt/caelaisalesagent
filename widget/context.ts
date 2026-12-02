/**
 * Page context and proactive triggers (P2.4). Shared by the loader, which runs
 * on the customer's page, and the server, which treats everything the page
 * sends as untrusted and runs the same cleaning again. Only what a trigger or a
 * form mapping needs survives: no query string, no fragment, no UTM term or
 * content, nothing that looks like an email address or a phone number.
 */

export type TriggerKind =
  "page" | "dwell" | "scroll" | "return_visit" | "exit_intent";

export interface PageContext {
  path: string;
  title: string;
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  campaign: string | null;
  custom: Record<string, string>;
}

export interface TriggerRule {
  id: string;
  kind: TriggerKind;
  priority: number;
  match: {
    pathPrefix: string | null;
    utmSource: string | null;
    utmCampaign: string | null;
    campaign: string | null;
    referrerHost: string | null;
    customKey: string | null;
    customValue: string | null;
  };
  dwellSeconds: number | null;
  scrollPercent: number | null;
  cta: string;
  maxPerWindow: number;
  windowHours: number;
  quiet: { start: number; end: number; timeZone: string } | null;
}

export const MAX_RULES = 20;
const KINDS: readonly TriggerKind[] = [
  "page",
  "dwell",
  "scroll",
  "return_visit",
  "exit_intent",
];
const MAX_CUSTOM = 8;
const SLUG = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const CUSTOM_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const HOST =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /[^\s@/]+@[^\s@/]+/g;
const LONG_NUMBER = /\+?\d[\d\s().-]{6,}\d/g;
// Keys a customer might use for personal data. Dropped whatever their value.
const PERSONAL_KEY =
  /(mail|phone|tel|name|address|password|token|secret|ssn|tckn|iban|card)/;

const text = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : typeof value === "number" || typeof value === "boolean"
      ? String(value)
      : "";

const looksPersonal = (value: string) =>
  /[^\s@]+@[^\s@]+/.test(value) || /\d[\d\s().-]{6,}\d/.test(value);

/** Lower-case slug of a UTM value, or null when it is not one. */
export function cleanSlug(value: unknown): string | null {
  const slug = text(value).toLowerCase().replace(/\s+/g, "-").slice(0, 64);
  return SLUG.test(slug) && !looksPersonal(slug) ? slug : null;
}

export function cleanPath(value: unknown): string {
  let path = text(value).split(/[?#]/)[0] ?? "";
  if (!path.startsWith("/")) path = `/${path}`;
  path = path
    .split("/")
    .map((segment) =>
      looksPersonal(decodeSafe(segment)) || UUID.test(segment.toLowerCase())
        ? ":id"
        : segment.replace(/[^A-Za-z0-9._~%-]/g, ""),
    )
    .join("/");
  return path.slice(0, 200) || "/";
}

function decodeSafe(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function cleanTitle(value: unknown): string {
  return text(value)
    .replace(EMAIL, "[email]")
    .replace(LONG_NUMBER, "[number]")
    .slice(0, 120);
}

export function cleanHost(value: unknown): string | null {
  const host = text(value).toLowerCase().replace(/\.$/, "");
  return HOST.test(host) ? host : null;
}

export function cleanCustom(value: unknown): Record<string, string> {
  const custom: Record<string, string> = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return custom;
  }
  for (const [key, raw] of Object.entries(value)) {
    if (Object.keys(custom).length >= MAX_CUSTOM) break;
    if (!CUSTOM_KEY.test(key) || PERSONAL_KEY.test(key)) continue;
    const item = text(raw).slice(0, 64);
    if (item && !looksPersonal(item)) custom[key] = item;
  }
  return custom;
}

/** The one cleaning step. Anything not listed here is dropped. */
export function cleanContext(value: unknown): PageContext {
  const data =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    path: cleanPath(data.path),
    title: cleanTitle(data.title),
    referrerHost: cleanHost(data.referrerHost),
    utmSource: cleanSlug(data.utmSource),
    utmMedium: cleanSlug(data.utmMedium),
    utmCampaign: cleanSlug(data.utmCampaign),
    campaign: cleanSlug(data.campaign),
    custom: cleanCustom(data.custom),
  };
}

/** Reads the page the loader runs on. `utm_term` and `utm_content` are never read. */
export function readPage(
  location: { pathname: string; search: string },
  title: string,
  referrer: string,
  custom: Record<string, string>,
  campaign: string | null = null,
): PageContext {
  let params: URLSearchParams | null = null;
  let referrerHost: string | null = null;
  try {
    params = new URLSearchParams(location.search);
  } catch {
    params = null;
  }
  try {
    referrerHost = referrer ? new URL(referrer).hostname : null;
  } catch {
    referrerHost = null;
  }
  return cleanContext({
    path: location.pathname,
    title,
    referrerHost,
    utmSource: params?.get("utm_source"),
    utmMedium: params?.get("utm_medium"),
    utmCampaign: params?.get("utm_campaign"),
    campaign,
    custom,
  });
}

const intIn = (value: unknown, min: number, max: number) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max
    ? value
    : null;

/** A rule from the server, or null when any part is not what it must be. */
export function parseRule(value: unknown): TriggerRule | null {
  if (typeof value !== "object" || value === null) return null;
  const data = value as Record<string, unknown>;
  const match = (data.match ?? {}) as Record<string, unknown>;
  const quiet = data.quiet as Record<string, unknown> | null | undefined;
  const kind = KINDS.find((item) => item === data.kind);
  const cta = text(data.cta).slice(0, 80);
  if (typeof data.id !== "string" || !UUID.test(data.id) || !kind || !cta) {
    return null;
  }
  const pathPrefix =
    typeof match.pathPrefix === "string" && match.pathPrefix.startsWith("/")
      ? match.pathPrefix.slice(0, 200)
      : null;
  const rule: TriggerRule = {
    id: data.id,
    kind,
    priority: intIn(data.priority, 0, 100) ?? 0,
    match: {
      pathPrefix,
      utmSource: match.utmSource == null ? null : cleanSlug(match.utmSource),
      utmCampaign:
        match.utmCampaign == null ? null : cleanSlug(match.utmCampaign),
      campaign: match.campaign == null ? null : cleanSlug(match.campaign),
      referrerHost:
        match.referrerHost == null ? null : cleanHost(match.referrerHost),
      customKey:
        typeof match.customKey === "string" && CUSTOM_KEY.test(match.customKey)
          ? match.customKey
          : null,
      customValue:
        typeof match.customValue === "string"
          ? match.customValue.slice(0, 64)
          : null,
    },
    dwellSeconds: intIn(data.dwellSeconds, 3, 600),
    scrollPercent: intIn(data.scrollPercent, 10, 100),
    cta,
    maxPerWindow: intIn(data.maxPerWindow, 1, 3) ?? 1,
    windowHours: intIn(data.windowHours, 1, 720) ?? 24,
    quiet:
      quiet &&
      intIn(quiet.start, 0, 23) !== null &&
      intIn(quiet.end, 0, 23) !== null &&
      typeof quiet.timeZone === "string"
        ? {
            start: quiet.start as number,
            end: quiet.end as number,
            timeZone: quiet.timeZone.slice(0, 64),
          }
        : null,
  };
  if (kind === "dwell" && rule.dwellSeconds === null) return null;
  if (kind === "scroll" && rule.scrollPercent === null) return null;
  return rule;
}

export function parseRules(value: unknown): TriggerRule[] {
  if (!Array.isArray(value)) return [];
  const rules: TriggerRule[] = [];
  for (const item of value.slice(0, MAX_RULES)) {
    const rule = parseRule(item);
    if (rule) rules.push(rule);
  }
  return rules.sort((a, b) => b.priority - a.priority);
}

/** Every condition the rule names holds for this page. */
export function ruleMatches(rule: TriggerRule, context: PageContext): boolean {
  const { match } = rule;
  return (
    (match.pathPrefix === null || context.path.startsWith(match.pathPrefix)) &&
    (match.utmSource === null || context.utmSource === match.utmSource) &&
    (match.utmCampaign === null || context.utmCampaign === match.utmCampaign) &&
    (match.campaign === null || context.campaign === match.campaign) &&
    (match.referrerHost === null ||
      context.referrerHost === match.referrerHost) &&
    (match.customKey === null ||
      context.custom[match.customKey] === (match.customValue ?? undefined))
  );
}

/** True while the site asked for silence. A broken time zone means silence. */
export function inQuietHours(rule: TriggerRule, at: Date): boolean {
  if (!rule.quiet) return false;
  let hour: number;
  try {
    hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        hour: "numeric",
        hourCycle: "h23",
        timeZone: rule.quiet.timeZone,
      }).format(at),
    );
  } catch {
    return true;
  }
  const { start, end } = rule.quiet;
  if (start === end) return true;
  return start < end
    ? hour >= start && hour < end
    : hour >= start || hour < end;
}

/** What is remembered between prompts. Counters only, never an identifier. */
export interface PromptMemory {
  visits: number;
  lastSeen: number;
  shown: Record<string, number[]>;
  mutedUntil: number;
}

export const emptyMemory = (): PromptMemory => ({
  visits: 0,
  lastSeen: 0,
  shown: {},
  mutedUntil: 0,
});

const VISIT_GAP_MS = 30 * 60 * 1000;
export const MUTE_MS = 24 * 60 * 60 * 1000;
/** No two prompts closer than this, whatever the rules say. */
export const PROMPT_GAP_MS = 60 * 1000;

export function parseMemory(value: unknown): PromptMemory {
  const memory = emptyMemory();
  if (typeof value !== "object" || value === null) return memory;
  const data = value as Record<string, unknown>;
  if (typeof data.visits === "number") memory.visits = data.visits;
  if (typeof data.lastSeen === "number") memory.lastSeen = data.lastSeen;
  if (typeof data.mutedUntil === "number") memory.mutedUntil = data.mutedUntil;
  if (typeof data.shown === "object" && data.shown !== null) {
    for (const [id, times] of Object.entries(data.shown).slice(0, MAX_RULES)) {
      if (UUID.test(id) && Array.isArray(times)) {
        memory.shown[id] = times
          .filter((time): time is number => typeof time === "number")
          .slice(-3);
      }
    }
  }
  return memory;
}

/** Counts this page load as a visit when the last one was a while ago. */
export function recordVisit(memory: PromptMemory, now: number): PromptMemory {
  const fresh = now - memory.lastSeen > VISIT_GAP_MS;
  return {
    ...memory,
    visits: fresh ? memory.visits + 1 : Math.max(1, memory.visits),
    lastSeen: now,
  };
}

/** May this rule speak now? Frequency cap, mute, gap and quiet hours. */
export function mayPrompt(
  rule: TriggerRule,
  memory: PromptMemory,
  now: number,
  options: { remembered: boolean },
): boolean {
  if (now < memory.mutedUntil) return false;
  if (
    rule.kind === "return_visit" &&
    (!options.remembered || memory.visits < 2)
  )
    return false;
  const all = Object.values(memory.shown).flat();
  if (all.some((time) => now - time < PROMPT_GAP_MS)) return false;
  const window = rule.windowHours * 60 * 60 * 1000;
  const recent = (memory.shown[rule.id] ?? []).filter(
    (time) => now - time < window,
  );
  if (recent.length >= rule.maxPerWindow) return false;
  return !inQuietHours(rule, new Date(now));
}

export function recordPrompt(
  memory: PromptMemory,
  ruleId: string,
  now: number,
): PromptMemory {
  return {
    ...memory,
    shown: {
      ...memory.shown,
      [ruleId]: [...(memory.shown[ruleId] ?? []), now].slice(-3),
    },
  };
}

/** A dismissed prompt silences every prompt for a day. */
export const muteAll = (memory: PromptMemory, now: number): PromptMemory => ({
  ...memory,
  mutedUntil: now + MUTE_MS,
});

/** The best rule of this kind for this page, or null. */
export function pickRule(
  rules: readonly TriggerRule[],
  kind: TriggerKind,
  context: PageContext,
): TriggerRule | null {
  return (
    rules.find((rule) => rule.kind === kind && ruleMatches(rule, context)) ??
    null
  );
}
