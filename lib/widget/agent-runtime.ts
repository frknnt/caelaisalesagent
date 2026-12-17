import "server-only";

import { createMemoryIdempotencyStore } from "@/lib/connectors/idempotency";
import {
  consumeAgentRateLimit,
  loadAgentOperationMode,
  loadPublishedAgentSettings,
} from "@/lib/agent-settings/repository";
import { createKnowledgeSearchTool } from "@/lib/agent/knowledge-tool";
import { commerceProviderForWidget } from "@/lib/commerce/registry";
import { supabaseCommerceRepository } from "@/lib/commerce/supabase-repository";
import { createCommerceTools, guardCommerceTurn } from "@/lib/commerce/tools";
import {
  HANDOFF_TEXT,
  runAgentTurn,
  type AgentTurnResult,
} from "@/lib/agent/loop";
import { SYSTEM_PROMPT_VERSION } from "@/lib/agent/prompt";
import { formStateForConversation } from "@/lib/conversion-state/repository";
import { supabaseBudgetLedger } from "@/lib/agent/supabase-budget";
import { supabaseReplyCredits } from "@/lib/billing/supabase-credits";
import { ToolRegistry } from "@/lib/agent/tools";
import { createEmbeddingProvider } from "@/lib/knowledge/embeddings";
import { SupabaseRetrievalRepository } from "@/lib/knowledge/supabase-retrieval";
import type { EmbeddingProvider } from "@/lib/knowledge/types";
import { readLlmConfig } from "@/lib/llm/config";
import { serverLlm, widgetConfig } from "@/lib/llm/registry";
import { CircuitBreaker } from "@/lib/llm/resilience";
import type { RequestContext } from "@/lib/observability/request-context";
import { supabaseLlmMetricsSink } from "@/lib/observability/supabase-sinks";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadConversationMemory } from "@/lib/memory/conversation-memory";

import type { AgentRunner } from "./conversation";

// A demo turn must never reset (or trip) the paid provider's circuit.
const demoBreaker = new CircuitBreaker();
const providerBreaker = new CircuitBreaker();
// The widget offers no side-effecting tool yet; durable store is P2.7.
const idempotency = createMemoryIdempotencyStore();

/** Embeddings resolved per call, so a missing provider is a safe tool answer. */
const lazyEmbeddings: EmbeddingProvider = {
  model: "configured",
  async embed(inputs) {
    return createEmbeddingProvider().embed(inputs);
  },
};

const refuse = (): AgentTurnResult => ({
  status: "handoff",
  reason: "unavailable",
  text: HANDOFF_TEXT,
  promptVersion: SYSTEM_PROMPT_VERSION,
  steps: 0,
  costMicros: 0,
});

export function createWidgetAgentRunner(context: RequestContext): AgentRunner {
  return async ({
    session,
    conversationId,
    turnId,
    siteName,
    agentName,
    history,
    summary,
    logger,
    onTextDelta,
  }) => {
    const [published, deliveryMode] = await Promise.all([
      loadPublishedAgentSettings(session.organizationId, session.siteId),
      loadAgentOperationMode(session.organizationId, session.siteId),
    ]);
    if (deliveryMode === "off") return { ...refuse(), deliveryMode };
    const config = readLlmConfig(process.env);
    if (!config.ok) {
      logger.error("agent.misconfigured", null, { field: config.field });
      return { ...refuse(), deliveryMode };
    }
    const effectiveConfig = widgetConfig(config.value, published);
    if (!effectiveConfig) return { ...refuse(), deliveryMode };
    if (published && !(await consumeAgentRateLimit(published))) {
      logger.warn("agent.rate_limited", { siteId: session.siteId });
      return { ...refuse(), deliveryMode };
    }
    let port;
    try {
      port = serverLlm(effectiveConfig);
    } catch {
      logger.error("agent.provider_unavailable", null, {
        provider: effectiveConfig.provider,
      });
      return { ...refuse(), deliveryMode };
    }
    // P6.2: commerce tools only where a commerce provider is registered.
    const commerce = commerceProviderForWidget(session.siteId);
    const tools = new ToolRegistry([
      createKnowledgeSearchTool(
        new SupabaseRetrievalRepository(createAdminClient()),
        lazyEmbeddings,
        published?.sourceIds,
      ),
      ...(commerce
        ? createCommerceTools({
            provider: commerce,
            repository: supabaseCommerceRepository,
            widgetSessionId: session.sessionId,
          })
        : []),
    ]);
    const memory = await loadConversationMemory({
      organizationId: session.organizationId,
      siteId: session.siteId,
      widgetSessionId: session.sessionId,
      currentConversationId: conversationId,
    }).catch((error) => {
      logger.warn("agent.memory_unavailable", {
        reason: error instanceof Error ? error.name : "unknown",
      });
      return null;
    });
    const result = await runAgentTurn({
      port,
      config: effectiveConfig,
      breaker: port.isSimulated ? demoBreaker : providerBreaker,
      budget: supabaseBudgetLedger,
      // F08: no credit, no model call; the turn hands off to a person.
      credits: supabaseReplyCredits,
      tools,
      idempotency,
      metrics: supabaseLlmMetricsSink,
      logger,
      context,
      turn: {
        organizationId: session.organizationId,
        siteId: session.siteId,
        turnId,
        agentName: published?.agentName ?? agentName,
        siteName,
      },
      ...(published
        ? {
            behavior: {
              tone: published.tone,
              forbiddenTopics: published.forbiddenTopics,
              handoffPolicy: published.handoffPolicy,
            },
          }
        : {}),
      formState: conversationId
        ? await formStateForConversation(conversationId).catch(() => null)
        : null,
      history,
      summary,
      memory,
      // With commerce the price guard must see the whole answer before the
      // visitor does, so the answer is not streamed.
      onTextDelta:
        deliveryMode === "automatic" && !commerce ? onTextDelta : undefined,
      sideEffectPolicy: "dry_run",
    });
    return { ...(commerce ? guardCommerceTurn(result) : result), deliveryMode };
  };
}
