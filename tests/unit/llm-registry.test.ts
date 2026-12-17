import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createMemoryBudgetLedger } from "@/lib/agent/budget";
import { createKnowledgeSearchTool } from "@/lib/agent/knowledge-tool";
import { HANDOFF_TEXT, runAgentTurn } from "@/lib/agent/loop";
import { ToolRegistry } from "@/lib/agent/tools";
import { createMemoryIdempotencyStore } from "@/lib/connectors/idempotency";
import { buildDemoDraft } from "@/lib/improvements/demo-draft";
import { generateImprovementDraft } from "@/lib/improvements/draft";
import { readLlmConfig, type LlmConfig } from "@/lib/llm/config";
import { draftRuntime, serverLlm, widgetConfig } from "@/lib/llm/registry";
import { CircuitBreaker } from "@/lib/llm/resilience";
import { packRuntimeDefaults } from "@/lib/onboarding/template-packs";
import { fixtureContext, tenantA } from "@/lib/testing/fixtures";
import {
  createMemoryLogger,
  createMemoryMetricsSink,
} from "@/lib/testing/memory-sinks";

const env = {
  LLM_PROVIDER: "anthropic",
  LLM_MODEL: "",
  LLM_PRICING_VERSION: "test-rate",
  LLM_PRICE_INPUT_MICROS_PER_MILLION: "100000",
  LLM_PRICE_OUTPUT_MICROS_PER_MILLION: "500000",
  LLM_PRICE_CACHED_INPUT_MICROS_PER_MILLION: "10000",
  LLM_DAILY_BUDGET_MICROS: "50000",
  LLM_PER_CALL_MAX_COST_MICROS: "5000",
  LLM_MAX_ATTEMPTS: "1",
  LLM_TIMEOUT_MS: "100",
  LLM_EMERGENCY_STOP: "off",
  ANTHROPIC_API_KEY: "local-test-only",
};
const http = vi.fn<typeof fetch>();
beforeEach(() => {
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.stubGlobal("fetch", http.mockReset());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function config() {
  const result = readLlmConfig(env);
  if (!result.ok) throw Error(result.field);
  return result.value;
}
it("keeps paid credentials and prices bound to the published provider and model", () => {
  const server = config();
  expect(server.model).toBe("claude-haiku-5-5");
  expect(widgetConfig(server, null)).toBeNull();
  const demo = { ...packRuntimeDefaults, emergencyStop: false };
  expect(serverLlm(widgetConfig(server, demo)!).isSimulated).toBe(true);
  const version = draftRuntime(demo)!;
  expect(version).toMatchObject({
    provider: "anthropic",
    model: server.model,
    dailyCostLimitMicros: 50000,
    perCallCostLimitMicros: 5000,
  });
  expect(
    widgetConfig(server, {
      ...version,
      emergencyStop: true,
      dailyCostLimitMicros: 90000,
      perCallCostLimitMicros: 1200,
    }),
  ).toMatchObject({
    emergencyStop: true,
    dailyBudgetMicros: 50000,
    perCallMaxCostMicros: 1200,
  });
  expect(
    widgetConfig(server, {
      ...version,
      emergencyStop: false,
      model: "claude-sonnet-5-5",
    }),
  ).toBeNull();
  expect(() => serverLlm({ ...server, model: "claude-sonnet-5-5" })).toThrow();
  expect(readLlmConfig({ ...env, LLM_MODEL: "other" }).ok).toBe(false);
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  expect(draftRuntime(demo)).toBeNull();
  expect(() => serverLlm(server)).toThrow();
  expect(http).not.toHaveBeenCalled();
});

function response(stop_reason: string, content: unknown[]) {
  return Response.json({
    type: "message",
    role: "assistant",
    stop_reason,
    content,
    usage: { input_tokens: 44, output_tokens: 12 },
  });
}

it("passes tool-free form drafts through schema validation before review", async () => {
  const settings = config();
  const prompt = "budget timeline marketing consent";
  const generate = () =>
    generateImprovementDraft({
      config: settings,
      port: serverLlm(settings),
      prompt,
      tenant: tenantA,
      budget: createMemoryBudgetLedger().ledger,
      logger: createMemoryLogger().logger,
      metrics: createMemoryMetricsSink().sink,
      context: fixtureContext,
    });
  http
    .mockResolvedValueOnce(response("end_turn", [{ type: "text", text: "{}" }]))
    .mockResolvedValueOnce(
      response("end_turn", [
        { type: "text", text: JSON.stringify(buildDemoDraft(prompt)) },
      ]),
    );
  expect(await generate()).toMatchObject({ status: "invalid" });
  expect(await generate()).toMatchObject({
    status: "ok",
    generator: { provider: "anthropic", simulated: false },
  });
  expect(http.mock.calls[0]?.[1]?.body).not.toContain('"tools":');
});
const lookup = () =>
  response("tool_use", [
    {
      type: "tool_use",
      id: "toolu_1",
      name: "search_knowledge",
      input: { query: "Mesai" },
    },
  ]);
const answer = () =>
  response("end_turn", [{ type: "text", text: "Saat dokuzda açıyoruz." }]);
function turn(overrides: Partial<LlmConfig> = {}, sources = ["approved"]) {
  const settings = { ...config(), ...overrides };
  const metrics = createMemoryMetricsSink();
  const logger = createMemoryLogger();
  const delta = vi.fn();
  const search = vi.fn(async () => [
    {
      sourceId: "approved",
      chunkId: "chunk",
      title: "Mesai",
      snippet: "Açılış 09.00",
      url: null,
      page: null,
      freshUntil: "2027-01-01",
      lexicalRank: 1,
      semanticRank: 1,
      score: 1,
    },
  ]);
  const tools = new ToolRegistry([
    createKnowledgeSearchTool(
      { search },
      { model: "fixture", embed: async () => [[1]] },
      sources,
    ),
  ]);
  const result = runAgentTurn({
    config: settings,
    port: serverLlm(settings),
    breaker: new CircuitBreaker(),
    budget: createMemoryBudgetLedger().ledger,
    tools,
    idempotency: createMemoryIdempotencyStore(),
    metrics: metrics.sink,
    logger: logger.logger,
    context: fixtureContext,
    turn: { ...tenantA, turnId: "turn", agentName: "Cael", siteName: "Test" },
    history: [{ role: "user", content: "Kaçta açıyorsunuz?" }],
    summary: null,
    onTextDelta: delta,
  });
  return { result, metrics, logger, delta, search };
}
it("round trips an approved citation through the registered Messages adapter and guarded loop", async () => {
  http.mockResolvedValueOnce(lookup()).mockResolvedValueOnce(answer());
  const t = turn();
  expect(await t.result).toMatchObject({
    status: "answered",
    text: "Saat dokuzda açıyoruz.",
    steps: 2,
    costMicros: 22,
    toolOutputs: [{ output: { citations: [{ sourceId: "approved" }] } }],
  });
  expect(t.search).toHaveBeenCalledWith(
    expect.objectContaining({
      siteId: tenantA.siteId,
      organizationId: tenantA.organizationId,
    }),
  );
  expect(http.mock.calls[1]?.[1]?.body).toContain("Açılış 09.00");
  expect(t.metrics.records.map((m) => m.isSimulated)).toEqual([false, false]);
  expect(t.delta).not.toHaveBeenCalled();
  expect(t.logger.lines.join("")).not.toContain(env.ANTHROPIC_API_KEY);
});
it.each([
  "budget_exceeded",
  "emergency_stop",
  "refusal",
  "timeout",
  "invalid_output",
  "tool_failed",
])("hands off on %s without leaking a partial answer", async (reason) => {
  if (reason === "refusal") http.mockResolvedValueOnce(response("refusal", []));
  if (reason === "timeout")
    http.mockImplementationOnce(() => new Promise<Response>(() => {}));
  if (reason === "invalid_output") http.mockResolvedValueOnce(answer());
  if (reason === "tool_failed") http.mockResolvedValueOnce(lookup());
  const blocked = reason === "budget_exceeded" || reason === "emergency_stop";
  const t = turn(
    {
      dailyBudgetMicros: reason === "budget_exceeded" ? 0 : 50000,
      emergencyStop: reason === "emergency_stop",
    },
    ["other"],
  );
  expect(await t.result).toMatchObject({
    status: "handoff",
    reason,
    text: HANDOFF_TEXT,
  });
  expect(http).toHaveBeenCalledTimes(blocked ? 0 : 1);
  expect(t.delta).not.toHaveBeenCalled();
  if (reason !== "tool_failed") expect(t.search).not.toHaveBeenCalled();
});
