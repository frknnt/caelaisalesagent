import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { anthropicLlmAdapter } from "@/lib/llm/adapters/anthropic";
import type { LlmConfig } from "@/lib/llm/config";
import type { LlmRequest } from "@/lib/llm/port";

const config: LlmConfig = {
  provider: "anthropic",
  model: "claude-haiku-5-5",
  pricing: null,
  maxAttempts: 1,
  dailyBudgetMicros: 0,
  perCallMaxCostMicros: 0,
  timeoutMs: 400,
  emergencyStop: false,
};
const request: LlmRequest = {
  purpose: "agent_reply",
  messages: [
    { role: "system", content: "rules" },
    { role: "user", content: "visitor" },
  ],
  maxOutputTokens: 512,
  tools: [
    {
      name: "search_knowledge",
      description: "search",
      parameters: { type: "object" },
    },
  ],
};
const signal = new AbortController().signal;
const transport = vi.fn<typeof fetch>();
const reply = {
  type: "message",
  role: "assistant",
  usage: { input_tokens: 31, output_tokens: 8, cache_read_input_tokens: 10 },
  stop_reason: "end_turn",
  content: [{ type: "text", text: "answer" }],
};
const tool = {
  type: "tool_use",
  name: "search_knowledge",
  id: "toolu_1",
  input: { query: "visitor" },
};

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "dummy");
  vi.stubGlobal("fetch", transport.mockReset());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("requires a server credential before attempting a request", () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "  ");
  expect(() => anthropicLlmAdapter(config)).toThrow(
    "ANTHROPIC_API_KEY_MISSING",
  );
  expect(transport).not.toHaveBeenCalled();
});

it("translates a grounded turn and counts cached input exactly once", async () => {
  const llm = anthropicLlmAdapter(config);
  expect(llm.isSimulated).toBe(false);
  transport
    .mockResolvedValueOnce(
      Response.json({ ...reply, stop_reason: "tool_use", content: [tool] }),
    )
    .mockResolvedValueOnce(Response.json(reply));
  const first = await llm.complete(request, signal);
  expect(first).toMatchObject({
    finish: "tool_calls",
    toolCalls: [{ id: tool.id, name: tool.name, arguments: tool.input }],
  });
  expect(transport).toHaveBeenCalledWith(
    "https://api.anthropic.com/v1/messages",
    expect.objectContaining({
      signal,
      redirect: "error",
      method: "POST",
      headers: expect.objectContaining({
        "x-api-key": "dummy",
        "anthropic-version": "2023-06-01",
      }),
    }),
  );
  expect(JSON.parse(String(transport.mock.calls[0]?.[1]?.body))).toEqual({
    model: config.model,
    system: "rules",
    messages: [{ role: "user", content: [{ type: "text", text: "visitor" }] }],
    max_tokens: 512,
    tools: [
      {
        name: tool.name,
        description: "search",
        input_schema: { type: "object" },
      },
    ],
    tool_choice: { type: "tool", name: tool.name },
    thinking: { type: "disabled" },
  });
  const last = await llm.complete(
    {
      ...request,
      messages: [
        ...request.messages,
        { role: "assistant", content: "", toolCalls: first.toolCalls! },
        {
          role: "tool",
          toolCallId: tool.id,
          name: tool.name,
          content: "source",
        },
      ],
    },
    signal,
  );
  const body = JSON.parse(String(transport.mock.calls[1]?.[1]?.body));
  expect(body.tool_choice).toBeUndefined();
  expect(body.messages.slice(1)).toEqual([
    { role: "assistant", content: [tool] },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: tool.id, content: "source" },
      ],
    },
  ]);
  expect(last).toEqual({
    finish: "stop",
    text: "answer",
    usage: { inputTokens: 41, cachedInputTokens: 10, outputTokens: 8 },
  });
});

it("keeps signed Sonnet content out of text and groups parallel tool results", async () => {
  const llm = anthropicLlmAdapter({ ...config, model: "claude-sonnet-5-5" });
  const content = [
    { type: "thinking", thinking: "private", signature: "signature" },
    tool,
    { ...tool, id: "toolu_2" },
  ];
  transport
    .mockResolvedValueOnce(
      Response.json({ ...reply, stop_reason: "tool_use", content }),
    )
    .mockResolvedValueOnce(Response.json(reply));
  const result = await llm.complete(request, signal);
  expect(result.text).toBe("");
  const calls = result.toolCalls!;
  await llm.complete(
    {
      ...request,
      messages: [
        ...request.messages,
        { role: "assistant", content: "", toolCalls: calls },
        ...calls.map((c) => ({
          role: "tool" as const,
          name: c.name,
          toolCallId: c.id,
          content: "ok",
        })),
      ],
    },
    signal,
  );
  const body = JSON.parse(String(transport.mock.calls[1]?.[1]?.body));
  expect(body.thinking).toEqual({ type: "between_tools" });
  expect(
    JSON.parse(String(transport.mock.calls[0]?.[1]?.body)),
  ).not.toHaveProperty("tool_choice");
  expect(body.messages[1].content).toEqual(content);
  expect(body.messages[2].content).toHaveLength(2);
});

it.each([
  ["refusal", reply.content, "refusal"],
  ["max_tokens", [tool], "length"],
  ["end_turn", [tool], "length"],
  ["tool_use", [tool, tool], "length"],
  ["pause_turn", reply.content, "length"],
] as const)(
  "suppresses unsafe output for %s",
  async (stop_reason, content, finish) => {
    const onTextDelta = vi.fn();
    transport.mockResolvedValueOnce(
      Response.json({ ...reply, stop_reason, content }),
    );
    const result = await anthropicLlmAdapter(config).complete(
      { ...request, onTextDelta },
      signal,
    );
    expect(result).toMatchObject({ finish, text: "" });
    expect(result.toolCalls).toBeUndefined();
    expect(onTextDelta).not.toHaveBeenCalled();
  },
);

it("propagates throttling and hides diagnostics", async () => {
  transport
    .mockResolvedValueOnce(
      new Response("secret", { status: 429, headers: { "retry-after": "3" } }),
    )
    .mockRejectedValueOnce(new Error("secret"))
    .mockResolvedValueOnce(
      Response.json({
        ...reply,
        usage: { input_tokens: -1, output_tokens: 1 },
      }),
    );
  const llm = anthropicLlmAdapter(config);
  await expect(llm.complete(request, signal)).rejects.toMatchObject({
    code: "rate_limited",
    retryAfterMs: 3000,
  });
  for (let i = 0; i < 2; i++)
    await expect(llm.complete(request, signal)).rejects.toMatchObject({
      code: "unavailable",
      message: "unavailable",
    });
});

it("reserves UTF-8 bytes and tool overhead and blocks Haiku long-context pricing", () => {
  const llm = anthropicLlmAdapter(config);
  expect(llm.estimateInputTokens(request)).toBeGreaterThan(1024);
  expect(
    llm.estimateInputTokens({
      ...request,
      messages: [{ role: "user", content: "ş".repeat(50000) }],
    }),
  ).toBe(Infinity);
});
