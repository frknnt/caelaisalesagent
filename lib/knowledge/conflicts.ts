/**
 * Deterministic contradiction detection over approved knowledge (P5.4).
 *
 * A fact is a price, a percentage or a duration together with the words of its
 * clause (its subject). Two facts of different sources contradict when they
 * have the same kind and unit, different values, and their subjects are not
 * clearly about different things. "Clearly different" means both subjects have
 * words and neither is contained in the other, so "Starter package 1.500 TL"
 * and "Enterprise package 4.000 TL" are not a conflict, while two refund
 * periods are. An unclear subject counts as the same subject: for prices the
 * safe outcome of doubt is a conflict and a human handoff, never a guess.
 *
 * Source text is untrusted data: it is only matched, never executed.
 */

export type FactKind = "price" | "percent" | "duration";

export type KnowledgeFact = {
  kind: FactKind;
  /** Currency for prices, "%" for percentages, "h" for durations. */
  unit: string;
  /** Normalised value: currency amount, percent, or hours. */
  value: number;
  /** The fact as written, for reviewers. */
  display: string;
  subject: string[];
};

export type EvidenceChunk = {
  sourceId: string;
  sourceTitle: string;
  content: string;
};

export type Contradiction = {
  kind: "price_conflict" | "contradiction";
  factKind: FactKind;
  subject: string[];
  sides: Array<{ sourceId: string; sourceTitle: string; display: string }>;
};

const LETTER = "a-zçğıöşüâîû";
const NUMBER = String.raw`\d[\d.,]*\d|\d`;

const CURRENCIES: Record<string, string> = {
  "₺": "TRY",
  tl: "TRY",
  try: "TRY",
  lira: "TRY",
  $: "USD",
  usd: "USD",
  dolar: "USD",
  "€": "EUR",
  eur: "EUR",
  euro: "EUR",
};

const DURATION_HOURS: Record<string, number> = {
  dakika: 1 / 60,
  dk: 1 / 60,
  saat: 1,
  gün: 24,
  gun: 24,
  hafta: 168,
  ay: 720,
  yıl: 8760,
  yil: 8760,
  minute: 1 / 60,
  hour: 1,
  day: 24,
  week: 168,
  month: 720,
  year: 8760,
};

const PRICE_BEFORE = new RegExp(String.raw`(₺|\$|€)\s?(${NUMBER})`, "gu");
const PRICE_AFTER = new RegExp(
  String.raw`(${NUMBER})\s?(tl|try|usd|eur|lira|dolar|euro|₺|\$|€)(?![${LETTER}])`,
  "gu",
);
const PERCENT = new RegExp(
  String.raw`(?:%\s?(${NUMBER})|(${NUMBER})\s?%|yüzde\s(${NUMBER}))`,
  "gu",
);
const DURATION = new RegExp(
  String.raw`(${NUMBER})\s?(dakika|dk|saat|gün|gun|hafta|ay|yıl|yil|minutes?|hours?|days?|weeks?|months?|years?)(?:[${LETTER}]*)`,
  "gu",
);

/** Function words that never name a topic. */
const STOP = new Set(
  [
    "ve",
    "ile",
    "için",
    "icin",
    "bir",
    "bu",
    "şu",
    "olan",
    "olarak",
    "da",
    "de",
    "mi",
    "en",
    "çok",
    "her",
    "tüm",
    "gibi",
    "kadar",
    "içinde",
    "sonra",
    "önce",
    "arası",
    "arasında",
    "sürer",
    "sürmektedir",
    "olur",
    "dır",
    "dir",
    "yapılır",
    "verilir",
    "başlar",
    "nedir",
    "ne",
    "kaç",
    "kadardır",
    "mısınız",
    "misiniz",
    "var",
    "yok",
    "gizli",
    "the",
    "and",
    "for",
    "with",
    "is",
    "are",
    "our",
    "your",
  ].map((word) => word.normalize("NFC")),
);

/** Words that describe a value without saying what it belongs to. */
const GENERIC = new Set(
  [
    "fiyat",
    "fiyatı",
    "fiyatlar",
    "ücret",
    "ücreti",
    "tutar",
    "tutarı",
    "paket",
    "paketi",
    "plan",
    "planı",
    "aylık",
    "yıllık",
    "haftalık",
    "günlük",
    "toplam",
    "sadece",
    "yalnız",
    "itibaren",
    "başlayan",
    "kdv",
    "dahil",
    "hariç",
    "price",
    "cost",
    "per",
    "monthly",
    "yearly",
    "from",
  ].map((word) => word.normalize("NFC")),
);

const lower = (text: string) => text.normalize("NFC").toLocaleLowerCase("tr");

function parseNumber(raw: string) {
  let value = raw;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(value))
    value = value.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value))
    value = value.replace(/,/g, "");
  else value = value.replace(",", ".");
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Stem of a word: lower case, letters only, first five letters. */
export function stem(word: string, keepGeneric = false) {
  const letters = lower(word).replace(new RegExp(`[^${LETTER}]`, "gu"), "");
  if (letters.length < 3 || STOP.has(letters)) return null;
  if (!keepGeneric && GENERIC.has(letters)) return null;
  return letters.slice(0, 5);
}

