import "server-only";

import type { LlmAdapterFactory } from "../config";
import {
  LlmProviderError,
  type LlmCompletion,
  type LlmRequest,
  type LlmToolCall,
} from "../port";

type Block = Record<string, unknown>;
type Message = { role: "user" | "assistant"; content: Block[] };

function record(value: unknown): value is Block {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new LlmProviderError("unavailable");
  return value;
}

// Keep signed thinking blocks in their original order for tool continuations.
// The loop retains the call array for one turn. Never expose these to the UI.
const continuations = new WeakMap<readonly LlmToolCall[], Block[]>();

function payload(model: string, request: LlmRequest) {
  const system: string[] = [];
  const messages: Message[] = [];
  let results: Block[] | undefined;
  for (const message of request.messages) {
    if (message.role === "tool") {
      if (!results) {
        results = [];
        messages.push({ role: "user", content: results });
      }
      results.push({
        type: "tool_result",
        tool_use_id: message.toolCallId,
        content: message.content,
      });
      continue;
    }
    results = undefined;
    if (message.role === "system") {
      system.push(message.content);
      continue;
    }
    const calls = message.role === "assistant" ? message.toolCalls : undefined;
    const content = calls && continuations.get(calls);
    messages.push({
      role: message.role,
      content: content ?? [
        ...(message.content ? [{ type: "text", text: message.content }] : []),
        ...(calls ?? []).map(({ id, name, arguments: input }) => ({
          type: "tool_use",
          id,
          name,
          input,
        })),
      ],
    });
  }
  const tools = request.tools?.map(({ name, description, parameters }) => ({
    name,
    description,
    input_schema: parameters,
  }));
  // Sonnet 5.5 rejects forced tool selection and disabled thinking.
  const haiku = model === "claude-haiku-5-5";
  const forceSearch =
    haiku &&
    request.purpose === "agent_reply" &&
    tools?.length === 1 &&
    tools[0]?.name === "search_knowledge" &&
    !request.messages.some((m) => m.role === "tool");
  return JSON.stringify({
    model,
    max_tokens: request.maxOutputTokens,
    system: system.join("\n\n") || undefined,
    messages,
    tools: tools?.length ? tools : undefined,
    tool_choice: forceSearch
      ? { type: "tool", name: "search_knowledge" }
      : undefined,
    thinking: { type: haiku ? "disabled" : "between_tools" },
  });
}

function parse(value: unknown): LlmCompletion {
  if (
    !record(value) ||
    value.type !== "message" ||
    value.role !== "assistant" ||
    !record(value.usage)
  )
    throw new LlmProviderError("unavailable");
  const cachedInputTokens = count(value.usage.cache_read_input_tokens ?? 0);
  const usage = {
    inputTokens:
      count(value.usage.input_tokens) +
      cachedInputTokens +
      count(value.usage.cache_creation_input_tokens ?? 0),
    cachedInputTokens,
    outputTokens: count(value.usage.output_tokens),
  };
  if (value.stop_reason === "refusal")
    return { finish: "refusal", text: "", usage };
  const incomplete: LlmCompletion = { finish: "length", text: "", usage };
  if (!Array.isArray(value.content) || !value.content.every(record))
    return incomplete;
  const calls: LlmToolCall[] = [];
  const texts: string[] = [];
  for (const block of value.content) {
    if (block.type === "thinking" || block.type === "redacted_thinking")
      continue;
    if (block.type === "text" && typeof block.text === "string") {
      texts.push(block.text);
    } else if (
      block.type === "tool_use" &&
      typeof block.id === "string" &&
      block.id &&
      typeof block.name === "string" &&
      block.name &&
      record(block.input) &&
      !calls.some((c) => c.id === block.id)
    ) {
      calls.push({ id: block.id, name: block.name, arguments: block.input });
    } else return incomplete;
  }
  const text = texts.join("\n");
  if (value.stop_reason === "tool_use" && calls.length) {
    continuations.set(calls, value.content);
    return { finish: "tool_calls", text, toolCalls: calls, usage };
  }
  if (value.stop_reason === "end_turn" && !calls.length && text.trim())
    return { finish: "stop", text, usage };
  return incomplete;
}

export const anthropicLlmAdapter: LlmAdapterFactory = ({ model }) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error("ANTHROPIC_API_KEY_MISSING");
  return {
    provider: "anthropic",
    model,
    isSimulated: false,
    estimateInputTokens(request) {
      // Reserve UTF-8 bytes plus room for provider-added tool instructions.
      const estimate =
        Buffer.byteLength(payload(model, request)) +
        (request.tools?.length ? 1024 : 128);
      return model === "claude-haiku-5-5" && estimate > 100_000
        ? Infinity
        : estimate;
    },
    async complete(request, signal) {
      try {
        const response = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "anthropic-version": "2023-06-01",
            "x-api-key": key,
          },
          redirect: "error",
          cache: "no-store",
          body: payload(model, request),
          signal,
        });
        if (!response.ok) {
          const delay = Number(response.headers.get("retry-after")) * 1000;
          throw new LlmProviderError(
            response.status === 429 ? "rate_limited" : "unavailable",
            Number.isSafeInteger(delay) && delay > 0 ? delay : null,
          );
        }
        // Never forward unverified text deltas, even on partial tool calls.
        return parse(await response.json());
      } catch (error) {
        if (error instanceof LlmProviderError) throw error;
        // Network and parser diagnostics may contain credentials or user data.
        throw new LlmProviderError("unavailable");
      }
    },
  };
};
