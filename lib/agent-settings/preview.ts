import { createMemoryBudgetLedger } from "@/lib/agent/budget";
import { runAgentTurn } from "@/lib/agent/loop";
import { ToolRegistry } from "@/lib/agent/tools";
import { createMemoryIdempotencyStore } from "@/lib/connectors/idempotency";
import { inspectSensitiveLines } from "@/lib/knowledge/sensitive-content";
import { DemoLlm } from "@/lib/llm/adapters/demo";
import { CircuitBreaker } from "@/lib/llm/resilience";
import { createLogger } from "@/lib/observability/logger";
import { createRequestContext } from "@/lib/observability/request-context";
import {
  previewPolicy,
  simulateAgentPreview,
  type AgentVersionSettings,
  type PreviewResult,
} from "./types";

export type PreviewSource = { text: string; draft: boolean };
type Search = (terms: string[]) => Promise<PreviewSource[]>;

const normalize = (text: string) =>
  text
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i");

function queryTerms(message: string) {
  const text = normalize(message);
  if (
    /\b(fiyat|ucret|indirim|iskonto|stok|odeme|musait|randevu|kac tl|ne kadar)/.test(
      text,
    )
  )
    return [];
  if (
    /\b(calisma saat|mesai saat|acilis|kapanis|kacta ac|kacta kapa|saat kac|ne zaman acik|acik misiniz)/.test(
      text,
    )
  )
    return ["saat", "acik", "acil", "kapan", "mesai", "calisma"];
  return (text.match(/[a-z0-9]{4,}/g) ?? [])
    .filter(
      (t) =>
        ![
          "hangi",
          "nedir",
          "neler",
          "nasil",
          "icin",
          "hakkinda",
          "bilgi",
          "bana",
          "verir",
          "misiniz",
          "istiyorum",
          "varsa",
          "nerede",
        ].includes(t),
    )
    .slice(0, 6);
}

// A deterministic quote must contain evidence for the question. Never return
// an arbitrary nearest neighbour or send setup text to an external service.
function quote(sources: PreviewSource[], terms: string[]) {
  const matches = new Set<string>();
  for (const source of sources) {
    for (const sentence of source.text.split(/\r?\n|(?<=[.!?])\s+/)) {
      const line = sentence.trim();
      if (!line || line.length > 480) continue;
      const text = normalize(line);
      const relevant =
        terms[0] === "saat" && terms.includes("mesai")
          ? /\b(?:[01]?\d|2[0-3])[:.][0-5]\d\b|\b(?:acigiz|aciktir|kapaliyiz|24 saat|7\/24)\b/.test(
              text,
            ) &&
            /\b(?:calisma|saat|mesai|acik|acig|acil|kapan|hafta|pazartesi|her gun)/.test(
              text,
            )
          : terms.every((term) =>
              text.split(/[^a-z0-9]+/).some((word) => word.startsWith(term)),
            );
      if (
        !relevant ||
        inspectSensitiveLines(line).some((x) => x.hasPrice || x.piiTypes.length)
      )
        continue;
      matches.add(
        (source.draft ? "Kurulum taslağı (yayında değil)" : "Onaylı kaynak") +
          " · “" +
          line +
          "”",
      );
    }
  }
  return matches.size === 1 ? [...matches][0] : undefined;
}

export async function runDraftPreview(
  version: AgentVersionSettings,
  message: string,
  search: Search,
): Promise<PreviewResult> {
  const policy = previewPolicy(version, message);
  if (policy) return policy;
  const fallback = simulateAgentPreview(version, message);
  const terms = queryTerms(message);
  if (!terms.length) return fallback;
  const model = "grounded-demo-v1";
  const context = createRequestContext(new Headers());
  const result = await runAgentTurn({
    port: new DemoLlm(model, 0),
    config: {
      provider: "demo",
      model,
      timeoutMs: 5000,
      maxAttempts: 1,
      perCallMaxCostMicros: 0,
      dailyBudgetMicros: 0,
      emergencyStop: false,
      pricing: {
        version: "demo-free",
        inputMicrosPerMillion: 0,
        outputMicrosPerMillion: 0,
        cachedInputMicrosPerMillion: 0,
      },
    },
    breaker: new CircuitBreaker(),
    budget: createMemoryBudgetLedger().ledger,
    metrics: { async record() {} },
    logger: createLogger({ sink: () => {} }),
    context,
    idempotency: createMemoryIdempotencyStore(),
    turn: {
      organizationId: version.organizationId,
      siteId: version.siteId,
      agentName: version.agentName,
      siteName: "Önizleme",
      turnId: context.requestId,
    },
    behavior: version,
    history: [{ role: "user", content: message }],
    summary: null,
    sideEffectPolicy: "dry_run",
    tools: new ToolRegistry([
      {
        name: "search_knowledge",
        description: "Yalnız bu taslakta erişilebilen metinleri ara.",
        sideEffect: false,
        schema: {
          type: "object",
          properties: {
            query: { type: "string", minLength: 1, maxLength: 500 },
          },
          required: ["query"],
          additionalProperties: false,
        },
        async execute() {
          const answer = quote(await search(terms), terms);
          return answer
            ? { status: "supported", answer }
            : { status: "insufficient" };
        },
      },
    ]),
  });
  if (
    result.status !== "answered" ||
    !(result.toolOutputs[0]?.output as { answer?: string } | undefined)?.answer
  )
    return fallback;
  const offer = version.handoffPolicy === "always_offer";
  return {
    ...fallback,
    reply:
      result.text +
      (offer ? " İsterseniz sizi bir temsilciye yönlendirebilirim." : ""),
    handoff: offer,
  };
}
