import { describe, expect, it } from "vitest";

import { createMemoryBudgetLedger } from "@/lib/agent/budget";
import { runAgentTurn, type AgentTurnInput } from "@/lib/agent/loop";
import { ToolRegistry } from "@/lib/agent/tools";
import {
  amountCandidates,
  checkCommerceAnswer,
  PRICE_UNVERIFIED_TEXT,
} from "@/lib/commerce/price-guard";
import { formatMinor, normaliseCart, quoteCart } from "@/lib/commerce/quote";
import {
  confirmCheckout,
  contactHash,
  handleProviderEvent,
  lookupOrderStatus,
  prepareCheckout,
  startIdentityVerification,
  verifyIdentity,
} from "@/lib/commerce/service";
import {
  createCommerceTools,
  guardCommerceTurn,
  rankRecommendations,
} from "@/lib/commerce/tools";
import { createMemoryIdempotencyStore } from "@/lib/connectors/idempotency";
import type { LlmConfig } from "@/lib/llm/config";
import { CircuitBreaker } from "@/lib/llm/resilience";
import {
  createMemoryIdentityChannel,
  defaultFakeCatalog,
  FAKE_COMMERCE_WEBHOOK_SECRET,
  FakeCommerceProvider,
  MemoryCommerceRepository,
} from "@/lib/testing/fake-commerce";
import { FakeLlm, type FakeLlmStep } from "@/lib/testing/fake-llm";
import { fakePricing, fixtureContext } from "@/lib/testing/fixtures";
import {
  createMemoryLogger,
  createMemoryMetricsSink,
} from "@/lib/testing/memory-sinks";

const scope = {
  organizationId: "a0000000-0000-4000-8000-000000000001",
  siteId: "a0000000-0000-4000-8000-000000000101",
  widgetSessionId: "e6200000-0000-4000-8000-000000000b01",
};
const otherSession = {
  ...scope,
  widgetSessionId: "e6200000-0000-4000-8000-000000000b02",
};
const now = new Date("2026-12-06T12:00:00Z");
const seconds = Math.floor(now.getTime() / 1000);

function fixtures() {
  return {
    provider: new FakeCommerceProvider(),
    repository: new MemoryCommerceRepository(),
  };
}

async function prepared(
  context: ReturnType<typeof fixtures>,
  cart = [{ sku: "KAHVE-ETIYOPYA", quantity: 2 }],
) {
  const result = await prepareCheckout({
    ...context,
    scope,
    idempotencyKey: "turn-0001:cart",
    cart,
  });
  if (result.status !== "awaiting_confirmation") throw new Error("quote");
  return result;
}

function signed(event: object, timestamp = seconds) {
  const { body, headers } = FakeCommerceProvider.sign(
    event as never,
    timestamp,
  );
  return { rawBody: body, headers: new Headers(headers) };
}

