"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { loadAgentVersion } from "@/lib/agent-settings/repository";
import { simulateAgentPreview } from "@/lib/agent-settings/types";
import { requireAuthorization } from "@/lib/auth/guard";
import type { Permission } from "@/lib/auth/permissions";
import { canonicalSourceKey, sha256 } from "@/lib/knowledge/hash";
import {
  canWorkOn,
  missingStepMessage,
  normalizeHostname,
  parseOnboardingStatus,
  validHandoffUrl,
  type OnboardingStep,
} from "@/lib/onboarding/steps";
import {
  isTemplatePackKey,
  packRuntimeDefaults,
  templatePacks,
} from "@/lib/onboarding/template-packs";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const back = (siteId: string, query: string): never =>
  redirect(`/app/onboarding${siteId ? `?site=${siteId}&` : "?"}${query}`);
const fail = (siteId: string, message: string): never =>
  back(siteId, `error=${encodeURIComponent(message)}`);
const done = (siteId: string, notice: string): never => {
  revalidatePath("/app/onboarding");
  return back(siteId, `notice=${encodeURIComponent(notice)}`);
};
const thirtyDays = () =>
  new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

/**
 * Loads the run for a step action and refuses work on a step whose earlier
 * steps are open. The database re-checks every step again at publish.
 */
async function runFor(
  form: FormData,
  step: OnboardingStep,
  permission: Permission,
) {
  const context = await requireAuthorization(permission);
  const siteId = value(form, "siteId");
  if (!uuid.test(siteId)) fail("", "Choose an onboarding run first.");
  const client = await createClient();
  const { data: run } = await client
    .from("onboarding_runs")
    .select("id, site_id, template_key, organization_id")
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!run || !isTemplatePackKey(run.template_key))
    return fail("", "Onboarding run not found.");
  const { data: rawStatus, error } = await client.rpc("onboarding_status", {
    p_site_id: siteId,
  });
  if (error) fail(siteId, "Status could not be loaded. Nothing was changed.");
  const status = parseOnboardingStatus(rawStatus);
  if (!canWorkOn(status, step))
    fail(siteId, "Complete the earlier steps first. Steps cannot be skipped.");
  return {
    context,
    client,
    siteId,
    status,
    pack: templatePacks[run.template_key],
  };
}

export async function startOnboarding(form: FormData) {
  const context = await requireAuthorization("organization:update");
  const packKey = value(form, "templateKey");
  const siteName = value(form, "siteName");
  const hostname = normalizeHostname(value(form, "hostname"));
  if (!isTemplatePackKey(packKey)) return fail("", "Choose a template pack.");
  if (siteName.length < 2 || siteName.length > 120)
    return fail("", "Site name must be 2 to 120 characters.");
  if (!hostname) return fail("", "Enter a hostname such as www.example.com.");
  const client = await createClient();
  const { data: siteId, error } = await client.rpc("start_onboarding", {
    p_organization_id: context.activeMembership.organization_id,
    p_site_name: siteName,
    p_public_name: value(form, "publicName") || siteName,
    p_template_key: packKey,
  });
  if (error || !siteId)
    return fail("", "The site could not be created. Nothing was changed.");
  const expiresAt = thirtyDays();
  const domain = await client.rpc("add_preview_domain", {
    p_site_id: siteId,
    p_hostname: hostname,
    p_expires_at: expiresAt,
  });
  const key = await client.rpc("create_site_key", {
    p_site_id: siteId,
    p_environment: "preview",
    p_expires_at: expiresAt,
  });
  if (domain.error || key.error)
    fail(siteId, "Site created, but the install key failed. Retry the step.");
  done(siteId, "Site created with a 30-day preview domain and install key.");
}

export async function retrySiteInstall(form: FormData) {
  const { client, siteId, status } = await runFor(
    form,
    "site",
    "organization:update",
  );
  const hostname = normalizeHostname(value(form, "hostname"));
  if (status.site) done(siteId, "Site step is already complete.");
  if (!hostname) fail(siteId, "Enter a hostname such as www.example.com.");
  const expiresAt = thirtyDays();
  const { count } = await client
    .from("domains")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId);
  if (!count)
    await client.rpc("add_preview_domain", {
      p_site_id: siteId,
      p_hostname: hostname as string,
      p_expires_at: expiresAt,
    });
  const { error } = await client.rpc("create_site_key", {
    p_site_id: siteId,
    p_environment: "preview",
    p_expires_at: expiresAt,
  });
  if (error) fail(siteId, "Install key could not be created.");
  done(siteId, "Preview domain and install key are ready.");
}

