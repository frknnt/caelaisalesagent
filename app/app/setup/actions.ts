"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import type { Permission } from "@/lib/auth/permissions";
import { canonicalSourceKey, sha256 } from "@/lib/knowledge/hash";
import { packRuntimeDefaults } from "@/lib/onboarding/template-packs";
import { createClient } from "@/lib/supabase/server";
import { isAssistantLine } from "@/lib/workspace/assistant-line";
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
      .select("draft_version_id")
      .eq("site_id", siteId)
      .maybeSingle(),
  ]);
  const saved = await client.rpc("save_agent_draft", {
    p_site_id: siteId,
    p_expected_draft_id: (agent?.draft_version_id ?? null) as string,
    p_agent_name: agentName,
    p_tone: defaults.tone,
    p_welcome_message: welcomeMessage,
    p_forbidden_topics: defaults.forbiddenTopics,
    p_handoff_policy: defaults.handoffPolicy,
    p_provider: packRuntimeDefaults.provider,
    p_model: packRuntimeDefaults.model,
    p_per_call_cost_limit_micros: packRuntimeDefaults.perCallCostLimitMicros,
    p_daily_cost_limit_micros: packRuntimeDefaults.dailyCostLimitMicros,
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

/** "Done, it's on my site": recorded as the owner's statement. */
export async function markInstalled(
  _state: SetupFormState,
  form: FormData,
): Promise<SetupFormState> {
  const siteId = text(form, "siteId");
  if (!uuid.test(siteId)) return failure("Kurulum bulunamadı.");
  const auth = await authorize(
    "organization:update",
    "Bunu yalnız çalışma alanı sahibi veya yöneticisi işaretleyebilir.",
  );
  if (!auth.context) return failure(auth.error);
  const { error } = await (
    await createClient()
  ).rpc("mark_assistant_installed", { p_site_id: siteId });
  if (error) return failure("Kaydedilemedi. Tekrar deneyin.");
  revalidatePath("/app", "layout");
  redirect("/app");
}
