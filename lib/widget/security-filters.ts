import { isIP } from "node:net";

/**
 * Per-site security filters. Every decision here is a deterministic rule; no
 * model is asked. See docs/decisions/ADR-20261218-guvenlik-filtreleri.md.
 */
export interface SiteSecurityFilters {
  blockedIps: string[];
  blockedCountries: string[];
  spamFilterEnabled: boolean;
  spamMaxLinks: number;
  spamMaxChars: number;
  blockedTopics: string[];
}

export type FilterReason =
  "ip_blocked" | "country_blocked" | "spam" | "off_topic";

export const FILTER_LIMITS = {
  ips: 200,
  countries: 250,
  topics: 50,
  topicMin: 2,
  topicMax: 60,
  linksMax: 20,
  charsMin: 50,
  charsMax: 1000,
} as const;

/** Repeated character run that no real question needs. */
const REPEATED_RUN = 20;

export const OFF_TOPIC_REPLY: Record<"tr" | "en", string> = {
  tr: "Bu konuda yardımcı olamıyorum. Ürün ve hizmetlerimizle ilgili sorularınızı yanıtlayabilirim; isterseniz sizi bir temsilcimize de bağlayabilirim.",
  en: "I can't help with that topic. I'm happy to answer questions about our products and services, or connect you with a member of our team.",
};

export const offTopicReply = (locale: string) =>
  OFF_TOPIC_REPLY[locale.toLowerCase().startsWith("tr") ? "tr" : "en"];

// --- Addresses ------------------------------------------------------------------

/** 128-bit value of an address, or null. IPv4 is mapped into ::ffff:0:0/96. */
function addressBits(address: string): bigint | null {
  const raw = address.split("%")[0] ?? "";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(raw)?.[1];
  const value = mapped ?? raw;
  const kind = isIP(value);
  if (kind === 4) {
    const v4 = value
      .split(".")
      .reduce((total, part) => (total << 8n) + BigInt(Number(part)), 0n);
    return (0xffffn << 32n) + v4;
  }
  if (kind !== 6) return null;
  let groups: string[];
  if (value.includes("::")) {
    const [head = "", tail = ""] = value.split("::");
    const left = head ? head.split(":") : [];
    const right = tail ? tail.split(":") : [];
    groups = [
      ...left,
      ...Array(8 - left.length - right.length).fill("0"),
      ...right,
    ];
  } else {
    groups = value.split(":");
  }
  // An embedded IPv4 tail (::1.2.3.4) is rare; treat it as unreadable.
  if (
    groups.length !== 8 ||
    groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))
  )
    return null;
  return groups.reduce(
    (total, group) => (total << 16n) + BigInt(`0x${group}`),
    0n,
  );
}

interface Network {
  bits: bigint;
  prefix: number;
}

/** A single address or a CIDR network, as Postgres `inet` prints it. */
export function parseNetwork(text: string): Network | null {
  const [address = "", prefixText, extra] = text.trim().split("/");
  if (extra !== undefined) return null;
  const bits = addressBits(address);
  if (bits === null) return null;
  const isV4 = isIP(address) === 4;
  const max = isV4 ? 32 : 128;
  if (prefixText !== undefined && !/^\d{1,3}$/.test(prefixText)) return null;
  const length = prefixText === undefined ? max : Number(prefixText);
  if (length > max) return null;
  return { bits, prefix: isV4 ? length + 96 : length };
}

export function ipMatches(address: string, rules: readonly string[]): boolean {
  const bits = addressBits(address.trim());
  if (bits === null) return false;
  return rules.some((rule) => {
    const network = parseNetwork(rule);
    if (!network) return false;
    const shift = BigInt(128 - network.prefix);
    return bits >> shift === network.bits >> shift;
  });
}

/** Address the nearest proxy reported; earlier entries are client claims. */
export function readClientAddress(
  headers: Pick<Headers, "get">,
  header: string | null,
): string | null {
  if (!header) return null;
  const address = headers.get(header)?.split(",").at(-1)?.trim();
  return address && addressBits(address) !== null ? address : null;
}

export function readClientCountry(
  headers: Pick<Headers, "get">,
  header: string | null | undefined,
): string | null {
  if (!header) return null;
  const country = headers.get(header)?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(country) ? country : null;
}

/** Why this visitor may not use the widget, or null. */
export function visitorBlockReason(
  filters: SiteSecurityFilters | null,
  visitor: { address: string | null; country: string | null },
): FilterReason | null {
  if (!filters) return null;
  if (visitor.address && ipMatches(visitor.address, filters.blockedIps))
    return "ip_blocked";
  if (visitor.country && filters.blockedCountries.includes(visitor.country))
    return "country_blocked";
  return null;
}

// --- Messages -------------------------------------------------------------------