export async function addPackKnowledge(form: FormData) {
  const { context, client, siteId, pack } = await runFor(
    form,
    "knowledge",
    "knowledge:manage",
  );
  const text = value(form, "text");
  if (text.length < 20 || Buffer.byteLength(text) > 1_048_576)
    fail(siteId, "Knowledge text must be at least 20 characters.");
  const hash = sha256(text);
  const { error } = await client.rpc("enqueue_knowledge_source", {
    p_organization_id: context.activeMembership.organization_id,
    p_site_id: siteId,
    p_source_type: "manual",
    p_name: pack.knowledge.name,
    p_source_key: canonicalSourceKey(`manual:${hash}`),
    p_content_sha256: hash,
    p_input_text: text,
    p_max_attempts: 3,
  });
  if (error)
    fail(siteId, "Knowledge could not be queued. Nothing was changed.");
  done(siteId, "Knowledge queued for ingestion. Approve it when it is ready.");
}

export async function approvePackKnowledge(form: FormData) {
  const { client, siteId } = await runFor(
    form,
    "knowledge",
    "knowledge:manage",
  );
  const sourceId = value(form, "sourceId");
  if (!uuid.test(sourceId)) fail(siteId, "Choose a source to approve.");
  const { error } = await client.rpc("set_knowledge_source_lifecycle", {
    p_source_id: sourceId,
    p_publication_status: "approved",
  });
  if (error)
    fail(siteId, "Only a ready and fresh source can be approved. Retry later.");
  done(siteId, "Knowledge approved. The agent may cite it.");
}

export async function savePackAgent(form: FormData) {
  const { client, siteId, pack } = await runFor(form, "agent", "agent:manage");
  const agentName = value(form, "agentName") || pack.agent.agentName;
  const welcomeMessage =
    value(form, "welcomeMessage") || pack.agent.welcomeMessage;
  if (agentName.length < 2 || agentName.length > 80)
    fail(siteId, "Agent name must be 2 to 80 characters.");
  if (welcomeMessage.length < 10 || welcomeMessage.length > 500)
    fail(siteId, "Welcome message must be 10 to 500 characters.");
  const [{ data: sources }, { data: agent }] = await Promise.all([
    client
      .from("knowledge_sources")
      .select("id")
      .eq("site_id", siteId)
      .eq("publication_status", "approved"),
    client
      .from("agents")
      .select("draft_version_id")
      .eq("site_id", siteId)
      .maybeSingle(),
  ]);
  const { error } = await client.rpc("save_agent_draft", {
    p_site_id: siteId,
    p_expected_draft_id: (agent?.draft_version_id ?? null) as string,
    p_agent_name: agentName,
    p_tone: pack.agent.tone,
    p_welcome_message: welcomeMessage,
    p_forbidden_topics: pack.agent.forbiddenTopics,
    p_handoff_policy: pack.agent.handoffPolicy,
    p_provider: packRuntimeDefaults.provider,
    p_model: packRuntimeDefaults.model,
    p_per_call_cost_limit_micros: packRuntimeDefaults.perCallCostLimitMicros,
    p_daily_cost_limit_micros: packRuntimeDefaults.dailyCostLimitMicros,
    p_rate_limit_per_minute: packRuntimeDefaults.rateLimitPerMinute,
    p_source_ids: (sources ?? []).map((source) => source.id),
  });
  if (error)
    fail(
      siteId,
      error.code === "40001"
        ? "The draft changed in another tab. Reload and retry."
        : "Agent draft could not be saved.",
    );
  done(siteId, "Agent draft saved. Production is unchanged until publish.");
}

