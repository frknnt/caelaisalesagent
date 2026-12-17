"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { loadAgentVersion } from "@/lib/agent-settings/repository";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import type { Permission } from "@/lib/auth/permissions";
import { canonicalSourceKey, sha256 } from "@/lib/knowledge/hash";
import { draftRuntime } from "@/lib/llm/registry";
import { normalizeHostname } from "@/lib/onboarding/steps";
import {
  isTemplatePackKey,
  packRuntimeDefaults,
  templatePacks,
} from "@/lib/onboarding/template-packs";
import { createClient } from "@/lib/supabase/server";
import {
  isAssistantLine,
  lineDefinitions,
} from "@/lib/workspace/assistant-line";
import {
  isAccent,
  isPlatformFor,
  normalizeWebsite,
  personalityDraft,
  widgetPositions,
  type WidgetPosition,
} from "@/lib/workspace/assistant-setup";

export type SetupFormState = { error: string | null };

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const text = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const failure = (error: string): SetupFormState => ({ error });

async function authorize(permission: Permission, message: string) {
  try {
    return { context: await requireAuthorization(permission) };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: message };
    throw error;
  }
}

async function queueText(
  organizationId: string,
  siteId: string,
  name: string,
  body: string,
) {
  const client = await createClient();
  const contentHash = sha256(body);
  const { error } = await client.rpc("enqueue_knowledge_source", {
    p_organization_id: organizationId,
    p_site_id: siteId,
    p_source_type: "manual",
    p_name: name,
    p_source_key: canonicalSourceKey(`manual:${contentHash}`),
    p_content_sha256: contentHash,
    p_max_attempts: 3,
    p_input_text: body,
  });
  return !error;
}