describe("commerce: price and stock come only from the server", () => {
  it("quotes from the provider and ignores anything but SKU and quantity", async () => {
    const { provider } = fixtures();
    const quote = await quoteCart(provider, scope, [
      { sku: "KAHVE-ETIYOPYA", quantity: 1 },
      { sku: "KAHVE-ETIYOPYA", quantity: 1, unitPriceMinor: 1 } as never,
    ]);
    expect(quote).toMatchObject({
      ok: true,
      currency: "TRY",
      totalMinor: 65_900,
      lines: [{ sku: "KAHVE-ETIYOPYA", quantity: 2, unitPriceMinor: 32_950 }],
    });
    expect(formatMinor(65_900, "TRY")).toBe("659,00 TRY");
    expect(normaliseCart([{ sku: "X", quantity: 21 }])).toBeNull();
    expect(normaliseCart([{ sku: "<script>", quantity: 1 }])).toBeNull();
  });

  it("refuses out-of-stock and unknown products instead of guessing", async () => {
    const { provider } = fixtures();
    expect(
      await quoteCart(provider, scope, [
        { sku: "DEMLIK-V60", quantity: 1 },
        { sku: "KAHVE-BREZILYA", quantity: 4 },
        { sku: "YOK-BOYLE", quantity: 1 },
      ]),
    ).toEqual({
      ok: false,
      problems: [
        { code: "out_of_stock", sku: "DEMLIK-V60", available: 0 },
        { code: "out_of_stock", sku: "KAHVE-BREZILYA", available: 3 },
        { code: "unknown_sku", sku: "YOK-BOYLE" },
      ],
    });
  });

  it("guard rejects an invented or stale price and an unbacked stock claim", () => {
    const evidence = [{ product: { priceMinor: 32_950, stock: 12 } }];
    expect(
      checkCommerceAnswer("Fiyati 329,50 TL ve stokta.", evidence),
    ).toEqual({ ok: true });
    expect(checkCommerceAnswer("Fiyati ₺329.50.", evidence)).toEqual({
      ok: true,
    });
    expect(checkCommerceAnswer("Fiyati 299 TL.", evidence)).toEqual({
      ok: false,
      reason: "unverified_price",
    });
    expect(checkCommerceAnswer("Toplam 1.250,00 TL olur.", evidence)).toEqual({
      ok: false,
      reason: "unverified_price",
    });
    expect(checkCommerceAnswer("Bu urun stokta var.", [])).toEqual({
      ok: false,
      reason: "unverified_stock",
    });
    expect(checkCommerceAnswer("Size yardimci olabilirim.", [])).toEqual({
      ok: true,
    });
    expect(amountCandidates("1.250,00")).toEqual([125_000]);
    expect(amountCandidates("129")).toEqual([12_900]);
  });

  it("recommends only in-stock products within budget, deterministically", () => {
    const ranked = rankRecommendations(
      defaultFakeCatalog(),
      "filtre kahve",
      40_000,
      3,
    );
    expect(ranked.map((item) => item.sku)).toEqual([
      "KAHVE-ETIYOPYA",
      "KAHVE-BREZILYA",
    ]);
    expect(ranked.some((item) => item.sku === "DEMLIK-V60")).toBe(false);
    expect(ranked[0]).toMatchObject({ priceMinor: 32_950, inStock: true });
  });
});

const llmConfig: LlmConfig = {
  provider: "fake",
  model: "fake-model-1",
  timeoutMs: 1_000,
  maxAttempts: 1,
  perCallMaxCostMicros: 10_000,
  dailyBudgetMicros: 1_000_000,
  emergencyStop: false,
  pricing: fakePricing,
};

function agentTurn(steps: readonly FakeLlmStep[], context = fixtures()) {
  const tools = new ToolRegistry(
    createCommerceTools({ ...context, widgetSessionId: scope.widgetSessionId }),
  );
  const input: AgentTurnInput = {
    port: new FakeLlm(steps),
    config: llmConfig,
    breaker: new CircuitBreaker(),
    budget: createMemoryBudgetLedger().ledger,
    tools,
    idempotency: createMemoryIdempotencyStore(),
    metrics: createMemoryMetricsSink().sink,
    logger: createMemoryLogger().logger,
    context: fixtureContext,
    turn: {
      organizationId: scope.organizationId,
      siteId: scope.siteId,
      turnId: "turn-0001",
      agentName: "Cael",
      siteName: "Kahve Dukkani",
    },
    history: [{ role: "user", content: "Etiyopya kahve kac para?" }],
    summary: null,
    sideEffectPolicy: "dry_run",
    sleep: async () => {},
  };
  return { input, context };
}

