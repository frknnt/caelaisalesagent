import type { AgentTurnResult } from "@/lib/agent/loop";
import type { AgentTool } from "@/lib/agent/tools";

import { checkCommerceAnswer, PRICE_UNVERIFIED_TEXT } from "./price-guard";
import type { CommerceRepository } from "./repository";
import { prepareCheckout } from "./service";
import type { CatalogProduct, CommerceProvider } from "./types";

export const COMMERCE_TOOL_NAMES = [
  "search_catalog",
  "recommend_products",
  "check_price_stock",
  "prepare_checkout",
] as const;

const SKU_SCHEMA = { type: "string", minLength: 1, maxLength: 64 } as const;

/** What the model sees: store text is data, trimmed; prices are integers. */
function view(product: CatalogProduct) {
  return {
    sku: product.sku,
    name: product.name.slice(0, 120),
    summary: product.description.slice(0, 240),
    priceMinor: product.priceMinor,
    currency: product.currency,
    stock: Math.max(0, product.stock),
    inStock: product.stock > 0,
    url: product.url,
  };
}

const words = (text: string) =>
  text
    .toLocaleLowerCase("tr")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1);

/**
 * Deterministic recommendation: in stock, within budget, ranked by how many
 * of the visitor's words the product matches, then by price. No model.
 */
export function rankRecommendations(
  products: readonly CatalogProduct[],
  need: string,
  maxPriceMinor: number | null,
  limit: number,
) {
  const terms = new Set(words(need));
  return products
    .filter((product) => product.stock > 0)
    .filter(
      (product) =>
        maxPriceMinor === null || product.priceMinor <= maxPriceMinor,
    )
    .map((product) => {
      const haystack = new Set(
        words(
          `${product.name} ${product.category} ${product.tags.join(" ")} ${product.description}`,
        ),
      );
      const score = [...terms].filter((term) => haystack.has(term)).length;
      return { product, score };
    })
    .filter((entry) => entry.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.product.priceMinor - right.product.priceMinor ||
        (left.product.sku < right.product.sku ? -1 : 1),
    )
    .slice(0, limit)
    .map((entry) => ({ ...view(entry.product), matchScore: entry.score }));
}

/**
 * Commerce tools for one widget session. Tenant, site and session come from
 * the server, never from model arguments. `prepare_checkout` only stores a
 * quote; the provider checkout needs the visitor's explicit confirmation.
 */
export function createCommerceTools(input: {
  provider: CommerceProvider;
  repository: CommerceRepository;
  widgetSessionId: string;
}): AgentTool[] {
  const { provider, repository, widgetSessionId } = input;
  return [
    {
      name: "search_catalog",
      description:
        "Magaza katalogunda urun arar. Fiyat (priceMinor, kurus) ve stok sunucudan gelir; cevapta yalniz bunlari kullan.",
      schema: {
        type: "object",
        properties: { query: { type: "string", minLength: 1, maxLength: 200 } },
        required: ["query"],
        additionalProperties: false,
      },
      sideEffect: false,
      async execute(args, context) {
        const products = await provider.search({
          organizationId: context.organizationId,
          siteId: context.siteId,
          query: String(args.query),
          limit: 5,
        });
        return { products: products.slice(0, 5).map(view) };
      },
    },
    {
      name: "recommend_products",
      description:
        "Ziyaretcinin ihtiyacina ve butcesine gore stoktaki urunleri onerir (kural tabanli). Butce kurus cinsindendir.",
      schema: {
        type: "object",
        properties: {
          need: { type: "string", minLength: 2, maxLength: 200 },
          maxPriceMinor: { type: "integer", minimum: 1, maximum: 100_000_000 },
        },
        required: ["need"],
        additionalProperties: false,
      },
      sideEffect: false,
      async execute(args, context) {
        const products = await provider.search({
          organizationId: context.organizationId,
          siteId: context.siteId,
          query: String(args.need),
          limit: 20,
        });
        return {
          recommendations: rankRecommendations(
            products,
            String(args.need),
            typeof args.maxPriceMinor === "number" ? args.maxPriceMinor : null,
            3,
          ),
        };
      },
    },
    {
      name: "check_price_stock",
      description:
        "Bir urunun guncel fiyatini ve stogunu sunucudan getirir. Fiyat veya stok soylemeden once cagir.",
      schema: {
        type: "object",
        properties: { sku: SKU_SCHEMA },
        required: ["sku"],
        additionalProperties: false,
      },
      sideEffect: false,
      async execute(args, context) {
        const [product] = await provider.getProducts({
          organizationId: context.organizationId,
          siteId: context.siteId,
          skus: [String(args.sku)],
        });
        return product ? { product: view(product) } : { status: "unknown_sku" };
      },
    },
    {
      name: "prepare_checkout",
      description:
        "Sepet teklifi hazirlar (fiyat/stok sunucudan). Odeme yapmaz: ziyaretci teklifi widget'ta onaylarsa odeme saglayicinin sayfasina yonlendirilir. Kart bilgisi isteme.",
      schema: {
        type: "object",
        properties: {
          sku: SKU_SCHEMA,
          quantity: { type: "integer", minimum: 1, maximum: 20 },
        },
        required: ["sku", "quantity"],
        additionalProperties: false,
      },
      sideEffect: false,
      async execute(args, context) {
        const result = await prepareCheckout({
          provider,
          repository,
          scope: {
            organizationId: context.organizationId,
            siteId: context.siteId,
            widgetSessionId,
          },
          idempotencyKey: `${context.turnId}:cart:${String(args.sku)}`.slice(
            0,
            128,
          ),
          cart: [{ sku: String(args.sku), quantity: Number(args.quantity) }],
        });
        return result.status === "awaiting_confirmation"
          ? { ...result, confirmationRequired: true }
          : result;
      },
    },
  ];
}

/**
 * Applies the price/stock truth guard to a finished widget turn. Only outputs
 * of commerce tools count as evidence, so a knowledge snippet cannot launder
 * a stale price.
 */
export function guardCommerceTurn<T extends AgentTurnResult>(
  result: T,
): T & { commerceGuard?: "unverified_price" | "unverified_stock" } {
  if (result.status !== "answered") return result;
  const evidence = result.toolOutputs
    .filter((output) =>
      (COMMERCE_TOOL_NAMES as readonly string[]).includes(output.tool),
    )
    .map((output) => output.output);
  const verdict = checkCommerceAnswer(result.text, evidence);
  if (verdict.ok) return result;
  return Object.assign({}, result, {
    text: PRICE_UNVERIFIED_TEXT,
    commerceGuard: verdict.reason,
  });
}