/** Step 1: creates the site with what the assistant should learn from. */
export async function startSetup(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "organization:update",
    "Temsilciyi yalnız çalışma alanı sahibi veya yöneticisi kurabilir.",
  );
  if (!auth.context) return failure(auth.error);
  const organizationId = auth.context.activeMembership.organization_id;

  const line = form.get("line");
  if (!isAssistantLine(line)) return failure("Önce işletme türünü seçin.");
  const platform = text(form, "platform") || null;
  if (platform && !isPlatformFor(line, platform))
    return failure("Listeden bir platform seçin.");
  const siteName = text(form, "siteName");
  if (siteName.length < 2 || siteName.length > 120)
    return failure("İşletme adı 2–120 karakter olmalıdır.");

  const source = text(form, "source");
  const website =
    source === "website" ? normalizeWebsite(text(form, "website")) : null;
  if (source === "website" && !website)
    return failure("example.com gibi geçerli bir web sitesi adresi girin.");
  const body = source === "text" ? text(form, "knowledge") : "";
  if (source === "text" && (body.length < 20 || body.length > 20_000))
    return failure("İşletmenizi anlatan en az 20 karakterlik bir metin girin.");
  if (source !== "website" && source !== "text")
    return failure("Temsilcinin nereden öğreneceğini seçin.");

  const client = await createClient();
  const { data: siteId, error } = await client.rpc("start_assistant_setup", {
    p_organization_id: organizationId,
    p_site_name: siteName,
    p_line: line,
    ...(platform ? { p_platform: platform } : {}),
    ...(website ? { p_website_url: website } : {}),
  });
  if (error || !siteId)
    return failure(
      error?.code === "23505"
        ? "Bu web sitesi başka bir kurulumda kayıtlı. Farklı bir adres deneyin."
        : "Temsilci oluşturulamadı. Hiçbir şey değiştirilmedi; tekrar deneyin.",
    );
  if (
    body &&
    !(await queueText(organizationId, siteId, "İşletme bilgileri", body))
  )
    return failure(
      "Temsilci oluşturuldu ancak metin kaydedilemedi. Bilgi sayfasından ekleyin.",
    );

  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=personality`);
}

async function setupFor(siteId: string) {
  const client = await createClient();
  const { data } = await client
    .from("assistant_setups")
    .select(
      "site_id, organization_id, line, role_description, conversation_starters, sites(name, widget_accent_color, widget_position)",
    )
    .eq("site_id", siteId)
    .maybeSingle();
  return data && isAssistantLine(data.line) && data.sites
    ? { ...data, line: data.line, site: data.sites }
    : null;
}

/** Step 2: the agent draft plus starters and the business description. */
export async function savePersonality(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "agent:manage",
    "Temsilciyi düzenleme yetkiniz yok.",
  );
  if (!auth.context) return failure(auth.error);
  const siteId = text(form, "siteId");
  const setup = uuid.test(siteId) ? await setupFor(siteId) : null;
  if (
    !setup ||
    setup.organization_id !== auth.context.activeMembership.organization_id
  )
    return failure("Kurulum bulunamadı.");

  const agentName = text(form, "agentName");
  const welcomeMessage = text(form, "welcomeMessage");
  const role = text(form, "role");
  const starters = form
    .getAll("starter")
    .map((item) => String(item).trim())
    .filter(Boolean);
  if (agentName.length < 2 || agentName.length > 80)
    return failure("Temsilci adı 2–80 karakter olmalıdır.");
  if (welcomeMessage.length < 10 || welcomeMessage.length > 500)
    return failure("Karşılama mesajı 10–500 karakter olmalıdır.");
  if (starters.length > 3 || starters.some((item) => item.length > 80))
    return failure("En fazla 3 başlatıcı, her biri en fazla 80 karakter.");
  if (role.length > 600)
    return failure("İşletme açıklaması en fazla 600 karakter olabilir.");

  const defaults = personalityDraft(setup.line, setup.site.name);
  const client = await createClient();
  const [{ data: sources }, { data: agent }] = await Promise.all([
    client
      .from("knowledge_sources")
      .select("id")
      .eq("site_id", siteId)
      .eq("publication_status", "approved"),
    client
      .from("agents")
      .select("draft_version_id, published_version_id")
      .eq("site_id", siteId)
      .maybeSingle(),
  ]);
  // Keep the tone and guard rails already chosen (a template pack or the
  // agent settings page); only a brand-new agent takes the line defaults.
  const current = agent?.draft_version_id
    ? await loadAgentVersion(client, agent.draft_version_id)
    : agent?.published_version_id
      ? await loadAgentVersion(client, agent.published_version_id)
      : null;
  const runtime = draftRuntime(packRuntimeDefaults);
  if (!runtime)
    return failure(
      "Model ayarları geçersiz. Lütfen destek ekibiyle iletişime geçin.",
    );
  const saved = await client.rpc("save_agent_draft", {
    p_site_id: siteId,
    p_expected_draft_id: (agent?.draft_version_id ?? null) as string,
    p_agent_name: agentName,
    p_tone: current?.tone ?? defaults.tone,
    p_welcome_message: welcomeMessage,
    p_forbidden_topics: current?.forbiddenTopics ?? defaults.forbiddenTopics,
    p_handoff_policy: current?.handoffPolicy ?? defaults.handoffPolicy,
    p_provider: runtime.provider,
    p_model: runtime.model,
    p_per_call_cost_limit_micros: runtime.perCallCostLimitMicros,
    p_daily_cost_limit_micros: runtime.dailyCostLimitMicros,
    p_rate_limit_per_minute: packRuntimeDefaults.rateLimitPerMinute,
    p_source_ids: (sources ?? []).map((source) => source.id),
  });
  if (saved.error)
    return failure(
      saved.error.code === "40001"
        ? "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin."
        : "Temsilci kaydedilemedi. Tekrar deneyin.",
    );
  const setupSaved = await client.rpc("save_assistant_setup", {
    p_site_id: siteId,
    p_starters: starters,
    p_role_description: role,
    p_accent_color: setup.site.widget_accent_color,
    p_widget_position: setup.site.widget_position,
  });
  if (setupSaved.error) return failure("Başlatıcılar kaydedilemedi.");
  // The description reaches answers as knowledge, after it is approved.
  if (role && role !== setup.role_description)
    await queueText(setup.organization_id, siteId, "İşletme açıklaması", role);

  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=look`);
}

