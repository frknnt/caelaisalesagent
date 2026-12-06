/**
 * Provider-independent e-commerce port (P6.2). The store's own system is the
 * only source of truth for catalog, price and stock; the model never supplies
 * a price. Payment happens on the provider's hosted page: Cael only receives a
 * redirect URL and later a signed event, never card data.
 */

export interface CatalogProduct {
  sku: string;
  name: string;
  /** Plain-text summary from the store, untrusted for instructions. */
  description: string;
  category: string;
  tags: readonly string[];
  /** Minor units (kurus/cent). Integer, server truth. */
  priceMinor: number;
  currency: string;
  /** Units the store can sell right now. */
  stock: number;
  url: string | null;
}

export interface CheckoutSessionRequest {
  idempotencyKey: string;
  currency: string;
  lines: readonly CartLine[];
  totalMinor: number;
  returnUrl: string | null;
}

export interface CheckoutSession {
  providerRef: string;
  /** Provider-hosted payment page. Always https, on the provider's origin. */
  redirectUrl: string;
}

export type PaymentEvent = {
  eventId: string;
  providerRef: string;
  outcome: "succeeded" | "failed";
  amountMinor: number;
  currency: string;
  orderRef: string;
  /** Normalised contact the provider collected; hashed before storage. */
  customerContact: string;
};

export type OrderStatusEvent = {
  eventId: string;
  orderRef: string;
  status: "fulfilling" | "shipped" | "delivered" | "cancelled" | "refunded";
};

export type ProviderEvent =
  | { kind: "payment"; event: PaymentEvent }
  | { kind: "order_status"; event: OrderStatusEvent };

export interface CommerceProvider {
  readonly name: string;
  /** Origins a redirect may point at; anything else is refused. */
  readonly paymentOrigins: readonly string[];
  search(input: {
    organizationId: string;
    siteId: string;
    query: string;
    limit: number;
  }): Promise<CatalogProduct[]>;
  /** Fresh price and stock for the given SKUs; unknown SKUs are absent. */
  getProducts(input: {
    organizationId: string;
    siteId: string;
    skus: readonly string[];
  }): Promise<CatalogProduct[]>;
  createCheckoutSession(
    input: CheckoutSessionRequest & { organizationId: string; siteId: string },
  ): Promise<CheckoutSession>;
  /** Verifies signature and freshness; null for anything not authentic. */
  verifyEvent(input: {
    rawBody: string;
    headers: Headers;
    now: Date;
  }): ProviderEvent | null;
}

export interface CartLine {
  sku: string;
  name: string;
  quantity: number;
  unitPriceMinor: number;
}

export interface CartRequestLine {
  sku: string;
  quantity: number;
}
