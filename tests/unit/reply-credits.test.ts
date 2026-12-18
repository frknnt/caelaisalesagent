import { describe, expect, it } from "vitest";

import { createMemoryBudgetLedger } from "@/lib/agent/budget";
import {
  createMemoryReplyCredits,
  type ReplyCredits,
} from "@/lib/agent/credits";
import {
  HANDOFF_TEXT,
  runAgentTurn,
  type AgentTurnInput,
} from "@/lib/agent/loop";
import { ToolRegistry, type AgentTool } from "@/lib/agent/tools";
import { createMemoryIdempotencyStore } from "@/lib/connectors/idempotency";
import type { LlmConfig } from "@/lib/llm/config";
import { CircuitBreaker } from "@/lib/llm/resilience";
import { FakeLlm, type FakeLlmStep } from "@/lib/testing/fake-llm";
import { fakePricing, fixtureContext, tenantA } from "@/lib/testing/fixtures";
import {
  createMemoryLogger,
  createMemoryMetricsSink,
} from "@/lib/testing/memory-sinks";

// Fake adapter only: no paid provider is reached in these tests.
const config = (model: string): LlmConfig => ({
  provider: "fake",
  model,
  timeoutMs: 1_000,
  maxAttempts: 1,
  perCallMaxCostMicros: 10_000,
  dailyBudgetMicros: 1_000_000,
  emergencyStop: false,
  pricing: fakePricing,
});

const rates = { "claude-haiku-5-5": 1, "claude-sonnet-5-5": 10 };

function notifyTool(runs: unknown[]): AgentTool {
  return {
    name: "notify_sales",
    description: "Satis ekibine not birakir.",
    schema: {
      type: "object",
      properties: { note: { type: "string", maxLength: 200 } },
      required: ["note"],
      additionalProperties: false,
    },
    sideEffect: true,
    async execute(args) {
      runs.push(args);
      return { ok: true };
    },
  };
}

function turn(
  steps: readonly FakeLlmStep[],
  credits: ReplyCredits,
  model = "claude-haiku-5-5",
  turnId = "reply-1",
) {
  const port = new FakeLlm(steps, "fake", model);
  const runs: unknown[] = [];
  const input: AgentTurnInput = {
    port,
    config: config(model),
    breaker: new CircuitBreaker(),
    budget: createMemoryBudgetLedger().ledger,
    credits,
    tools: new ToolRegistry([notifyTool(runs)]),
    idempotency: createMemoryIdempotencyStore(),
    metrics: createMemoryMetricsSink().sink,
    logger: createMemoryLogger().logger,
    context: fixtureContext,
    turn: {
      organizationId: tenantA.organizationId,
      siteId: tenantA.siteId,
      turnId,
      agentName: "Cael",
      siteName: "Ornek",
    },
    history: [{ role: "user", content: "Fiyat nedir?" }],
    summary: null,
    sideEffectPolicy: "execute",
    sleep: async () => {},
  };
  return { port, runs, input };
}

const answer: FakeLlmStep = { kind: "answer", text: "Fiyat sunucudan gelir." };

describe("reply credits (F08)", () => {
  it("charges only the successful attempt after a malformed reply", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 1 });
    const failed = turn([{ kind: "malformed" }], memory.credits);
    expect(await runAgentTurn(failed.input)).toMatchObject({
      status: "handoff",
      reason: "invalid_output",
    });
    expect(memory.used()).toBe(0);
    const retry = turn([answer], memory.credits);
    expect((await runAgentTurn(retry.input)).status).toBe("answered");
    expect(memory.used()).toBe(1);
  });

  it("charges one credit for a default model reply", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 5 });
    const { input } = turn([answer], memory.credits);
    const result = await runAgentTurn(input);
    expect(result.status).toBe("answered");
    expect(memory.used()).toBe(1);
  });

  it("charges ten credits for an advanced model reply", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 50 });
    const { input } = turn([answer], memory.credits, "claude-sonnet-5-5");
    expect((await runAgentTurn(input)).status).toBe("answered");
    expect(memory.used()).toBe(10);
  });

  it("does not call the model when credits are exhausted", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 5, used: 5 });
    const { input, port } = turn([answer], memory.credits);
    const result = await runAgentTurn(input);
    expect(result).toMatchObject({
      status: "handoff",
      reason: "credits_exhausted",
      text: HANDOFF_TEXT,
      steps: 0,
      costMicros: 0,
    });
    expect(port.calls).toHaveLength(0);
    expect(memory.used()).toBe(5);
  });

  it("lets the last credit through and refuses the next reply", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 2, used: 1 });
    const first = turn([answer], memory.credits, "claude-haiku-5-5", "r-1");
    expect((await runAgentTurn(first.input)).status).toBe("answered");
    const second = turn([answer], memory.credits, "claude-haiku-5-5", "r-2");
    const refused = await runAgentTurn(second.input);
    expect(refused).toMatchObject({
      status: "handoff",
      reason: "credits_exhausted",
    });
    expect(second.port.calls).toHaveLength(0);
    expect(memory.used()).toBe(2);
  });

  it("refuses an advanced reply that does not fit, even with credits left", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 12, used: 3 });
    const { input, port } = turn([answer], memory.credits, "claude-sonnet-5-5");
    expect(await runAgentTurn(input)).toMatchObject({
      reason: "credits_exhausted",
    });
    expect(port.calls).toHaveLength(0);
  });

  it("fails closed for a model without a rate", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: null });
    const { input, port } = turn([answer], memory.credits, "gpt-unknown");
    expect(await runAgentTurn(input)).toMatchObject({
      status: "handoff",
      reason: "credits_unavailable",
    });
    expect(port.calls).toHaveLength(0);
  });

  it("fails closed when the credit ledger cannot be read", async () => {
    const broken: ReplyCredits = {
      canReply: async () => {
        throw new Error("CREDITS_UNAVAILABLE");
      },
      charge: async () => ({ charged: true, credits: 1 }),
    };
    const { input, port } = turn([answer], broken);
    expect(await runAgentTurn(input)).toMatchObject({
      reason: "credits_unavailable",
    });
    expect(port.calls).toHaveLength(0);
  });

  it("drops the answer and runs no side effect when the charge is refused", async () => {
    // A concurrent turn took the last credit between the check and the charge.
    const raced: ReplyCredits = {
      canReply: async () => ({ allowed: true, credits: 1 }),
      charge: async () => ({ charged: false, reason: "rejected" }),
    };
    const { input, runs } = turn(
      [
        {
          kind: "tool_call",
          calls: [
            {
              id: "c1",
              name: "notify_sales",
              arguments: { note: "Yeni talep" },
            },
          ],
        },
        answer,
      ],
      raced,
    );
    const result = await runAgentTurn(input);
    expect(result).toMatchObject({
      status: "handoff",
      reason: "credits_exhausted",
      text: HANDOFF_TEXT,
    });
    expect(runs).toHaveLength(0);
  });

  it("does not charge a turn the model failed", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 5 });
    const { input } = turn([{ kind: "refusal" }], memory.credits);
    expect((await runAgentTurn(input)).status).toBe("handoff");
    expect(memory.used()).toBe(0);
  });

  it("charges a reply once even when charged again", async () => {
    const memory = createMemoryReplyCredits({ rates, limit: 5 });
    await memory.credits.charge("reply-9", "claude-haiku-5-5");
    await memory.credits.charge("reply-9", "claude-haiku-5-5");
    expect(memory.used()).toBe(1);
  });
});
