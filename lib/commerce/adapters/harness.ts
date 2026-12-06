import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import type {
  CatalogProduct,
  CheckoutSession,
  CheckoutSessionRequest,
  CommerceProvider,
  ProviderEvent,
} from "@/lib/commerce/types";

/*
 * Deterministic commerce provider for the local test harness. It is not a
 * shop and moves no money: the registry hands it out only in a harness build
 * running on this machine (lib/commerce/registry.ts). A real provider adapter
 * sits next to it with the same CommerceProvider contract.
 */

/** Harness-only secret; a real provider's secret lives in the vault. */
export const FAKE_COMMERCE_WEBHOOK_SECRET = "fake-commerce-webhook-secret-p62";
export const FAKE_PAYMENT_ORIGIN = "https://pay.fake-commerce.test";
const SIGNATURE_HEADER = "x-fake-commerce-signature";
const TOLERANCE_SECONDS = 300;

export function defaultFakeCatalog(): CatalogProduct[] {
  return [
    {
      sku: "KAHVE-ETIYOPYA",
      name: "Etiyopya filtre kahve 250 g",
      description: "Meyvemsi, hafif kavrum filtre kahve.",
      category: "kahve",
      tags: ["filtre", "hafif", "meyvemsi"],
      priceMinor: 32_950,
      currency: "TRY",
      stock: 12,
      url: "https://shop-a.example/kahve-etiyopya",
    },
    {
      sku: "KAHVE-BREZILYA",
      name: "Brezilya espresso kahve 250 g",
      description: "Cikolatali, koyu kavrum espresso kahvesi.",
      category: "kahve",
      tags: ["espresso", "koyu", "cikolata"],
      priceMinor: 28_500,
      currency: "TRY",
      stock: 3,
      url: "https://shop-a.example/kahve-brezilya",
    },
    {
      sku: "DEMLIK-V60",
      name: "V60 filtre kahve demligi",
      description: "Seramik filtre demlik, filtre kahve icin.",
      category: "ekipman",
      tags: ["filtre", "demlik"],
      priceMinor: 64_900,
      currency: "TRY",
      stock: 0,
      url: "https://shop-a.example/v60",
    },
    {
      sku: "FINCAN-SET",
      name: "Iki kisilik espresso fincan seti",
      description: "Porselen espresso fincan seti.",
      category: "ekipman",
      tags: ["espresso", "fincan"],
      priceMinor: 45_000,
      currency: "TRY",
      stock: 7,
      url: "https://shop-a.example/fincan",
    },
  ];
}

const words = (text: string) =>
  text
    .toLocaleLowerCase("tr")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1);

/**
 * Deterministic provider: catalog in memory, checkout sessions derived from
 * the idempotency key, HMAC-signed events with a timestamp window.
 */
export class FakeCommerceProvider implements CommerceProvider {
  readonly name = "fake";
  readonly paymentOrigins = [FAKE_PAYMENT_ORIGIN];
  readonly checkoutCalls: CheckoutSessionRequest[] = [];
  private readonly catalog: Map<string, CatalogProduct>;
  redirectOverride: string | null = null;

  constructor(products: readonly CatalogProduct[] = defaultFakeCatalog()) {
    this.catalog = new Map(
      products.map((product) => [product.sku, { ...product }]),
    );
  }

  setPrice(sku: string, priceMinor: number) {
    const product = this.catalog.get(sku);
    if (product) product.priceMinor = priceMinor;
  }

  setStock(sku: string, stock: number) {
    const product = this.catalog.get(sku);
    if (product) product.stock = stock;
  }

  async search(input: { query: string; limit: number }) {
    const terms = words(input.query);
    return [...this.catalog.values()]
      .map((product) => {
        const haystack = new Set(
          words(
            `${product.name} ${product.category} ${product.tags.join(" ")} ${product.description}`,
          ),
        );
        return {
          product,
          score: terms.filter((term) => haystack.has(term)).length,
        };
      })
      .filter((entry) => entry.score > 0)
      .sort(
        (left, right) =>
          right.score - left.score ||
          (left.product.sku < right.product.sku ? -1 : 1),
      )
      .slice(0, input.limit)
      .map((entry) => ({ ...entry.product }));
  }

  async getProducts(input: { skus: readonly string[] }) {
    return input.skus
      .map((sku) => this.catalog.get(sku))
      .filter((product): product is CatalogProduct => Boolean(product))
      .map((product) => ({ ...product }));
  }

  async createCheckoutSession(
    input: CheckoutSessionRequest,
  ): Promise<CheckoutSession> {
    this.checkoutCalls.push(input);
    const providerRef = `chk_${createHash("sha256").update(input.idempotencyKey).digest("hex").slice(0, 20)}`;
    return {
      providerRef,
      redirectUrl:
        this.redirectOverride ??
        `${FAKE_PAYMENT_ORIGIN}/checkout/${providerRef}`,
    };
  }

  /** Builds a signed event, as the provider's servers would send it. */
  static sign(
    event: ProviderEvent,
    timestamp: number,
    secret = FAKE_COMMERCE_WEBHOOK_SECRET,
  ) {
    const body = JSON.stringify(event);
    const signature = createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex");
    return {
      body,
      headers: { [SIGNATURE_HEADER]: `t=${timestamp},v1=${signature}` },
    };
  }

  verifyEvent(input: { rawBody: string; headers: Headers; now: Date }) {
    const header = input.headers.get(SIGNATURE_HEADER) ?? "";
    const match = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header);
    if (!match) return null;
    const timestamp = Number(match[1]);
    if (Math.abs(input.now.getTime() / 1000 - timestamp) > TOLERANCE_SECONDS)
      return null;
    const expected = createHmac("sha256", FAKE_COMMERCE_WEBHOOK_SECRET)
      .update(`${timestamp}.${input.rawBody}`)
      .digest();
    const given = Buffer.from(match[2]!, "hex");
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return null;
    return parseProviderEvent(input.rawBody);
  }
}

function parseProviderEvent(rawBody: string): ProviderEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const record = value as { kind?: unknown; event?: Record<string, unknown> };
  const event = record?.event;
  if (!event || typeof event !== "object") return null;
  const text = (key: string, pattern: RegExp) =>
    typeof event[key] === "string" && pattern.test(event[key] as string);
  const ref = /^[A-Za-z0-9_-]{3,128}$/;
  if (record.kind === "payment") {
    if (
      !text("eventId", ref) ||
      !text("providerRef", ref) ||
      !text("orderRef", /^[A-Za-z0-9_-]{3,64}$/) ||
      !text("currency", /^[A-Z]{3}$/) ||
      !text("customerContact", /^.{3,254}$/) ||
      !(event.outcome === "succeeded" || event.outcome === "failed") ||
      !Number.isSafeInteger(event.amountMinor) ||
      (event.amountMinor as number) < 0
    )
      return null;
    return {
      kind: "payment",
      event: event as ProviderEvent["event"],
    } as ProviderEvent;
  }
  if (record.kind === "order_status") {
    if (
      !text("eventId", ref) ||
      !text("orderRef", /^[A-Za-z0-9_-]{3,64}$/) ||
      !["fulfilling", "shipped", "delivered", "cancelled", "refunded"].includes(
        event.status as string,
      )
    )
      return null;
    return {
      kind: "order_status",
      event: event as ProviderEvent["event"],
    } as ProviderEvent;
  }
  return null;
}
