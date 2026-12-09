"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { loadAgentVersion } from "@/lib/agent-settings/repository";
import {
  parseTopics,
  simulateAgentPreview,
  validateAgentSettings,
  type PreviewResult,
} from "@/lib/agent-settings/types";
import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const fail = (siteId: string, code: string): never =>
  redirect(`/app/agent?site=${siteId}&error=${encodeURIComponent(code)}`);
const moneyMicros = (raw: string) => {
  if (!/^\d+(?:\.\d{1,6})?$/.test(raw)) return Number.NaN;
  return Math.round(Number(raw) * 1_000_000);
};

export async function saveAgentDraft(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const expectedDraftId = value(formData, "expectedDraftId");
  const sourceIds = formData
    .getAll("sourceIds")
    .map(String)
    .filter((id) => uuid.test(id));
  const settings = {
    agentName: value(formData, "agentName"),
    tone: value(formData, "tone"),
    welcomeMessage: value(formData, "welcomeMessage"),
    forbiddenTopics: parseTopics(value(formData, "forbiddenTopics")),
    handoffPolicy: value(formData, "handoffPolicy"),
    provider: value(formData, "provider"),
    model: value(formData, "model"),
    perCallCostLimitMicros: moneyMicros(value(formData, "perCallCostLimit")),
    dailyCostLimitMicros: moneyMicros(value(formData, "dailyCostLimit")),
    rateLimitPerMinute: Number(value(formData, "rateLimitPerMinute")),
  };
  if (
    !uuid.test(siteId) ||
    (expectedDraftId && !uuid.test(expectedDraftId)) ||
    !validateAgentSettings(settings)
  )
    fail(siteId, "INVALID_AGENT_SETTINGS");

  const client = await createClient();
  const { data: site } = await client
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!site) fail(siteId, "SITE_NOT_FOUND");
  const { error } = await client.rpc("save_agent_draft", {
    p_site_id: siteId,
    p_expected_draft_id: (expectedDraftId || null) as string,
    p_agent_name: settings.agentName,
    p_tone: settings.tone,
    p_welcome_message: settings.welcomeMessage,
    p_forbidden_topics: settings.forbiddenTopics,
    p_handoff_policy: settings.handoffPolicy,
    p_provider: settings.provider,
    p_model: settings.model,
    p_per_call_cost_limit_micros: settings.perCallCostLimitMicros,
    p_daily_cost_limit_micros: settings.dailyCostLimitMicros,
    p_rate_limit_per_minute: settings.rateLimitPerMinute,
    p_source_ids: sourceIds,
  });
  if (error)
    fail(siteId, error.code === "40001" ? "DRAFT_CONFLICT" : "SAVE_FAILED");
  revalidatePath("/app/agent");
  redirect(`/app/agent?site=${siteId}&notice=draft-saved`);
}

async function versionTarget(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const agentId = value(formData, "agentId");
  const versionId = value(formData, "versionId");
  if (![siteId, agentId, versionId].every((item) => uuid.test(item)))
    fail(siteId, "INVALID_ACTION");
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND");
  return { client, siteId, agentId, versionId };
}

export async function publishAgentVersion(formData: FormData) {
  const target = await versionTarget(formData);
  const { error } = await target.client.rpc("publish_agent_version", {
    p_agent_id: target.agentId,
    p_version_id: target.versionId,
  });
  if (error)
    fail(
      target.siteId,
      error.code === "40001" ? "PUBLISH_CONFLICT" : "PUBLISH_FAILED",
    );
  revalidatePath("/app/agent");
  redirect(`/app/agent?site=${target.siteId}&notice=published`);
}

export async function rollbackAgentVersion(formData: FormData) {
  const target = await versionTarget(formData);
  const { error } = await target.client.rpc("rollback_agent_version", {
    p_agent_id: target.agentId,
    p_target_version_id: target.versionId,
  });
  if (error)
    fail(
      target.siteId,
      error.code === "40001" ? "ROLLBACK_CONFLICT" : "ROLLBACK_FAILED",
    );
  revalidatePath("/app/agent");
  redirect(`/app/agent?site=${target.siteId}&notice=rolled-back`);
}

export async function setAgentEmergencyStop(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const agentId = value(formData, "agentId");
  if (![siteId, agentId].every((item) => uuid.test(item)))
    fail(siteId, "INVALID_ACTION");
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND");
  const { error } = await client.rpc("set_agent_emergency_stop", {
    p_agent_id: agentId,
    p_enabled: value(formData, "enabled") === "true",
  });
  if (error) fail(siteId, "EMERGENCY_STOP_FAILED");
  revalidatePath("/app/agent");
  revalidatePath("/app/assistant");
  // The overview's pause button returns to the overview.
  if (value(formData, "returnTo") === "assistant")
    redirect(`/app/assistant?site=${siteId}`);
  redirect(`/app/agent?site=${siteId}&notice=emergency-stop-updated`);
}

export async function setAgentOperationMode(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const agentId = value(formData, "agentId");
  const mode = value(formData, "mode");
  const reason = value(formData, "reason");
  if (
    !uuid.test(siteId) ||
    !uuid.test(agentId) ||
    !["off", "shadow", "automatic"].includes(mode) ||
    ![
      "pilot_start",
      "approved_automation",
      "pause",
      "incident",
      "rollback",
    ].includes(reason)
  )
    fail(siteId, "INVALID_AGENT_MODE");
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND");
  const { error } = await client.rpc("set_agent_operation_mode", {
    p_agent_id: agentId,
    p_mode: mode,
    p_reason_code: reason,
  });
  if (error)
    fail(
      siteId,
      error.code === "42501"
        ? "MODE_PERMISSION_DENIED"
        : error.code === "55000"
          ? "MODE_GATE_REQUIRED"
          : "MODE_UPDATE_FAILED",
    );
  revalidatePath("/app/agent");
  redirect(`/app/agent?site=${siteId}&notice=operation-mode-updated`);
}

export type PreviewState = {
  result: PreviewResult | null;
  error: string | null;
};

export async function previewAgentDraft(
  _state: PreviewState,
  formData: FormData,
): Promise<PreviewState> {
  const context = await requireAuthorization("agent:preview");
  const versionId = value(formData, "versionId");
  const message = value(formData, "message");
  if (!uuid.test(versionId) || !message || message.length > 1000)
    return {
      result: null,
      error: "En fazla 1000 karakterlik bir mesaj girin.",
    };
  const version = await loadAgentVersion(await createClient(), versionId);
  if (
    !version ||
    version.organizationId !== context.activeMembership.organization_id ||
    version.state !== "draft"
  )
    return { result: null, error: "Taslak önizlemesi kullanılamıyor." };
  return { result: simulateAgentPreview(version, message), error: null };
}
