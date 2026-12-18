/**
 * Package flags: live chat, memory and insights are switched on or off by the
 * tenant's plan. The database (`plan_features`) is the only source; anything
 * unreadable counts as off, so a failure never opens a paid feature.
 */
export type PlanFeature = "live_chat" | "memory" | "insights";
export type PlanFeatures = Record<PlanFeature, boolean>;

export const lockedPlanFeatures: PlanFeatures = {
  live_chat: false,
  memory: false,
  insights: false,
};

export const planFeatureLabels: Record<PlanFeature, string> = {
  live_chat: "Canlı sohbet",
  memory: "Özetler ve hafıza",
  insights: "Analiz",
};

export function parsePlanFeatures(value: unknown): PlanFeatures {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return lockedPlanFeatures;
  const row = value as Record<string, unknown>;
  return {
    live_chat: row.live_chat === true,
    memory: row.memory === true,
    insights: row.insights === true,
  };
}

export class PlanFeatureLockedError extends Error {
  readonly status = 403;
  constructor(readonly feature: PlanFeature) {
    super(`plan_feature_locked:${feature}`);
    this.name = "PlanFeatureLockedError";
  }
}

/** Database error text raised by the site trigger for a locked feature. */
export function isPlanFeatureLockedMessage(message: string | undefined) {
  return Boolean(message?.includes("plan_feature_locked"));
}

type RpcClient = {
  rpc: (
    fn: "plan_features",
    args: { p_organization_id: string },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

export async function loadPlanFeatures(
  client: RpcClient,
  organizationId: string,
): Promise<PlanFeatures> {
  try {
    const { data, error } = await client.rpc("plan_features", {
      p_organization_id: organizationId,
    });
    if (error) return lockedPlanFeatures;
    return parsePlanFeatures(data);
  } catch {
    return lockedPlanFeatures;
  }
}

export async function requirePlanFeature(
  client: RpcClient,
  organizationId: string,
  feature: PlanFeature,
) {
  const features = await loadPlanFeatures(client, organizationId);
  if (!features[feature]) throw new PlanFeatureLockedError(feature);
  return features;
}