/**
 * Stems of the words of a text. Fact subjects drop generic value words
 * (price, monthly ...); topics of visitor questions keep them.
 */
export function tokens(text: string, keepGeneric = false) {
  const result: string[] = [];
  for (const word of lower(text).split(/[^\p{L}\p{N}]+/u)) {
    if (!word || /\d/.test(word)) continue;
    const value = stem(word, keepGeneric);
    if (value && !result.includes(value)) result.push(value);
  }
  return result;
}

const sameStem = (left: string, right: string) =>
  left === right ||
  (Math.min(left.length, right.length) >= 4 &&
    (left.startsWith(right) || right.startsWith(left)));

const containedIn = (inner: string[], outer: string[]) =>
  inner.every((token) => outer.some((other) => sameStem(token, other)));

/** True when both subjects name things and neither contains the other. */
export function clearlyDifferentSubjects(left: string[], right: string[]) {
  return (
    left.length > 0 &&
    right.length > 0 &&
    !containedIn(left, right) &&
    !containedIn(right, left)
  );
}

function clauses(text: string) {
  return text
    .split(/\n|[!?;]|(?<=[^\d])[.,](?=\s|$)|\.(?=\s)/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function extractFacts(text: string): KnowledgeFact[] {
  const facts: KnowledgeFact[] = [];
  for (const clause of clauses(text)) {
    let rest = lower(clause);
    // Turkish lower-casing can change length (İ); then show the lower form.
    const original = rest.length === clause.length ? clause : rest;
    const found: Omit<KnowledgeFact, "subject">[] = [];
    const take = (
      pattern: RegExp,
      build: (match: RegExpExecArray) => Omit<KnowledgeFact, "subject"> | null,
    ) => {
      rest = rest.replace(pattern, (...args) => {
        const match = args.slice(0, -2) as unknown as RegExpExecArray;
        const offset = args.at(-2) as number;
        const fact = build(match);
        if (fact)
          found.push({
            ...fact,
            display: original.slice(offset, offset + match[0].length).trim(),
          });
        // Same-length blank keeps later offsets aligned with the clause.
        return " ".repeat(match[0].length);
      });
    };
    take(PRICE_BEFORE, (match) => {
      const value = parseNumber(match[2] ?? "");
      return value === null
        ? null
        : {
            kind: "price",
            unit: CURRENCIES[match[1] ?? ""] ?? "?",
            value,
            display: match[0].trim(),
          };
    });
    take(PRICE_AFTER, (match) => {
      const value = parseNumber(match[1] ?? "");
      return value === null
        ? null
        : {
            kind: "price",
            unit: CURRENCIES[match[2] ?? ""] ?? "?",
            value,
            display: match[0].trim(),
          };
    });
    take(PERCENT, (match) => {
      const value = parseNumber(match[1] ?? match[2] ?? match[3] ?? "");
      return value === null
        ? null
        : { kind: "percent", unit: "%", value, display: match[0].trim() };
    });
    take(DURATION, (match) => {
      const value = parseNumber(match[1] ?? "");
      const raw = (match[2] ?? "").replace(/s$/, "");
      const hours = DURATION_HOURS[raw];
      return value === null || hours === undefined
        ? null
        : {
            kind: "duration",
            unit: "h",
            value: value * hours,
            display: match[0].trim(),
          };
    });
    if (!found.length) continue;
    const subject = tokens(rest);
    for (const fact of found) facts.push({ ...fact, subject });
  }
  return facts;
}

const differentValue = (left: number, right: number) =>
  Math.abs(left - right) > Math.max(Math.abs(left), Math.abs(right)) * 1e-6;

export function findContradictions(chunks: EvidenceChunk[]): Contradiction[] {
  const facts = chunks.flatMap((chunk) =>
    extractFacts(chunk.content).map((fact) => ({ ...fact, chunk })),
  );
  const result = new Map<string, Contradiction>();
  for (let left = 0; left < facts.length; left += 1) {
    for (let right = left + 1; right < facts.length; right += 1) {
      const a = facts[left]!;
      const b = facts[right]!;
      if (a.chunk.sourceId === b.chunk.sourceId) continue;
      if (a.kind !== b.kind || a.unit !== b.unit) continue;
      if (!differentValue(a.value, b.value)) continue;
      if (clearlyDifferentSubjects(a.subject, b.subject)) continue;
      const [first, second] = [a, b].sort((x, y) =>
        x.chunk.sourceId < y.chunk.sourceId ? -1 : 1,
      ) as [typeof a, typeof b];
      const subject = first.subject.length ? first.subject : second.subject;
      const key = [
        a.kind,
        a.unit,
        first.chunk.sourceId,
        second.chunk.sourceId,
        subject.join(" "),
      ].join("|");
      if (result.has(key)) continue;
      result.set(key, {
        kind: a.kind === "price" ? "price_conflict" : "contradiction",
        factKind: a.kind,
        subject,
        sides: [first, second].map((fact) => ({
          sourceId: fact.chunk.sourceId,
          sourceTitle: fact.chunk.sourceTitle,
          display: fact.display,
        })),
      });
    }
  }
  return [...result.values()];
}