/**
 * Turkish-aware folding: tr lower case (I→ı, İ→i), then marks removed and ı→i,
 * so "IŞIK", "Işık" and "isik" are the same text.
 */
export function foldText(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Topic at the start of a word; Turkish suffixes may follow ("bahis" → "bahisler"). */
export function matchesBlockedTopic(
  text: string,
  topics: readonly string[],
): boolean {
  const folded = ` ${foldText(text)}`;
  return topics.some((topic) => {
    const needle = foldText(topic);
    return (
      needle.length >= FILTER_LIMITS.topicMin && folded.includes(` ${needle}`)
    );
  });
}

const linkPattern =
  /(?:https?:\/\/|www\.)\S+|\b[\p{L}\p{N}-]+\.(?:com|net|org|io|co|ru|xyz|info|biz|top|click|link|shop|site|online|tr)\b(?:\/\S*)?/giu;

export function countLinks(text: string): number {
  return text.match(linkPattern)?.length ?? 0;
}

export function isSpam(text: string, filters: SiteSecurityFilters): boolean {
  if (!filters.spamFilterEnabled) return false;
  if ([...text].length > filters.spamMaxChars) return true;
  if (countLinks(text) > filters.spamMaxLinks) return true;
  return new RegExp(`(\\S)\\1{${REPEATED_RUN - 1},}`, "u").test(text);
}

export type MessageVerdict =
  { ok: true } | { ok: false; reason: "spam" | "off_topic" };

/** Spam first: a flood with a blocked word is still spam, not a polite reply. */
export function messageVerdict(
  text: string,
  filters: SiteSecurityFilters | null,
): MessageVerdict {
  if (!filters) return { ok: true };
  if (isSpam(text, filters)) return { ok: false, reason: "spam" };
  if (matchesBlockedTopic(text, filters.blockedTopics))
    return { ok: false, reason: "off_topic" };
  return { ok: true };
}

// --- Panel input ----------------------------------------------------------------

export type ParsedFilters =
  | { ok: true; value: SiteSecurityFilters }
  | { ok: false; field: "ips" | "countries" | "topics" | "spam" };

const splitList = (text: string) =>
  text
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

/** Validates the settings form. Duplicates are dropped, order is kept. */
export function parseFilterForm(input: {
  ips: string;
  countries: string;
  topics: string;
  spamEnabled: boolean;
  maxLinks: string;
  maxChars: string;
}): ParsedFilters {
  const ips = [...new Set(splitList(input.ips))];
  if (ips.length > FILTER_LIMITS.ips || ips.some((ip) => !parseNetwork(ip)))
    return { ok: false, field: "ips" };
  const countries = [
    ...new Set(splitList(input.countries).map((c) => c.toUpperCase())),
  ];
  if (
    countries.length > FILTER_LIMITS.countries ||
    countries.some((code) => !/^[A-Z]{2}$/.test(code))
  )
    return { ok: false, field: "countries" };
  const topics = [
    ...new Set(splitList(input.topics).map((t) => t.replace(/\s+/g, " "))),
  ];
  if (
    topics.length > FILTER_LIMITS.topics ||
    topics.some(
      (topic) =>
        [...topic].length < FILTER_LIMITS.topicMin ||
        [...topic].length > FILTER_LIMITS.topicMax,
    )
  )
    return { ok: false, field: "topics" };
  const maxLinks = Number(input.maxLinks);
  const maxChars = Number(input.maxChars);
  if (
    !Number.isInteger(maxLinks) ||
    maxLinks < 0 ||
    maxLinks > FILTER_LIMITS.linksMax ||
    !Number.isInteger(maxChars) ||
    maxChars < FILTER_LIMITS.charsMin ||
    maxChars > FILTER_LIMITS.charsMax
  )
    return { ok: false, field: "spam" };
  return {
    ok: true,
    value: {
      blockedIps: ips,
      blockedCountries: countries,
      blockedTopics: topics,
      spamFilterEnabled: input.spamEnabled,
      spamMaxLinks: maxLinks,
      spamMaxChars: maxChars,
    },
  };
}

export interface SecurityFilterRow {
  blocked_ips: unknown;
  blocked_countries: string[];
  spam_filter_enabled: boolean;
  spam_max_links: number;
  spam_max_chars: number;
  blocked_topics: string[];
}

const textList = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

export function filtersFromRow(row: SecurityFilterRow): SiteSecurityFilters {
  return {
    blockedIps: textList(row.blocked_ips),
    blockedCountries: textList(row.blocked_countries),
    spamFilterEnabled: row.spam_filter_enabled,
    spamMaxLinks: row.spam_max_links,
    spamMaxChars: row.spam_max_chars,
    blockedTopics: textList(row.blocked_topics),
  };
}
