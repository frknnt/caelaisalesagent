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
  if (!uuid.test(siteId)) fail("", "Önce bir kurulum çalışması seçin.");
  const client = await createClient();
  const { data: run } = await client
    .from("onboarding_runs")
    .select("id, site_id, template_key, organization_id")
    .eq("site_id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!run || !isTemplatePackKey(run.template_key))
    return fail("", "Kurulum çalışması bulunamadı.");
  const { data: rawStatus, error } = await client.rpc("onboarding_status", {
    p_site_id: siteId,
  });
  if (error) fail(siteId, "Durum yüklenemedi. Hiçbir şey değiştirilmedi.");
  const status = parseOnboardingStatus(rawStatus);
  if (!canWorkOn(status, step))
    fail(siteId, "Önce önceki adımları tamamlayın. Adımlar atlanamaz.");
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
  if (!isTemplatePackKey(packKey)) return fail("", "Bir şablon paketi seçin.");
  if (siteName.length < 2 || siteName.length > 120)
    return fail("", "Site adı 2–120 karakter olmalıdır.");
  if (!hostname) return fail("", "www.example.com gibi bir alan adı girin.");
  const client = await createClient();
  const { data: siteId, error } = await client.rpc("start_onboarding", {
    p_organization_id: context.activeMembership.organization_id,
    p_site_name: siteName,
    p_public_name: value(form, "publicName") || siteName,
    p_template_key: packKey,
  });
  if (error || !siteId)
    return fail("", "Site oluşturulamadı. Hiçbir şey değiştirilmedi.");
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
    fail(
      siteId,
      "Site oluşturuldu ancak kurulum anahtarı oluşturulamadı. Adımı yeniden deneyin.",
    );
  done(
    siteId,
    "Site, 30 günlük önizleme alan adı ve kurulum anahtarıyla oluşturuldu.",
  );
}

export async function retrySiteInstall(form: FormData) {
  const { client, siteId, status } = await runFor(
    form,
    "site",
    "organization:update",
  );
  const hostname = normalizeHostname(value(form, "hostname"));
  if (status.site) done(siteId, "Site adımı zaten tamamlandı.");
  if (!hostname) fail(siteId, "www.example.com gibi bir alan adı girin.");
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
  if (error) fail(siteId, "Kurulum anahtarı oluşturulamadı.");
  done(siteId, "Önizleme alan adı ve kurulum anahtarı hazır.");
}

export async function addPackKnowledge(form: FormData) {
  const { context, client, siteId, pack } = await runFor(
    form,
    "knowledge",
    "knowledge:manage",
  );
  const text = value(form, "text");
  if (text.length < 20 || Buffer.byteLength(text) > 1_048_576)
    fail(siteId, "Bilgi metni en az 20 karakter olmalıdır.");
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
    fail(siteId, "Bilgi kuyruğa alınamadı. Hiçbir şey değiştirilmedi.");
  done(
    siteId,
    "Bilgi içeri aktarma kuyruğuna alındı. Hazır olduğunda onaylayın.",
  );
}

export async function approvePackKnowledge(form: FormData) {
  const { client, siteId } = await runFor(
    form,
    "knowledge",
    "knowledge:manage",
  );
  const sourceId = value(form, "sourceId");
  if (!uuid.test(sourceId)) fail(siteId, "Onaylamak için bir kaynak seçin.");
  const { error } = await client.rpc("set_knowledge_source_lifecycle", {
    p_source_id: sourceId,
    p_publication_status: "approved",
  });
  if (error)
    fail(
      siteId,
      "Yalnızca hazır ve güncel bir kaynak onaylanabilir. Daha sonra yeniden deneyin.",
    );
  done(siteId, "Bilgi onaylandı. AI temsilcisi bunu kaynak gösterebilir.");
}

export async function savePackAgent(form: FormData) {
  const { client, siteId, pack } = await runFor(form, "agent", "agent:manage");
  const agentName = value(form, "agentName") || pack.agent.agentName;
  const welcomeMessage =
    value(form, "welcomeMessage") || pack.agent.welcomeMessage;
  if (agentName.length < 2 || agentName.length > 80)
    fail(siteId, "AI temsilcisi adı 2–80 karakter olmalıdır.");
  if (welcomeMessage.length < 10 || welcomeMessage.length > 500)
    fail(siteId, "Karşılama mesajı 10–500 karakter olmalıdır.");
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
        ? "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin."
        : "AI temsilcisi taslağı kaydedilemedi.",
    );
  done(
    siteId,
    "AI temsilcisi taslağı kaydedildi. Yayınlanana kadar production değişmez.",
  );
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
  if (error || !versionId) return fail(siteId, "Müşteri formu kaydedilemedi.");
  const { data: version } = await client
    .from("conversion_schema_versions")
    .select("schema_id")
    .eq("id", versionId)
    .single();
  const published = await client.rpc("publish_conversion_schema_version", {
    p_schema_id: version?.schema_id ?? "",
    p_version_id: versionId,
  });
  if (published.error) fail(siteId, "Müşteri formu yayınlanamadı.");
  done(siteId, "Müşteri formu şablon paketinden yayınlandı.");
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
  if (error || !versionId) return fail(siteId, "Anlık sonuç kaydedilemedi.");
  const { data: version } = await client
    .from("result_template_versions")
    .select("template_id")
    .eq("id", versionId)
    .single();
  const published = await client.rpc("publish_result_template_version", {
    p_template_id: version?.template_id ?? "",
    p_version_id: versionId,
  });
  if (published.error) fail(siteId, "Anlık sonuç yayınlanamadı.");
  done(siteId, "Anlık sonuç şablonu yayınlandı.");
}

export async function configureRoute(form: FormData) {
  const { client, siteId } = await runFor(form, "route", "agent:manage");
  const handoffUrl = validHandoffUrl(value(form, "handoffUrl"));
  if (!handoffUrl) fail(siteId, "İnsan devri için bir https adresi girin.");
  const { error } = await client.rpc("configure_onboarding_route", {
    p_site_id: siteId,
    p_handoff_url: handoffUrl as string,
  });
  if (error) fail(siteId, "Yönlendirme kaydedilemedi.");
  done(siteId, "Yönlendirme ölçütleri ve insan devri hedefi kaydedildi.");
}

export async function runOnboardingPreview(form: FormData) {
  const { context, client, siteId } = await runFor(
    form,
    "test",
    "agent:manage",
  );
  const message = value(form, "message");
  if (!message || message.length > 1000)
    fail(siteId, "En fazla 1000 karakterlik bir test mesajı girin.");
  const { data: agent } = await client
    .from("agents")
    .select("draft_version_id")
    .eq("site_id", siteId)
    .maybeSingle();
  const version = agent?.draft_version_id
    ? await loadAgentVersion(client, agent.draft_version_id)
    : null;
  if (!version || version.state !== "draft")
    return fail(siteId, "Testten önce bir AI temsilcisi taslağı kaydedin.");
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
  if (error) fail(siteId, "Önizleme kanıtı kaydedilemedi.");
  done(siteId, "Önizleme kanıt olarak kaydedildi.");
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
        : "Yayınlama başarısız oldu. Önceki durum değişmedi.",
    );
  done(siteId, "Yayınlandı. Widget artık bu AI temsilcisiyle yanıt veriyor.");
}
