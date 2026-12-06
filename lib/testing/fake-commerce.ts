import type {
  CommerceRepository,
  OrderStatusView,
  PaymentApplied,
  StoredCheckout,
} from "@/lib/commerce/repository";

export {
  defaultFakeCatalog,
  FAKE_COMMERCE_WEBHOOK_SECRET,
  FAKE_PAYMENT_ORIGIN,
  FakeCommerceProvider,
} from "@/lib/commerce/adapters/harness";

interface MemoryCheckout extends StoredCheckout {
  organizationId: string;
  siteId: string;
  widgetSessionId: string;
  providerRef: string | null;
}

/**
 * In-memory repository that mirrors the P6.2 RPC rules (see the migration):
 * session-bound confirmation, quote hash, https redirect, event idempotency,
 * amount check, verified identity bound to the session and tenant.
 */
export class MemoryCommerceRepository implements CommerceRepository {
  readonly checkouts = new Map<string, MemoryCheckout>();
  readonly events = new Map<string, PaymentApplied>();
  readonly orders: {
    organizationId: string;
    siteId: string;
    provider: string;
    orderRef: string;
    contactHash: string;
    status: string;
    totalMinor: number;
    currency: string;
  }[] = [];
  readonly challenges = new Map<
    string,
    {
      organizationId: string;
      siteId: string;
      widgetSessionId: string;
      contactHash: string;
      codeHash: string;
      attempts: number;
      verified: boolean;
    }
  >();
  private sequence = 0;
  expired = false;

  private id(prefix: string) {
    this.sequence += 1;
    return `${prefix}-${String(this.sequence).padStart(4, "0")}`;
  }

  async createCheckout(
    input: Parameters<CommerceRepository["createCheckout"]>[0],
  ) {
    const existing = [...this.checkouts.values()].find(
      (checkout) =>
        checkout.organizationId === input.organizationId &&
        checkout.idempotencyKey === input.idempotencyKey,
    );
    if (existing) {
      if (existing.quoteHash !== input.quoteHash)
        throw new Error("commerce_idempotency_conflict");
      return existing.id;
    }
    const id = this.id("checkout");
    this.checkouts.set(id, {
      id,
      organizationId: input.organizationId,
      siteId: input.siteId,
      widgetSessionId: input.widgetSessionId,
      provider: input.provider,
      status: "awaiting_confirmation",
      currency: input.currency,
      lines: [...input.lines],
      totalMinor: input.lines.reduce(
        (sum, line) => sum + line.quantity * line.unitPriceMinor,
        0,
      ),
      quoteHash: input.quoteHash,
      idempotencyKey: input.idempotencyKey,
      redirectUrl: null,
      providerRef: null,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    });
    return id;
  }

  async getCheckout(input: Parameters<CommerceRepository["getCheckout"]>[0]) {
    const checkout = this.checkouts.get(input.checkoutId);
    if (
      !checkout ||
      checkout.organizationId !== input.organizationId ||
      checkout.widgetSessionId !== input.widgetSessionId
    )
      return null;
    return { ...checkout };
  }

  async confirmCheckout(
    input: Parameters<CommerceRepository["confirmCheckout"]>[0],
  ) {
    const checkout = this.checkouts.get(input.checkoutId);
    if (
      !checkout ||
      checkout.organizationId !== input.organizationId ||
      checkout.widgetSessionId !== input.widgetSessionId
    )
      return { status: "not_found" as const };
    if (
      checkout.status === "redirected" &&
      checkout.providerRef === input.providerRef
    )
      return {
        status: "redirect" as const,
        redirectUrl: checkout.redirectUrl!,
      };
    if (checkout.status !== "awaiting_confirmation")
      return { status: "not_confirmable" as const };
    if (this.expired) return { status: "expired" as const };
    if (checkout.quoteHash !== input.quoteHash)
      return { status: "quote_changed" as const };
    if (!/^https:\/\/\S+$/.test(input.redirectUrl))
      return { status: "redirect_invalid" as const };
    checkout.status = "redirected";
    checkout.providerRef = input.providerRef;
    checkout.redirectUrl = input.redirectUrl;
    return { status: "redirect" as const, redirectUrl: input.redirectUrl };
  }