/** Step 3: widget color and corner. */
export async function saveLook(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "agent:manage",
    "Görünümü düzenleme yetkiniz yok.",
  );
  if (!auth.context) return failure(auth.error);
  const siteId = text(form, "siteId");
  const setup = uuid.test(siteId) ? await setupFor(siteId) : null;
  if (
    !setup ||
    setup.organization_id !== auth.context.activeMembership.organization_id
  )
    return failure("Kurulum bulunamadı.");
  const accent = text(form, "accent").toLowerCase();
  const position = text(form, "position") as WidgetPosition;
  if (!isAccent(accent) || !widgetPositions.includes(position))
    return failure("Geçerli bir renk ve konum seçin.");

  const client = await createClient();
  const { error } = await client.rpc("save_assistant_setup", {
    p_site_id: siteId,
    p_starters: setup.conversation_starters,
    p_role_description: setup.role_description ?? "",
    p_accent_color: accent,
    p_widget_position: position,
  });
  if (error) return failure("Görünüm kaydedilemedi. Tekrar deneyin.");
  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=launch`);
}

/**
 * Step 4: put the reviewed draft live. "Kuruldu" is not set here: the setup
 * is marked installed only when the widget first loads on the site.
 */
export async function publishSetup(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "agent:manage",
    "Temsilciyi yayınlama yetkiniz yok.",
  );
  if (!auth.context) return failure(auth.error);
  const siteId = text(form, "siteId");
  const versionId = text(form, "versionId");
  const setup = uuid.test(siteId) ? await setupFor(siteId) : null;
  if (
    !setup ||
    setup.organization_id !== auth.context.activeMembership.organization_id ||
    !uuid.test(versionId)
  )
    return failure("Kurulum bulunamadı.");
  const client = await createClient();
  const { data: agent } = await client
    .from("agents")
    .select("id")
    .eq("site_id", siteId)
    .maybeSingle();
  if (!agent) return failure("Önce temsilcinin kişiliğini kaydedin.");
  const { error } = await client.rpc("publish_agent_version", {
    p_agent_id: agent.id,
    p_version_id: versionId,
  });
  if (error)
    return failure(
      error.code === "40001"
        ? "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin."
        : "Yayınlanamadı. Önceki durum değişmedi; tekrar deneyin.",
    );
  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=launch&phase=deploy`);
}

/**
 * Optional: start from a sector pack of the assistant's line. Saves the
 * pack's agent settings as the draft, queues its knowledge for approval and
 * publishes its lead form and instant result. The knowledge is a starting
 * text the owner approves on the Eğitim page before the agent can cite it.
 */
