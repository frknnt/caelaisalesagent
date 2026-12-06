/**
 * Output guard for commerce answers. A price or stock claim in the model's
 * text must be backed by a commerce tool result of the same turn; otherwise
 * the answer is replaced by fixed text. This is the last line: the model is
 * also told to quote prices only from tools, but a prompt is not a control.
 */

export const PRICE_UNVERIFIED_TEXT =
  "Fiyat ve stok bilgisini su an dogrulayamadim, bu yuzden tahmini bir rakam vermiyorum. Urun sayfasindan veya bir temsilciden guncel bilgiyi alabilirsiniz.";

export type PriceGuardResult =
  { ok: true } | { ok: false; reason: "unverified_price" | "unverified_stock" };

const CURRENCY = "(?:tl|try|₺|lira|usd|\\$|eur|€|euro)";
const NUMBER =
  "\\d{1,3}(?:[.,\\s]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
const AMOUNT = new RegExp(
  `(?:${CURRENCY})\\s?(${NUMBER})|(${NUMBER})\\s?(?:${CURRENCY})(?![a-z])`,
  "giu",
);
const STOCK_CLAIM =
  /\b(stokta|stok(?:ta)? (?:var|yok|kalmad[ıi])|t[üu]kendi|son \d+ adet|\d+ adet (?:kald[ıi]|var)|in stock|out of stock|sold out)/iu;

/** Every way the written amount can be read, in minor units. */
export function amountCandidates(written: string): number[] {
  const text = written.replace(/\s/g, "");
  const results = new Set<number>();
  const read = (decimal: "," | ".") => {
    const thousands = decimal === "," ? "." : ",";
    const parts = text.split(decimal);
    if (parts.length > 2) return;
    const whole = parts[0] ?? "";
    const fraction = parts[1] ?? "";
    if (fraction.length > 2 || !/^\d*$/.test(fraction)) return;
    const groups = whole.split(thousands);
    if (!groups.every((group) => /^\d+$/.test(group))) return;
    if (
      groups.length > 1 &&
      ((groups[0] ?? "").length > 3 ||
        groups.slice(1).some((group) => group.length !== 3))
    )
      return;
    const major = Number(groups.join(""));
    const minor = Number((fraction + "00").slice(0, 2));
    if (Number.isSafeInteger(major)) results.add(major * 100 + minor);
  };
  read(",");
  read(".");
  return [...results];
}

/** Minor-unit amounts present in commerce tool outputs of this turn. */
export function verifiedAmounts(outputs: readonly unknown[]): Set<number> {
  const amounts = new Set<number>();
  const visit = (value: unknown, depth: number) => {
    if (depth > 6 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    for (const [key, entry] of Object.entries(value)) {
      if (/Minor$/.test(key) && Number.isSafeInteger(entry))
        amounts.add(entry as number);
      else visit(entry, depth + 1);
    }
  };
  for (const output of outputs) visit(output, 0);
  return amounts;
}

function hasStockTruth(outputs: readonly unknown[]): boolean {
  return JSON.stringify(outputs).includes('"stock"');
}

export function checkCommerceAnswer(
  text: string,
  commerceOutputs: readonly unknown[],
): PriceGuardResult {
  const allowed = verifiedAmounts(commerceOutputs);
  for (const match of text.matchAll(AMOUNT)) {
    const written = match[1] ?? match[2] ?? "";
    const candidates = amountCandidates(written);
    if (!candidates.some((amount) => allowed.has(amount)))
      return { ok: false, reason: "unverified_price" };
  }
  if (STOCK_CLAIM.test(text) && !hasStockTruth(commerceOutputs))
    return { ok: false, reason: "unverified_stock" };
  return { ok: true };
}
