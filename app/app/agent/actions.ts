"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { runDraftPreview } from "@/lib/agent-settings/preview";
import { loadAgentVersion } from "@/lib/agent-settings/repository";
import {
  parseTopics,
  validateAgentSettings,
  type PreviewResult,
} from "@/lib/agent-settings/types";
import { requireAuthorization } from "@/lib/auth/guard";
import { draftRuntime } from "@/lib/llm/registry";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const destination = (form: FormData) =>
  value(form, "returnTo") === "deploy" ? "/app/deploy" : "/app/agent";
const fail = (siteId: string, code: string, pathname = "/app/agent"): never =>
  redirect(`${pathname}?site=${siteId}&error=${encodeURIComponent(code)}`);

export async function saveAgentDraft(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const expectedDraftId = value(formData, "expectedDraftId");
  const sourceIds = formData
    .getAll("sourceIds")
    .map(String)
    .filter((id) => uuid.test(id));
  const editableSettings = {
    agentName: value(formData, "agentName"),
    tone: value(formData, "tone"),
    welcomeMessage: value(formData, "welcomeMessage"),
    forbiddenTopics: parseTopics(value(formData, "forbiddenTopics")),
    handoffPolicy: value(formData, "handoffPolicy"),
  };
  if (!uuid.test(siteId) || (expectedDraftId && !uuid.test(expectedDraftId)))
    fail(siteId, "INVALID_AGENT_SETTINGS");

  const client = await createClient();
  const { data: site } = await client
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!site) fail(siteId, "SITE_NOT_FOUND");
  const { data: agent, error: agentError } = await client
    .from("agents")
    .select("draft_version_id, published_version_id")
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (agentError) fail(siteId, "SAVE_FAILED");
  const baseVersionId = agent?.draft_version_id ?? agent?.published_version_id;
  const { data: baseVersion, error: baseVersionError } = baseVersionId
    ? await client
        .from("agent_versions")
        .select(
          "provider, model, per_call_cost_limit_micros, daily_cost_limit_micros, rate_limit_per_minute",
        )
        .eq("id", baseVersionId)
        .maybeSingle()
    : { data: null, error: null };
  if (baseVersionError) fail(siteId, "SAVE_FAILED");
  const runtime = draftRuntime({
    provider: baseVersion?.provider ?? "demo",
    model: baseVersion?.model ?? "grounded-demo-v1",
    perCallCostLimitMicros: Number(
      baseVersion?.per_call_cost_limit_micros ?? 0,
    ),
    dailyCostLimitMicros: Number(baseVersion?.daily_cost_limit_micros ?? 0),
  });
  if (!runtime) return fail(siteId, "SAVE_FAILED");
  const settings = {
    ...editableSettings,
    ...runtime,
    rateLimitPerMinute: baseVersion?.rate_limit_per_minute ?? 30,
  };
  if (!validateAgentSettings(settings)) fail(siteId, "INVALID_AGENT_SETTINGS");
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
  const pathname = destination(formData);
  if (![siteId, agentId, versionId].every((item) => uuid.test(item)))
    fail(siteId, "INVALID_ACTION", pathname);
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND", pathname);
  return { client, siteId, agentId, versionId, pathname };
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
      target.pathname,
    );
  revalidatePath("/app/agent");
  revalidatePath("/app/deploy");
  redirect(`${target.pathname}?site=${target.siteId}&notice=published`);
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
      target.pathname,
    );
  revalidatePath("/app/agent");
  revalidatePath("/app/deploy");
  redirect(`${target.pathname}?site=${target.siteId}&notice=rolled-back`);
}

export async function setAgentEmergencyStop(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const agentId = value(formData, "agentId");
  const pathname = destination(formData);
  if (![siteId, agentId].every((item) => uuid.test(item)))
    fail(siteId, "INVALID_ACTION", pathname);
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND", pathname);
  const { error } = await client.rpc("set_agent_emergency_stop", {
    p_agent_id: agentId,
    p_enabled: value(formData, "enabled") === "true",
  });
  if (error) fail(siteId, "EMERGENCY_STOP_FAILED", pathname);
  revalidatePath("/app/agent");
  revalidatePath("/app/deploy");
  revalidatePath("/app/assistant");
  // The overview's pause button returns to the overview.
  if (value(formData, "returnTo") === "assistant")
    redirect(`/app/assistant?site=${siteId}`);
  redirect(`${pathname}?site=${siteId}&notice=emergency-stop-updated`);
}

export async function setAgentOperationMode(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const agentId = value(formData, "agentId");
  const mode = value(formData, "mode");
  const reason = value(formData, "reason");
  const pathname = destination(formData);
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
    fail(siteId, "INVALID_AGENT_MODE", pathname);
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!agent) fail(siteId, "AGENT_NOT_FOUND", pathname);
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
      pathname,
    );
  revalidatePath("/app/agent");
  revalidatePath("/app/deploy");
  redirect(`${pathname}?site=${siteId}&notice=operation-mode-updated`);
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
  const client = await createClient();
  // Draft text of this site only; RLS keeps other tenants out of the search.
  const result = await runDraftPreview(version, message, async () => {
    const sources = await client
      .from("knowledge_sources")
      .select("publication_status,current_version_id")
      .eq("organization_id", version.organizationId)
      .eq("site_id", version.siteId)
      .is("disabled_at", null)
      .not("current_version_id", "is", null);
    if (sources.error) return [];
    const versions = await client
      .from("knowledge_versions")
      .select("id,input_text")
      .eq("site_id", version.siteId)
      .in(
        "id",
        sources.data.map((row) => row.current_version_id!),
      );
    const text = new Map(
      (versions.data ?? []).map((row) => [row.id, row.input_text ?? ""]),
    );
    return sources.data.map((row) => ({
      text: text.get(row.current_version_id!) ?? "",
      draft: row.publication_status !== "approved",
    }));
  });
  return { result, error: null };
}