describe("commerce: agent tools", () => {
  it("lets a tool-backed price through", async () => {
    const { input } = agentTurn([
      {
        kind: "tool_call",
        calls: [
          {
            id: "1",
            name: "check_price_stock",
            arguments: { sku: "KAHVE-ETIYOPYA" },
          },
        ],
      },
      { kind: "answer", text: "Etiyopya kahve 329,50 TL, stokta 12 adet var." },
    ]);
    const result = guardCommerceTurn(await runAgentTurn(input));
    expect(result.status).toBe("answered");
    expect(result.text).toBe("Etiyopya kahve 329,50 TL, stokta 12 adet var.");
  });

  it("replaces a hallucinated price even when a tool was called", async () => {
    const { input } = agentTurn([
      {
        kind: "tool_call",
        calls: [
          {
            id: "1",
            name: "check_price_stock",
            arguments: { sku: "KAHVE-ETIYOPYA" },
          },
        ],
      },
      { kind: "answer", text: "Bugun size ozel 249 TL!" },
    ]);
    const result = guardCommerceTurn(await runAgentTurn(input));
    expect(result.text).toBe(PRICE_UNVERIFIED_TEXT);
    expect(result).toMatchObject({ commerceGuard: "unverified_price" });
  });

  it("rejects a model-supplied price argument at the schema", async () => {
    const { input, context } = agentTurn([
      {
        kind: "tool_call",
        calls: [
          {
            id: "1",
            name: "prepare_checkout",
            arguments: {
              sku: "KAHVE-ETIYOPYA",
              quantity: 1,
              unitPriceMinor: 1,
            },
          },
        ],
      },
      { kind: "answer", text: "Tamam." },
    ]);
    await runAgentTurn(input);
    expect(context.repository.checkouts.size).toBe(0);
  });

  it("prepare_checkout stores a server quote but creates nothing at the provider", async () => {
    const { input, context } = agentTurn([
      {
        kind: "tool_call",
        calls: [
          {
            id: "1",
            name: "prepare_checkout",
            arguments: { sku: "KAHVE-ETIYOPYA", quantity: 2 },
          },
        ],
      },
      {
        kind: "answer",
        text: "Sepetiniz hazir, toplam 659,00 TL. Onaylarsaniz odeme sayfasina yonlendirileceksiniz.",
      },
    ]);
    const result = guardCommerceTurn(await runAgentTurn(input));
    expect(result.text).toContain("659,00 TL");
    expect(context.repository.checkouts.size).toBe(1);
    expect([...context.repository.checkouts.values()][0]).toMatchObject({
      status: "awaiting_confirmation",
      totalMinor: 65_900,
    });
    expect(context.provider.checkoutCalls).toHaveLength(0);
  });
});

