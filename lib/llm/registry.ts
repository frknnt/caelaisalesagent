import "server-only";

import { anthropicLlmAdapter } from "./adapters/anthropic";
import { demoLlmAdapter } from "./adapters/demo";
import { createLlmPort, readLlmConfig, type LlmConfig } from "./config";

const adapters = { demo: demoLlmAdapter, anthropic: anthropicLlmAdapter };

type Version = {
  provider: string;
  model: string;
  perCallCostLimitMicros: number;
  dailyCostLimitMicros: number;
};

// Applied only when saving a new version. Never take a paid model from a form.
export function draftRuntime(base: Version): Version | null {
  const parsed = readLlmConfig(process.env);
  if (!parsed.ok) return null;
  const config = parsed.value;
  if (config.provider !== "anthropic") return base;
  if (!validPaidSetup(config)) return null;
  return {
    provider: config.provider,
    model: config.model,
    perCallCostLimitMicros:
      base.provider === "demo"
        ? config.perCallMaxCostMicros
        : base.perCallCostLimitMicros,
    dailyCostLimitMicros:
      base.provider === "demo"
        ? config.dailyBudgetMicros
        : base.dailyCostLimitMicros,
  };
}

function validPaidSetup(config: LlmConfig) {
  const price = config.pricing;
  const sonnet = config.model === "claude-sonnet-5-5";
  // Reject demo prices and stale Haiku rates after a Sonnet switch.
  return Boolean(
    process.env.ANTHROPIC_API_KEY?.trim() &&
    price &&
    price.inputMicrosPerMillion >= (sonnet ? 2_000_000 : 100_000) &&
    price.outputMicrosPerMillion >= (sonnet ? 10_000_000 : 500_000) &&
    price.cachedInputMicrosPerMillion >= (sonnet ? 100_000 : 10_000),
  );
}

export function serverLlm(config: LlmConfig) {
  if (config.provider === "anthropic" && !validPaidSetup(config))
    throw new Error("LLM_CONFIG_INVALID");
  return createLlmPort(config, adapters);
}

export function widgetConfig(
  server: LlmConfig,
  published: (Version & { emergencyStop: boolean }) | null,
): LlmConfig | null {
  if (!published) return server.provider === "anthropic" ? null : server;
  const emergencyStop = server.emergencyStop || published.emergencyStop;
  if (published.provider === "demo") {
    return {
      ...server,
      provider: published.provider,
      model: published.model,
      emergencyStop,
      perCallMaxCostMicros: published.perCallCostLimitMicros,
      dailyBudgetMicros: published.dailyCostLimitMicros,
      pricing:
        server.provider === "anthropic"
          ? {
              version: "demo-free",
              inputMicrosPerMillion: 0,
              outputMicrosPerMillion: 0,
              cachedInputMicrosPerMillion: 0,
            }
          : server.pricing,
    };
  }
  // A snapshot cannot choose another model against the server's price sheet.
  if (
    server.provider !== published.provider ||
    server.model !== published.model
  )
    return null;
  return {
    ...server,
    emergencyStop,
    perCallMaxCostMicros: Math.min(
      server.perCallMaxCostMicros,
      published.perCallCostLimitMicros,
    ),
    dailyBudgetMicros: Math.min(
      server.dailyBudgetMicros,
      published.dailyCostLimitMicros,
    ),
  };
}