  async applyPaymentEvent(
    input: Parameters<CommerceRepository["applyPaymentEvent"]>[0],
  ) {
    const key = `${input.provider}:${input.eventId}`;
    const seen = this.events.get(key);
    if (seen) return seen;
    const checkout = [...this.checkouts.values()].find(
      (entry) =>
        entry.provider === input.provider &&
        entry.providerRef === input.providerRef,
    );
    if (!checkout) return "unknown_checkout";
    let applied: PaymentApplied;
    if (checkout.status !== "redirected") applied = "ignored";
    else if (input.outcome === "failed") {
      applied = "failed";
      checkout.status = "failed";
    } else if (
      input.amountMinor === checkout.totalMinor &&
      input.currency === checkout.currency
    ) {
      applied = "paid";
      checkout.status = "paid";
      this.orders.push({
        organizationId: checkout.organizationId,
        siteId: checkout.siteId,
        provider: input.provider,
        orderRef: input.orderRef,
        contactHash: input.customerContactHash,
        status: "paid",
        totalMinor: checkout.totalMinor,
        currency: checkout.currency,
      });
    } else {
      applied = "amount_mismatch";
      checkout.status = "review";
    }
    this.events.set(key, applied);
    return applied;
  }

  async updateOrderStatus(
    input: Parameters<CommerceRepository["updateOrderStatus"]>[0],
  ) {
    const order = this.orders.find(
      (entry) =>
        entry.organizationId === input.organizationId &&
        entry.provider === input.provider &&
        entry.orderRef === input.orderRef,
    );
    if (!order) return false;
    order.status = input.status;
    return true;
  }

  async startIdentityChallenge(
    input: Parameters<CommerceRepository["startIdentityChallenge"]>[0],
  ) {
    const recent = [...this.challenges.values()].filter(
      (challenge) => challenge.widgetSessionId === input.widgetSessionId,
    ).length;
    if (recent >= 3) return { rateLimited: true as const };
    const challengeId = this.id("challenge");
    this.challenges.set(challengeId, {
      ...input,
      attempts: 0,
      verified: false,
    });
    return { challengeId };
  }

  async verifyIdentityChallenge(
    input: Parameters<CommerceRepository["verifyIdentityChallenge"]>[0],
  ) {
    const challenge = this.challenges.get(input.challengeId);
    if (
      !challenge ||
      challenge.organizationId !== input.organizationId ||
      challenge.widgetSessionId !== input.widgetSessionId ||
      challenge.attempts >= 5
    )
      return false;
    if (challenge.verified) return true;
    challenge.attempts += 1;
    challenge.verified = challenge.codeHash === input.codeHash;
    return challenge.verified;
  }

  async verifiedOrderStatus(
    input: Parameters<CommerceRepository["verifiedOrderStatus"]>[0],
  ): Promise<OrderStatusView | null> {
    const challenge = this.challenges.get(input.challengeId);
    if (
      !challenge?.verified ||
      challenge.organizationId !== input.organizationId ||
      challenge.widgetSessionId !== input.widgetSessionId
    )
      return null;
    const order = this.orders.find(
      (entry) =>
        entry.organizationId === challenge.organizationId &&
        entry.siteId === challenge.siteId &&
        entry.contactHash === challenge.contactHash &&
        entry.orderRef === input.orderRef,
    );
    return order
      ? {
          orderRef: order.orderRef,
          status: order.status,
          totalMinor: order.totalMinor,
          currency: order.currency,
          updatedAt: "2026-12-06T00:00:00.000Z",
        }
      : null;
  }
}

/** Identity channel that keeps the last code per contact (tests only). */
export function createMemoryIdentityChannel() {
  const sent: { contact: string; code: string }[] = [];
  return {
    sent,
    channel: {
      async sendCode(input: { contact: string; code: string }) {
        sent.push({ contact: input.contact, code: input.code });
      },
    },
  };
}
