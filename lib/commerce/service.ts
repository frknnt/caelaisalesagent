import { createHash, randomInt } from "node:crypto";

import { quoteCart, type QuoteProblem } from "./quote";
import type {
  CommerceRepository,
  OrderStatusView,
  PaymentApplied,
} from "./repository";
import type { CartLine, CommerceProvider } from "./types";

export interface CommerceScope {
  organizationId: string;
  siteId: string;
  widgetSessionId: string;
}

/** Sends a one-time code to the contact (e-mail or SMS provider port). */
export interface IdentityChannel {
  sendCode(input: {
    organizationId: string;
    siteId: string;
    contact: string;
    code: string;
  }): Promise<void>;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export function normaliseContact(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (EMAIL.test(value)) return value;
  const digits = value.replace(/[\s().-]/g, "");
  if (/^\+?\d{10,15}$/.test(digits)) return digits.replace(/^\+/, "");
  return null;
}

/** Tenant-scoped, so the same contact cannot be matched across tenants. */
export function contactHash(organizationId: string, contact: string) {
  return createHash("sha256")
    .update(`cael-commerce-contact:v1:${organizationId}:${contact}`)
    .digest("hex");
}

export function codeHash(widgetSessionId: string, code: string) {
  return createHash("sha256")
    .update(`cael-commerce-otp:v1:${widgetSessionId}:${code}`)
    .digest("hex");
}

export type PrepareResult =
  | {
      status: "awaiting_confirmation";
      checkoutId: string;
      currency: string;
      lines: CartLine[];
      totalMinor: number;
      quoteHash: string;
    }
  | { status: "unavailable"; problems: QuoteProblem[] };

/**
 * Stores a server quote. Nothing leaves Cael: no provider checkout is created
 * until the visitor confirms this exact quote (`confirmCheckout`).
 */
export async function prepareCheckout(input: {
  provider: CommerceProvider;
  repository: CommerceRepository;
  scope: CommerceScope;
  idempotencyKey: string;
  cart: readonly { sku: string; quantity: number }[];
}): Promise<PrepareResult> {
  const quote = await quoteCart(input.provider, input.scope, input.cart);
  if (!quote.ok) return { status: "unavailable", problems: quote.problems };
  const checkoutId = await input.repository.createCheckout({
    ...input.scope,
    provider: input.provider.name,
    idempotencyKey: input.idempotencyKey,
    currency: quote.currency,
    lines: quote.lines,
    quoteHash: quote.quoteHash,
  });
  return {
    status: "awaiting_confirmation",
    checkoutId,
    currency: quote.currency,
    lines: quote.lines,
    totalMinor: quote.totalMinor,
    quoteHash: quote.quoteHash,
  };
}

export type ConfirmResult =
  | { status: "redirect"; redirectUrl: string }
  | {
      status: "price_changed";
      quote: { currency: string; totalMinor: number; quoteHash: string };
    }
  | { status: "stock_changed"; problems: QuoteProblem[] }
  | {
      status:
        | "not_found"
        | "not_confirmable"
        | "expired"
        | "quote_changed"
        | "redirect_invalid";
    };

function allowedRedirect(url: string, origins: readonly string[]) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && origins.includes(parsed.origin);
  } catch {
    return false;
  }
}

/**
 * The visitor pressed "confirm" on the quote it was shown (`quoteHash`). The
 * server re-quotes from the provider; any price or stock change needs a new
 * confirmation. Only then a provider checkout is created, once per key.
 */
export async function confirmCheckout(input: {
  provider: CommerceProvider;
  repository: CommerceRepository;
  scope: CommerceScope;
  checkoutId: string;
  quoteHash: string;
  returnUrl: string | null;
}): Promise<ConfirmResult> {
  const stored = await input.repository.getCheckout({
    organizationId: input.scope.organizationId,
    checkoutId: input.checkoutId,
    widgetSessionId: input.scope.widgetSessionId,
  });
  if (!stored || stored.provider !== input.provider.name)
    return { status: "not_found" };
  if (stored.status === "redirected" && stored.redirectUrl)
    return { status: "redirect", redirectUrl: stored.redirectUrl };
  if (stored.status !== "awaiting_confirmation")
    return { status: "not_confirmable" };
  if (stored.quoteHash !== input.quoteHash) return { status: "quote_changed" };
  const fresh = await quoteCart(
    input.provider,
    input.scope,
    stored.lines.map((line) => ({ sku: line.sku, quantity: line.quantity })),
  );
  if (!fresh.ok) return { status: "stock_changed", problems: fresh.problems };
  if (fresh.quoteHash !== stored.quoteHash)
    return {
      status: "price_changed",
      quote: {
        currency: fresh.currency,
        totalMinor: fresh.totalMinor,
        quoteHash: fresh.quoteHash,
      },
    };
  const session = await input.provider.createCheckoutSession({
    organizationId: input.scope.organizationId,
    siteId: input.scope.siteId,
    idempotencyKey: stored.idempotencyKey,
    currency: stored.currency,
    lines: stored.lines,
    totalMinor: stored.totalMinor,
    returnUrl: input.returnUrl,
  });
  if (!allowedRedirect(session.redirectUrl, input.provider.paymentOrigins))
    return { status: "redirect_invalid" };
  return input.repository.confirmCheckout({
    organizationId: input.scope.organizationId,
    checkoutId: stored.id,
    widgetSessionId: input.scope.widgetSessionId,
    quoteHash: stored.quoteHash,
    providerRef: session.providerRef,
    redirectUrl: session.redirectUrl,
  });
}