describe("commerce: payment side effects", () => {
  it("creates the provider checkout only on visitor confirmation, once", async () => {
    const context = fixtures();
    const quote = await prepared(context);
    expect(context.provider.checkoutCalls).toHaveLength(0);
    const first = await confirmCheckout({
      ...context,
      scope,
      checkoutId: quote.checkoutId,
      quoteHash: quote.quoteHash,
      returnUrl: null,
    });
    expect(first).toMatchObject({ status: "redirect" });
    if (first.status !== "redirect") throw new Error("redirect");
    expect(
      first.redirectUrl.startsWith("https://pay.fake-commerce.test/"),
    ).toBe(true);
    const again = await confirmCheckout({
      ...context,
      scope,
      checkoutId: quote.checkoutId,
      quoteHash: quote.quoteHash,
      returnUrl: null,
    });
    expect(again).toEqual(first);
    expect(context.provider.checkoutCalls).toHaveLength(1);
    // No card data ever: the provider only sees SKUs, prices and a key.
    expect(Object.keys(context.provider.checkoutCalls[0]!).sort()).toEqual([
      "currency",
      "idempotencyKey",
      "lines",
      "organizationId",
      "returnUrl",
      "siteId",
      "totalMinor",
    ]);
  });

  it("asks again when price or stock changed after the visitor saw the quote", async () => {
    const context = fixtures();
    const quote = await prepared(context);
    context.provider.setPrice("KAHVE-ETIYOPYA", 34_950);
    expect(
      await confirmCheckout({
        ...context,
        scope,
        checkoutId: quote.checkoutId,
        quoteHash: quote.quoteHash,
        returnUrl: null,
      }),
    ).toMatchObject({ status: "price_changed", quote: { totalMinor: 69_900 } });
    context.provider.setPrice("KAHVE-ETIYOPYA", 32_950);
    context.provider.setStock("KAHVE-ETIYOPYA", 1);
    expect(
      await confirmCheckout({
        ...context,
        scope,
        checkoutId: quote.checkoutId,
        quoteHash: quote.quoteHash,
        returnUrl: null,
      }),
    ).toMatchObject({ status: "stock_changed" });
    expect(context.provider.checkoutCalls).toHaveLength(0);
  });

  it("refuses a confirmation for a quote the visitor did not see, or from another session", async () => {
    const context = fixtures();
    const quote = await prepared(context);
    expect(
      await confirmCheckout({
        ...context,
        scope,
        checkoutId: quote.checkoutId,
        quoteHash: "0".repeat(64),
        returnUrl: null,
      }),
    ).toEqual({ status: "quote_changed" });
    expect(
      await confirmCheckout({
        ...context,
        scope: otherSession,
        checkoutId: quote.checkoutId,
        quoteHash: quote.quoteHash,
        returnUrl: null,
      }),
    ).toEqual({ status: "not_found" });
    context.provider.redirectOverride = "https://evil.example/pay";
    expect(
      await confirmCheckout({
        ...context,
        scope,
        checkoutId: quote.checkoutId,
        quoteHash: quote.quoteHash,
        returnUrl: null,
      }),
    ).toEqual({ status: "redirect_invalid" });
    expect(context.repository.checkouts.get(quote.checkoutId)!.status).toBe(
      "awaiting_confirmation",
    );
  });

  it("marks paid only from a signed, fresh, matching provider event, once", async () => {
    const context = fixtures();
    const quote = await prepared(context);
    const confirmed = await confirmCheckout({
      ...context,
      scope,
      checkoutId: quote.checkoutId,
      quoteHash: quote.quoteHash,
      returnUrl: null,
    });
    if (confirmed.status !== "redirect") throw new Error("redirect");
    const providerRef = context.provider.checkoutCalls.length
      ? confirmed.redirectUrl.split("/").at(-1)!
      : "";
    const event = {
      kind: "payment",
      event: {
        eventId: "evt_0001",
        providerRef,
        outcome: "succeeded",
        amountMinor: 65_900,
        currency: "TRY",
        orderRef: "ORD-1001",
        customerContact: "Ayse@Example.com",
      },
    };
    const forged = FakeCommerceProvider.sign(
      event as never,
      seconds,
      "wrong-secret",
    );
    expect(
      await handleProviderEvent({
        ...context,
        organizationId: scope.organizationId,
        rawBody: forged.body,
        headers: new Headers(forged.headers),
        now,
      }),
    ).toEqual({ status: "rejected" });
    expect(
      await handleProviderEvent({
        ...context,
        organizationId: scope.organizationId,
        ...signed(event, seconds - 3_600),
        now,
      }),
    ).toEqual({ status: "rejected" });
    const tampered = signed(event);
    expect(
      await handleProviderEvent({
        ...context,
        organizationId: scope.organizationId,
        rawBody: tampered.rawBody.replace("65900", "100"),
        headers: tampered.headers,
        now,
      }),
    ).toEqual({ status: "rejected" });
    expect(context.repository.orders).toHaveLength(0);

    expect(
      await handleProviderEvent({
        ...context,
        organizationId: scope.organizationId,
        ...signed(event),
        now,
      }),
    ).toEqual({ status: "payment", applied: "paid" });
    expect(
      await handleProviderEvent({
        ...context,
        organizationId: scope.organizationId,
        ...signed(event),
        now,
      }),
    ).toEqual({ status: "payment", applied: "paid" });
    expect(context.repository.orders).toHaveLength(1);
    expect(context.repository.orders[0]!.contactHash).toBe(
      contactHash(scope.organizationId, "ayse@example.com"),
    );
    expect(FAKE_COMMERCE_WEBHOOK_SECRET).not.toContain("live");
  });

  it("sends a wrong amount to review without an order", async () => {
    const context = fixtures();
    const quote = await prepared(context);
    const confirmed = await confirmCheckout({
      ...context,
      scope,
      checkoutId: quote.checkoutId,
      quoteHash: quote.quoteHash,
      returnUrl: null,
    });
    if (confirmed.status !== "redirect") throw new Error("redirect");
    const result = await handleProviderEvent({
      ...context,
      organizationId: scope.organizationId,
      ...signed({
        kind: "payment",
        event: {
          eventId: "evt_0002",
          providerRef: confirmed.redirectUrl.split("/").at(-1),
          outcome: "succeeded",
          amountMinor: 100,
          currency: "TRY",
          orderRef: "ORD-1002",
          customerContact: "ayse@example.com",
        },
      }),
      now,
    });
    expect(result).toEqual({ status: "payment", applied: "amount_mismatch" });
    expect(context.repository.orders).toHaveLength(0);
  });
});