export async function applyTemplatePack(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "agent:manage",
    "Hazır paketi uygulama yetkiniz yok.",
  );
  if (!auth.context) return failure(auth.error);
  const siteId = text(form, "siteId");
  const packKey = text(form, "pack");
  const setup = uuid.test(siteId) ? await setupFor(siteId) : null;
  if (
    !setup ||
    setup.organization_id !== auth.context.activeMembership.organization_id
  )
    return failure("Kurulum bulunamadı.");
  if (
    !isTemplatePackKey(packKey) ||
    !lineDefinitions[setup.line].templatePacks.includes(packKey)
  )
    return failure("Bu hat için hazır paket bulunamadı.");
  const pack = templatePacks[packKey];
  const client = await createClient();

  if (
    !(await queueText(
      setup.organization_id,
      siteId,
      pack.knowledge.name,
      pack.knowledge.text,
    ))
  )
    return failure("Paket bilgisi kuyruğa alınamadı. Hiçbir şey değişmedi.");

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
  const runtime = draftRuntime(packRuntimeDefaults);
  if (!runtime)
    return failure(
      "Model ayarları geçersiz. Lütfen destek ekibiyle iletişime geçin.",
    );
  const saved = await client.rpc("save_agent_draft", {
    p_site_id: siteId,
    p_expected_draft_id: (agent?.draft_version_id ?? null) as string,
    p_agent_name: pack.agent.agentName,
    p_tone: pack.agent.tone,
    p_welcome_message: pack.agent.welcomeMessage,
    p_forbidden_topics: pack.agent.forbiddenTopics,
    p_handoff_policy: pack.agent.handoffPolicy,
    p_provider: runtime.provider,
    p_model: runtime.model,
    p_per_call_cost_limit_micros: runtime.perCallCostLimitMicros,
    p_daily_cost_limit_micros: runtime.dailyCostLimitMicros,
    p_rate_limit_per_minute: packRuntimeDefaults.rateLimitPerMinute,
    p_source_ids: (sources ?? []).map((source) => source.id),
  });
  if (saved.error)
    return failure(
      saved.error.code === "40001"
        ? "Taslak başka bir sekmede değişti. Sayfayı yenileyip tekrar deneyin."
        : "Paket ayarları kaydedilemedi.",
    );

  if (hasPermissionFor(auth.context.activeMembership.role)) {
    const schema = await client.rpc("save_conversion_schema_draft", {
      p_site_id: siteId,
      p_schema_id: null as unknown as string,
      p_expected_draft_id: null as unknown as string,
      p_name: pack.schema.title,
      p_definition: pack.schema,
    });
    if (!schema.error && schema.data) {
      const { data: version } = await client
        .from("conversion_schema_versions")
        .select("schema_id")
        .eq("id", schema.data)
        .single();
      if (version)
        await client.rpc("publish_conversion_schema_version", {
          p_schema_id: version.schema_id,
          p_version_id: schema.data,
        });
    }
    const result = await client.rpc("save_result_template_draft", {
      p_site_id: siteId,
      p_template_id: null as unknown as string,
      p_expected_draft_id: null as unknown as string,
      p_template_key: pack.result.templateKey,
      p_name: pack.result.name,
      p_vertical: pack.result.definition.vertical,
      p_definition: pack.result.definition,
    });
    if (!result.error && result.data) {
      const { data: version } = await client
        .from("result_template_versions")
        .select("template_id")
        .eq("id", result.data)
        .single();
      if (version)
        await client.rpc("publish_result_template_version", {
          p_template_id: version.template_id,
          p_version_id: result.data,
        });
    }
  }

  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=personality&pack=${packKey}`);
}

function hasPermissionFor(role: string) {
  return role === "owner" || role === "admin" || role === "editor";
}

/**
 * A setup started without a website gets its preview domain and install key
 * here, so the install code can be shown.
 */
export async function addSetupWebsite(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const auth = await authorize(
    "organization:update",
    "Web sitesini yalnız çalışma alanı sahibi veya yöneticisi ekleyebilir.",
  );
  if (!auth.context) return failure(auth.error);
  const siteId = text(form, "siteId");
  const setup = uuid.test(siteId) ? await setupFor(siteId) : null;
  if (
    !setup ||
    setup.organization_id !== auth.context.activeMembership.organization_id
  )
    return failure("Kurulum bulunamadı.");
  const hostname = normalizeHostname(
    text(form, "hostname")
      .replace(/^https?:\/\//i, "")
      .split(/[/?#]/)[0] ?? "",
  );
  if (!hostname) return failure("www.ornek.com gibi bir alan adı girin.");
  const client = await createClient();
  const expiresAt = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const { count } = await client
    .from("domains")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId);
  if (!count) {
    const domain = await client.rpc("add_preview_domain", {
      p_site_id: siteId,
      p_hostname: hostname,
      p_expires_at: expiresAt,
    });
    if (domain.error) return failure("Alan adı eklenemedi. Tekrar deneyin.");
  }
  const key = await client.rpc("create_site_key", {
    p_site_id: siteId,
    p_environment: "preview",
    p_expires_at: expiresAt,
  });
  if (key.error) return failure("Kurulum kodu oluşturulamadı.");
  revalidatePath("/app", "layout");
  redirect(`/app/setup?site=${siteId}&step=launch&phase=deploy`);
}