export type ProviderEventResult =
  | { status: "rejected" }
  | { status: "payment"; applied: PaymentApplied }
  | { status: "order_status"; updated: boolean };

/** Signed provider events are the only way a checkout becomes paid. */
export async function handleProviderEvent(input: {
  provider: CommerceProvider;
  repository: CommerceRepository;
  organizationId: string;
  rawBody: string;
  headers: Headers;
  now: Date;
}): Promise<ProviderEventResult> {
  const verified = input.provider.verifyEvent({
    rawBody: input.rawBody,
    headers: input.headers,
    now: input.now,
  });
  if (!verified) return { status: "rejected" };
  if (verified.kind === "payment") {
    const contact = normaliseContact(verified.event.customerContact);
    if (!contact) return { status: "rejected" };
    const applied = await input.repository.applyPaymentEvent({
      provider: input.provider.name,
      eventId: verified.event.eventId,
      providerRef: verified.event.providerRef,
      outcome: verified.event.outcome,
      amountMinor: verified.event.amountMinor,
      currency: verified.event.currency,
      orderRef: verified.event.orderRef,
      customerContactHash: contactHash(input.organizationId, contact),
    });
    return { status: "payment", applied };
  }
  const updated = await input.repository.updateOrderStatus({
    organizationId: input.organizationId,
    provider: input.provider.name,
    orderRef: verified.event.orderRef,
    status: verified.event.status,
  });
  return { status: "order_status", updated };
}

/**
 * Starts an order lookup. The answer never says whether the contact has
 * orders; the code goes to the contact itself, not to the requester.
 */
export async function startIdentityVerification(input: {
  repository: CommerceRepository;
  channel: IdentityChannel;
  scope: CommerceScope;
  contact: string;
  generateCode?: () => string;
}): Promise<
  | { status: "sent"; challengeId: string }
  | { status: "invalid_contact" | "rate_limited" }
> {
  const contact = normaliseContact(input.contact);
  if (!contact) return { status: "invalid_contact" };
  const code =
    input.generateCode?.() ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
  const started = await input.repository.startIdentityChallenge({
    ...input.scope,
    contactHash: contactHash(input.scope.organizationId, contact),
    codeHash: codeHash(input.scope.widgetSessionId, code),
  });
  if ("rateLimited" in started) return { status: "rate_limited" };
  await input.channel.sendCode({
    organizationId: input.scope.organizationId,
    siteId: input.scope.siteId,
    contact,
    code,
  });
  return { status: "sent", challengeId: started.challengeId };
}

export async function verifyIdentity(input: {
  repository: CommerceRepository;
  scope: CommerceScope;
  challengeId: string;
  code: string;
}): Promise<boolean> {
  if (!/^\d{6}$/.test(input.code)) return false;
  return input.repository.verifyIdentityChallenge({
    organizationId: input.scope.organizationId,
    challengeId: input.challengeId,
    widgetSessionId: input.scope.widgetSessionId,
    codeHash: codeHash(input.scope.widgetSessionId, input.code),
  });
}

export async function lookupOrderStatus(input: {
  repository: CommerceRepository;
  scope: CommerceScope;
  challengeId: string;
  orderRef: string;
}): Promise<OrderStatusView | null> {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(input.orderRef)) return null;
  return input.repository.verifiedOrderStatus({
    organizationId: input.scope.organizationId,
    widgetSessionId: input.scope.widgetSessionId,
    challengeId: input.challengeId,
    orderRef: input.orderRef,
  });
}
