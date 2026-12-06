import { createHash } from "node:crypto";

import type {
  CartLine,
  CartRequestLine,
  CatalogProduct,
  CommerceProvider,
} from "./types";

export const MAX_CART_LINES = 20;
export const MAX_LINE_QUANTITY = 20;
const SKU = /^[A-Za-z0-9_-]{1,64}$/;

export type QuoteProblem =
  | { code: "unknown_sku"; sku: string }
  | { code: "out_of_stock"; sku: string; available: number }
  | { code: "mixed_currency" }
  | { code: "invalid_cart" };

export type Quote =
  | {
      ok: true;
      currency: string;
      lines: CartLine[];
      totalMinor: number;
      quoteHash: string;
    }
  | { ok: false; problems: QuoteProblem[] };

/** Canonical cart lines: same SKU merged, sorted, bounded. */
export function normaliseCart(
  lines: readonly CartRequestLine[],
): CartRequestLine[] | null {
  if (!Array.isArray(lines) || lines.length < 1) return null;
  const merged = new Map<string, number>();
  for (const line of lines) {
    if (
      !line ||
      typeof line.sku !== "string" ||
      !SKU.test(line.sku) ||
      !Number.isSafeInteger(line.quantity) ||
      line.quantity < 1
    )
      return null;
    merged.set(line.sku, (merged.get(line.sku) ?? 0) + line.quantity);
  }
  if (merged.size > MAX_CART_LINES) return null;
  const result = [...merged.entries()]
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([sku, quantity]) => ({ sku, quantity }));
  return result.some((line) => line.quantity > MAX_LINE_QUANTITY)
    ? null
    : result;
}

export function quoteHashOf(input: {
  currency: string;
  lines: readonly CartLine[];
}) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.currency,
        input.lines.map((line) => [
          line.sku,
          line.quantity,
          line.unitPriceMinor,
        ]),
      ]),
    )
    .digest("hex");
}

/**
 * Prices and stock come from the provider at the moment of quoting. The
 * caller's cart only names SKUs and quantities; nothing else is trusted.
 */
export async function quoteCart(
  provider: CommerceProvider,
  scope: { organizationId: string; siteId: string },
  requested: readonly CartRequestLine[],
): Promise<Quote> {
  const cart = normaliseCart(requested);
  if (!cart) return { ok: false, problems: [{ code: "invalid_cart" }] };
  const products = await provider.getProducts({
    ...scope,
    skus: cart.map((line) => line.sku),
  });
  const bySku = new Map<string, CatalogProduct>(
    products.map((product) => [product.sku, product]),
  );
  const problems: QuoteProblem[] = [];
  const lines: CartLine[] = [];
  const currencies = new Set<string>();
  for (const line of cart) {
    const product = bySku.get(line.sku);
    if (!product) {
      problems.push({ code: "unknown_sku", sku: line.sku });
      continue;
    }
    if (
      !Number.isSafeInteger(product.priceMinor) ||
      product.priceMinor < 1 ||
      !Number.isSafeInteger(product.stock)
    ) {
      problems.push({ code: "unknown_sku", sku: line.sku });
      continue;
    }
    if (product.stock < line.quantity) {
      problems.push({
        code: "out_of_stock",
        sku: line.sku,
        available: Math.max(0, product.stock),
      });
      continue;
    }
    currencies.add(product.currency);
    lines.push({
      sku: product.sku,
      name: product.name.slice(0, 200),
      quantity: line.quantity,
      unitPriceMinor: product.priceMinor,
    });
  }
  if (currencies.size > 1) problems.push({ code: "mixed_currency" });
  if (problems.length) return { ok: false, problems };
  const currency = [...currencies][0]!;
  const totalMinor = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPriceMinor,
    0,
  );
  return {
    ok: true,
    currency,
    lines,
    totalMinor,
    quoteHash: quoteHashOf({ currency, lines }),
  };
}

export function formatMinor(amountMinor: number, currency: string) {
  const major = Math.trunc(amountMinor / 100);
  const minor = Math.abs(amountMinor % 100)
    .toString()
    .padStart(2, "0");
  const grouped = major.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${grouped},${minor} ${currency}`;
}