describe("commerce: verified identity and order access", () => {
  async function paidOrder(context: ReturnType<typeof fixtures>) {
    const quote = await prepared(context);
    const confirmed = await confirmCheckout({
      ...context,
      scope,
      checkoutId: quote.checkoutId,
      quoteHash: quote.quoteHash,
      returnUrl: null,
    });
    if (confirmed.status !== "redirect") throw new Error("redirect");
    await handleProviderEvent({
      ...context,
      organizationId: scope.organizationId,
      ...signed({
        kind: "payment",
        event: {
          eventId: "evt_0003",
          providerRef: confirmed.redirectUrl.split("/").at(-1),
          outcome: "succeeded",
          amountMinor: 65_900,
          currency: "TRY",
          orderRef: "ORD-2001",
          customerContact: "ayse@example.com",
        },
      }),
      now,
    });
  }

  it("shows status only to the verified owner in the same session", async () => {
    const context = fixtures();
    await paidOrder(context);
    const { channel, sent } = createMemoryIdentityChannel();
    const started = await startIdentityVerification({
      repository: context.repository,
      channel,
      scope,
      contact: " AYSE@example.com ",
    });
    if (started.status !== "sent") throw new Error("sent");
    expect(sent[0]!.contact).toBe("ayse@example.com");
    expect(sent[0]!.code).toMatch(/^\d{6}$/);
    const lookup = {
      repository: context.repository,
      challengeId: started.challengeId,
      orderRef: "ORD-2001",
    };

    expect(await lookupOrderStatus({ ...lookup, scope })).toBeNull();
    expect(
      await verifyIdentity({
        repository: context.repository,
        scope,
        challengeId: started.challengeId,
        code: "000000" === sent[0]!.code ? "111111" : "000000",
      }),
    ).toBe(false);
    expect(
      await verifyIdentity({
        repository: context.repository,
        scope: otherSession,
        challengeId: started.challengeId,
        code: sent[0]!.code,
      }),
    ).toBe(false);
    expect(
      await verifyIdentity({
        repository: context.repository,
        scope,
        challengeId: started.challengeId,
        code: sent[0]!.code,
      }),
    ).toBe(true);
    expect(await lookupOrderStatus({ ...lookup, scope })).toMatchObject({
      orderRef: "ORD-2001",
      status: "paid",
    });
    expect(
      await lookupOrderStatus({ ...lookup, scope: otherSession }),
    ).toBeNull();
    expect(
      await lookupOrderStatus({
        ...lookup,
        scope: {
          ...scope,
          organizationId: "b0000000-0000-4000-8000-000000000001",
        },
      }),
    ).toBeNull();
  });

  it("does not reveal whether a contact has orders and limits attempts", async () => {
    const context = fixtures();
    const { channel, sent } = createMemoryIdentityChannel();
    const unknown = await startIdentityVerification({
      repository: context.repository,
      channel,
      scope,
      contact: "kimse@example.com",
    });
    expect(unknown.status).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(
      await startIdentityVerification({
        repository: context.repository,
        channel,
        scope,
        contact: "not a contact",
      }),
    ).toEqual({ status: "invalid_contact" });
    await startIdentityVerification({
      repository: context.repository,
      channel,
      scope,
      contact: "a@example.com",
    });
    await startIdentityVerification({
      repository: context.repository,
      channel,
      scope,
      contact: "b@example.com",
    });
    expect(
      await startIdentityVerification({
        repository: context.repository,
        channel,
        scope,
        contact: "c@example.com",
      }),
    ).toEqual({ status: "rate_limited" });
    if (unknown.status !== "sent") throw new Error("sent");
    for (let i = 0; i < 5; i += 1)
      await verifyIdentity({
        repository: context.repository,
        scope,
        challengeId: unknown.challengeId,
        code: "999999" === sent[0]!.code ? "888888" : "999999",
      });
    expect(
      await verifyIdentity({
        repository: context.repository,
        scope,
        challengeId: unknown.challengeId,
        code: sent[0]!.code,
      }),
    ).toBe(false);
  });
});
