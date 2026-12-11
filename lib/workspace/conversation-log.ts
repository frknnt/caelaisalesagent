// Chat logs and leads lists: what a row says about a conversation, and the
// filters a member can pick. Every tag comes from a stored record; nothing is
// guessed from the text of the conversation.

export const logWindows = [7, 30, 90] as const;
export type LogWindow = (typeof logWindows)[number];

export const logTags = [
  "handed_off",
  "uncited",
  "negative",
  "positive",
  "qualified",
] as const;
export type LogTag = (typeof logTags)[number];

export const logTagLabels: Record<LogTag, string> = {
  handed_off: "Temsilciye devredildi",
  uncited: "Kaynak gösteremedi",
  negative: "Olumsuz değerlendirme",
  positive: "Olumlu değerlendirme",
  qualified: "Nitelikli müşteri",
};

/** What each tag is read from, said on the page so nobody over-reads it. */
export const logTagSources: Record<LogTag, string> = {
  handed_off: "Sohbet bir kişiye devredildi.",
  uncited: "Asistanın en az bir yanıtı bilgi kaynağına dayanmadı.",
  negative: "Ziyaretçi bir yanıtı olumsuz değerlendirdi.",
  positive: "Ziyaretçi bir yanıtı olumlu değerlendirdi.",
  qualified: "Nitelendirme puanı 'Nitelikli' bandında.",
};

export const leadBands = ["qualified", "promising", "developing"] as const;
export type LeadBand = (typeof leadBands)[number];
export const leadBandLabels: Record<LeadBand, string> = {
  qualified: "Nitelikli",
  promising: "Umut verici",
  developing: "Gelişiyor",
};

export const leadRoutes = [
  "human",
  "booking",
  "quote_request",
  "nurture",
  "self_service",
] as const;
export type LeadRoute = (typeof leadRoutes)[number];
export const leadRouteLabels: Record<LeadRoute, string> = {
  human: "Satış temsilcisi",
  booking: "Randevu",
  quote_request: "Teklif isteği",
  nurture: "Takip",
  self_service: "Kendi kendine",
};

const pick = <Value extends string | number>(
  values: readonly Value[],
  raw: unknown,
): Value | null =>
  values.find((value) => String(value) === String(raw ?? "")) ?? null;

export type LogFilters = { days: LogWindow; tag: LogTag | null };
export type LeadFilters = {
  days: LogWindow;
  band: LeadBand | null;
  route: LeadRoute | null;
};

/** Filters from the address. Anything unknown falls back to "all, 30 days". */
export function parseLogFilters(params: Record<string, unknown>): LogFilters {
  return {
    days: pick(logWindows, params.days) ?? 30,
    tag: pick(logTags, params.tag),
  };
}

export function parseLeadFilters(params: Record<string, unknown>): LeadFilters {
  return {
    days: pick(logWindows, params.days) ?? 30,
    band: pick(leadBands, params.band),
    route: pick(leadRoutes, params.route),
  };
}

export type LogRow = {
  id: string;
  startedAt: string;
  lastMessageAt: string;
  visitorMessages: number;
  /** The visitor's first message, shortened: what the conversation was about. */
  opening: string;
  tags: LogTag[];
};

/** The records each tag is read from, by conversation id. */
export type LogSignals = {
  uncited: ReadonlySet<string>;
  negative: ReadonlySet<string>;
  positive: ReadonlySet<string>;
  qualified: ReadonlySet<string>;
  openings: ReadonlyMap<string, string>;
};

/** One row per conversation, from its own records. */
export function buildLogRows(
  conversations: {
    id: string;
    created_at: string;
    last_message_at: string;
    handed_off_at: string | null;
    visitor_message_count: number;
  }[],
  signals: LogSignals,
): LogRow[] {
  return conversations.map((conversation) => {
    const tags: LogTag[] = [];
    if (conversation.handed_off_at) tags.push("handed_off");
    for (const tag of ["uncited", "negative", "positive", "qualified"] as const)
      if (signals[tag].has(conversation.id)) tags.push(tag);
    const opening = (signals.openings.get(conversation.id) ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return {
      id: conversation.id,
      startedAt: conversation.created_at,
      lastMessageAt: conversation.last_message_at,
      visitorMessages: conversation.visitor_message_count,
      opening: opening.length > 140 ? `${opening.slice(0, 139)}…` : opening,
      tags,
    };
  });
}

/** The address of a filter, keeping the others. Empty values are left out. */
export function filterHref(
  path: string,
  values: Record<string, string | number | null | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== null && value !== undefined && value !== "")
      query.set(key, String(value));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** The search box, the assignee select and an exact date range. */
export type LogSearch = {
  q: string;
  /** "unassigned", a member's user id, or null for everyone. */
  assignee: string | null;
  /** Both set and in order, or both null: a range replaces the window. */
  from: string | null;
  to: string | null;
};

const isoDay = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (value: unknown) =>
  typeof value === "string" &&
  isoDay.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    ? value
    : null;

export function parseLogSearch(params: Record<string, unknown>): LogSearch {
  const q =
    typeof params.q === "string"
      ? params.q.replace(/\s+/g, " ").trim().slice(0, 100)
      : "";
  const from = validDay(params.from);
  const to = validDay(params.to);
  const range =
    from && to && from <= to ? { from, to } : { from: null, to: null };
  const assignee =
    params.assignee === "unassigned" ||
    (typeof params.assignee === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        params.assignee,
      ))
      ? (params.assignee as string)
      : null;
  return { q, assignee, ...range };
}

/** A LIKE pattern that matches the text literally. */
export function likePattern(text: string) {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** "#1a2b3c4d": the first eight characters of an id. */
export const shortId = (id: string) => `#${id.slice(0, 8)}`;

/** A visitor has no name; the label says so and tells visitors apart. */
export const visitorLabel = (visitorId: string) =>
  `Anonim ziyaretçi ${shortId(visitorId)}`;

/** "45 sn", "12 dk", "3 sa 5 dk", "2 gün". */
export function durationLabel(fromIso: string, toIso: string) {
  const seconds = Math.max(
    0,
    Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000),
  );
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return minutes % 60 ? `${hours} sa ${minutes % 60} dk` : `${hours} sa`;
  return `${Math.floor(hours / 24)} gün`;
}
