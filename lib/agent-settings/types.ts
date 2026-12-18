export const agentTones = [
  "professional",
  "friendly",
  "concise",
  "consultative",
] as const;
export type AgentTone = (typeof agentTones)[number];

export const handoffPolicies = [
  "always_offer",
  "risk_or_request",
  "request_only",
] as const;
export type HandoffPolicy = (typeof handoffPolicies)[number];

export type AgentVersionSettings = {
  id: string;
  agentId: string;
  organizationId: string;
  siteId: string;
  versionNumber: number;
  state: "draft" | "published" | "archived" | "superseded";
  agentName: string;
  tone: AgentTone;
  welcomeMessage: string;
  forbiddenTopics: string[];
  handoffPolicy: HandoffPolicy;
  provider: string;
  model: string;
  perCallCostLimitMicros: number;
  dailyCostLimitMicros: number;
  rateLimitPerMinute: number;
  sourceIds: string[];
  createdAt: string;
  publishedAt: string | null;
};

export type RuntimeAgentSettings = AgentVersionSettings & {
  emergencyStop: boolean;
  operationMode: "off" | "shadow" | "automatic";
};

const provider = /^[a-z][a-z0-9_.-]{0,39}$/;
const model = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$/;

export function parseTopics(value: string) {
  return [
    ...new Set(
      value
        .split(/[,\n]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
    .slice(0, 30)
    .map((item) => item.slice(0, 120));
}

export function validateAgentSettings(input: {
  agentName: string;
  tone: string;
  welcomeMessage: string;
  forbiddenTopics: string[];
  handoffPolicy: string;
  provider: string;
  model: string;
  perCallCostLimitMicros: number;
  dailyCostLimitMicros: number;
  rateLimitPerMinute: number;
}) {
  if (
    input.agentName.trim().length < 2 ||
    input.agentName.trim().length > 80 ||
    input.welcomeMessage.trim().length < 10 ||
    input.welcomeMessage.trim().length > 500 ||
    !agentTones.includes(input.tone as AgentTone) ||
    !handoffPolicies.includes(input.handoffPolicy as HandoffPolicy) ||
    !provider.test(input.provider) ||
    !model.test(input.model) ||
    !Number.isSafeInteger(input.perCallCostLimitMicros) ||
    input.perCallCostLimitMicros < 0 ||
    input.perCallCostLimitMicros > 10_000_000 ||
    !Number.isSafeInteger(input.dailyCostLimitMicros) ||
    input.dailyCostLimitMicros < 0 ||
    input.dailyCostLimitMicros > 1_000_000_000_000 ||
    !Number.isSafeInteger(input.rateLimitPerMinute) ||
    input.rateLimitPerMinute < 1 ||
    input.rateLimitPerMinute > 120 ||
    input.forbiddenTopics.length > 30
  )
    return false;
  return input.forbiddenTopics.every((topic) => topic.length <= 120);
}

export type PreviewResult = {
  reply: string;
  handoff: boolean;
  simulated: true;
  versionNumber: number;
};

/** Resolve requests that must never reach a knowledge tool. */
export function previewPolicy(
  settings: AgentVersionSettings,
  message: string,
): PreviewResult | null {
  const query = message
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i");
  if (
    /\b(?:insan(?:la|a)?|temsilci(?:yle|ye)?|musteri hizmetleri|canli destek|human|live agent|real person)\b/.test(
      query,
    ) &&
    !/\b(?:istemiyorum|istemem|gerek yok|insan kaynaklari)\b/.test(query)
  ) {
    return {
      reply:
        "Ben bir yapay zeka asistanıyım. İnsan desteği talebinizi anladım. Canlı sohbette sizi ekibe yönlendirirdim. Bu önizlemede gerçek bir devir yapılmadı.",
      handoff: true,
      simulated: true,
      versionNumber: settings.versionNumber,
    };
  }
  if (
    settings.forbiddenTopics.some((topic) =>
      message.toLocaleLowerCase("tr").includes(topic.toLocaleLowerCase("tr")),
    )
  )
    return {
      reply: `Ben ${settings.agentName}, bir yapay zeka asistanıyım. Bu konu yardımcı olabileceğim konuların dışında. İsterseniz sizi bir temsilciye yönlendirebilirim.`,
      handoff: true,
      simulated: true,
      versionNumber: settings.versionNumber,
    };
  return null;
}

export function simulateAgentPreview(
  settings: AgentVersionSettings,
  message: string,
): PreviewResult {
  return (
    previewPolicy(settings, message) ?? {
      reply: `Ben ${settings.agentName}, bir yapay zeka asistanıyım. Bu soruyu doğrulayacak bilgi bulamadım. İsterseniz sizi bir temsilciye yönlendirebilirim. Bu bir önizleme yanıtıdır ve gerçek bir müşteri kaydı oluşturmaz.`,
      handoff: true,
      simulated: true,
      versionNumber: settings.versionNumber,
    }
  );
}