export async function publishPackSchema(form: FormData) {
  const { client, siteId, pack } = await runFor(
    form,
    "schema",
    "conversion:manage",
  );
  const { data: existing } = await client
    .from("conversion_schemas")
    .select("id, draft_version_id")
    .eq("site_id", siteId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  const { data: versionId, error } = await client.rpc(
    "save_conversion_schema_draft",
    {
      p_site_id: siteId,
      p_schema_id: (existing?.id ?? null) as string,
      p_expected_draft_id: (existing?.draft_version_id ?? null) as string,
      p_name: pack.schema.title,
      p_definition: pack.schema,
    },
  );
  if (error || !versionId) return fail(siteId, "Lead form could not be saved.");
  const { data: version } = await client
    .from("conversion_schema_versions")
    .select("schema_id")
    .eq("id", versionId)
    .single();
  const published = await client.rpc("publish_conversion_schema_version", {
    p_schema_id: version?.schema_id ?? "",
    p_version_id: versionId,
  });
  if (published.error) fail(siteId, "Lead form could not be published.");
  done(siteId, "Lead form published from the template pack.");
}

export async function publishPackResult(form: FormData) {
  const { client, siteId, pack } = await runFor(
    form,
    "result",
    "conversion:manage",
  );
  const { data: existing } = await client
    .from("result_templates")
    .select("id, draft_version_id")
    .eq("site_id", siteId)
    .eq("template_key", pack.result.templateKey)
    .maybeSingle();
  const { data: versionId, error } = await client.rpc(
    "save_result_template_draft",
    {
      p_site_id: siteId,
      p_template_id: (existing?.id ?? null) as string,
      p_expected_draft_id: (existing?.draft_version_id ?? null) as string,
      p_template_key: pack.result.templateKey,
      p_name: pack.result.name,
      p_vertical: pack.result.definition.vertical,
      p_definition: pack.result.definition,
    },
  );
  if (error || !versionId)
    return fail(siteId, "Instant result could not be saved.");
  const { data: version } = await client
    .from("result_template_versions")
    .select("template_id")
    .eq("id", versionId)
    .single();
  const published = await client.rpc("publish_result_template_version", {
    p_template_id: version?.template_id ?? "",
    p_version_id: versionId,
  });
  if (published.error) fail(siteId, "Instant result could not be published.");
  done(siteId, "Instant result template published.");
}

export async function configureRoute(form: FormData) {
  const { client, siteId } = await runFor(form, "route", "agent:manage");
  const handoffUrl = validHandoffUrl(value(form, "handoffUrl"));
  if (!handoffUrl) fail(siteId, "Enter an https address for human handoff.");
  const { error } = await client.rpc("configure_onboarding_route", {
    p_site_id: siteId,
    p_handoff_url: handoffUrl as string,
  });
  if (error) fail(siteId, "Routing could not be saved.");
  done(siteId, "Routing rubric and human handoff destination saved.");
}

export async function runOnboardingPreview(form: FormData) {
  const { context, client, siteId } = await runFor(
    form,
    "test",
    "agent:manage",
  );
  const message = value(form, "message");
  if (!message || message.length > 1000)
    fail(siteId, "Enter a test message up to 1000 characters.");
  const { data: agent } = await client
    .from("agents")
    .select("draft_version_id")
    .eq("site_id", siteId)
    .maybeSingle();
  const version = agent?.draft_version_id
    ? await loadAgentVersion(client, agent.draft_version_id)
    : null;
  if (!version || version.state !== "draft")
    return fail(siteId, "Save an agent draft before testing.");
  const preview = simulateAgentPreview(version, message);
  // Evidence is written server-side only; a browser cannot record a pass.
  const { error } = await createAdminClient().rpc("record_onboarding_preview", {
    p_site_id: siteId,
    p_actor_user_id: context.user.id,
    p_agent_version_id: version.id,
    p_prompt: message,
    p_reply: preview.reply,
    p_handoff_offered: preview.handoff,
  });
  if (error) fail(siteId, "Preview evidence could not be stored.");
  done(siteId, "Preview stored as evidence.");
}

export async function publishOnboarding(form: FormData) {
  const { client, siteId } = await runFor(form, "publish", "agent:manage");
  const { error } = await client.rpc("publish_onboarding", {
    p_site_id: siteId,
  });
  if (error)
    fail(
      siteId,
      error.code === "55000"
        ? missingStepMessage(error.details ?? undefined)
        : "Publish failed. The previous state is unchanged.",
    );
  done(siteId, "Published. The widget now answers with this agent.");
}
