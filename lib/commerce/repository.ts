import type { CartLine } from "./types";

export interface StoredCheckout {
  id: string;
  provider: string;
  status: "awaiting_confirmation" | "redirected" | "paid" | "failed" | "review";
  currency: string;
  lines: CartLine[];
  totalMinor: number;
  quoteHash: string;
  idempotencyKey: string;
  redirectUrl: string | null;
  expiresAt: string;
}

export type ConfirmOutcome =
  | { status: "redirect"; redirectUrl: string }
  | {
      status:
        | "not_found"
        | "not_confirmable"
        | "expired"
        | "quote_changed"
        | "redirect_invalid";
    };

export type PaymentApplied =
  "paid" | "failed" | "amount_mismatch" | "ignored" | "unknown_checkout";

export interface OrderStatusView {
  orderRef: string;
  status: string;
  totalMinor: number;
  currency: string;
  updatedAt: string;
}

/**
 * Persistence for commerce actions. The Supabase implementation calls the
 * P6.2 service-role RPCs, which re-check every rule; the in-memory one in
 * `lib/testing/fake-commerce.ts` (MemoryCommerceRepository) mirrors them for unit tests.
 */
export interface CommerceRepository {
  createCheckout(input: {
    organizationId: string;
    siteId: string;
    widgetSessionId: string;
    provider: string;
    idempotencyKey: string;
    currency: string;
    lines: readonly CartLine[];
    quoteHash: string;
  }): Promise<string>;
  getCheckout(input: {
    organizationId: string;
    checkoutId: string;
    widgetSessionId: string;
  }): Promise<StoredCheckout | null>;
  confirmCheckout(input: {
    organizationId: string;
    checkoutId: string;
    widgetSessionId: string;
    quoteHash: string;
    providerRef: string;
    redirectUrl: string;
  }): Promise<ConfirmOutcome>;
  applyPaymentEvent(input: {
    provider: string;
    eventId: string;
    providerRef: string;
    outcome: "succeeded" | "failed";
    amountMinor: number;
    currency: string;
    orderRef: string;
    customerContactHash: string;
  }): Promise<PaymentApplied>;
  updateOrderStatus(input: {
    organizationId: string;
    provider: string;
    orderRef: string;
    status: string;
  }): Promise<boolean>;
  startIdentityChallenge(input: {
    organizationId: string;
    siteId: string;
    widgetSessionId: string;
    contactHash: string;
    codeHash: string;
  }): Promise<{ challengeId: string } | { rateLimited: true }>;
  verifyIdentityChallenge(input: {
    organizationId: string;
    challengeId: string;
    widgetSessionId: string;
    codeHash: string;
  }): Promise<boolean>;
  verifiedOrderStatus(input: {
    organizationId: string;
    widgetSessionId: string;
    challengeId: string;
    orderRef: string;
  }): Promise<OrderStatusView | null>;
}
