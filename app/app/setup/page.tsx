import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { loadAgentVersion } from "@/lib/agent-settings/repository";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { templatePacks } from "@/lib/onboarding/template-packs";
import { createClient } from "@/lib/supabase/server";
import {
  isAssistantLine,
  lineDefinitions,
  lineOrDefault,
} from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";
import {
  embedSnippet,
  isSetupStep,
  personalityDraft,
  platformName,
  widgetPositions,
  type WidgetPosition,
} from "@/lib/workspace/assistant-setup";

import { KnowledgeStep } from "./_components/KnowledgeStep";
import { LaunchStep, type LaunchCheck } from "./_components/LaunchStep";
import { LookStep } from "./_components/LookStep";
import { PackPicker } from "./_components/PackPicker";
import { PersonalityStep } from "./_components/PersonalityStep";

export const metadata: Metadata = {
  title: "Temsilci kurulumu",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/setup");
    throw error;
  }
  const membership = context.activeMembership;
  const params = await searchParams;
  const siteId = typeof params.site === "string" ? params.site : "";
  const requested = params.step;

  if (!uuid.test(siteId)) {
    const lineState = await loadAssistantLine(membership.organization_id);
    if (lineState.status === "error") throw new Error("setup_unavailable");
    const line = lineOrDefault(
      lineState.status === "chosen" ? lineState.line : undefined,
    );
    return (
      <KnowledgeStep
        line={line}
        lineLabel={lineDefinitions[line].label}
        defaultSiteName={membership.organization_name}
        canCreate={hasPermission(membership.role, "organization:update")}
      />
    );
  }

  const client = await createClient();
  const [
    { data: setup, error },
    { data: agent },
    { data: key },
    { data: domain },
    { count: approvedSources },
  ] = await Promise.all([
    client
      .from("assistant_setups")
      .select(
        "line, platform, website_url, conversation_starters, role_description, installed_at, sites(name, widget_accent_color, widget_position)",
      )
      .eq("site_id", siteId)
      .eq("organization_id", membership.organization_id)
      .maybeSingle(),
    client
      .from("agents")
      .select("draft_version_id, published_version_id")
      .eq("site_id", siteId)
      .maybeSingle(),
    client
      .from("site_keys")
      .select("public_key")
      .eq("site_id", siteId)
      .eq("environment", "preview")
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from("domains")
      .select("hostname")
      .eq("site_id", siteId)
      .eq("environment", "preview")
      .limit(1)
      .maybeSingle(),
    client
      .from("knowledge_sources")
      .select("id", { count: "exact", head: true })
      .eq("site_id", siteId)
      .eq("publication_status", "approved"),
  ]);
  if (error) throw new Error("setup_unavailable");
  if (!setup || !setup.sites || !isAssistantLine(setup.line))
    redirect("/app/setup");

  const site = setup.sites;
  const line = setup.line;
  // The draft is what the wizard edits; once everything is published the
  // live version stands in for it.
  const versionId = agent?.draft_version_id ?? agent?.published_version_id;
  const version = versionId ? await loadAgentVersion(client, versionId) : null;
  const draftId = agent?.draft_version_id ?? null;
  const published = Boolean(agent?.published_version_id);
  const draft = personalityDraft(line, site.name);
  const starters = setup.conversation_starters.length
    ? setup.conversation_starters
    : draft.starters;
  const position = (
    widgetPositions.includes(site.widget_position as WidgetPosition)
      ? site.widget_position
      : "bottom-right"
  ) as WidgetPosition;

  // Steps cannot be skipped: without a draft only personality is open.
  const step = !version
    ? "personality"
    : isSetupStep(requested) && requested !== "knowledge"
      ? requested
      : "personality";

  if (step === "personality") {
    const platform = platformName(line, setup.platform);
    const knowledgeNote = setup.website_url
      ? `${new URL(setup.website_url).hostname}: alan adı doğrulanınca taranır.`
      : "Bilgi metniniz işleniyor; Bilgi sayfasında onaylayın.";
    const packs = lineDefinitions[line].templatePacks.map((key) => ({
      key,
      label: templatePacks[key].label,
      summary: templatePacks[key].summary,
    }));
    return (
      <PersonalityStep
        key={version?.id ?? "new"}
        siteId={siteId}
        packs={
          hasPermission(membership.role, "agent:manage") && packs.length ? (
            <PackPicker
              siteId={siteId}
              packs={packs}
              applied={typeof params.pack === "string" ? params.pack : null}
            />
          ) : null
        }
        accent={site.widget_accent_color}
        knowledgeNote={
          platform ? `${platform} · ${knowledgeNote}` : knowledgeNote
        }
        initialValues={{
          agentName: version?.agentName ?? draft.agentName,
          welcomeMessage: version?.welcomeMessage ?? draft.welcomeMessage,
          starters,
          role: setup.role_description ?? draft.role,
        }}
      />
    );
  }
  if (!version) redirect(`/app/setup?site=${siteId}&step=personality`);
  if (step === "look")
    return (
      <LookStep
        siteId={siteId}
        name={version.agentName}
        welcome={version.welcomeMessage}
        starters={starters}
        initialAccent={site.widget_accent_color}
        initialPosition={position}
      />
    );

  const origin = (process.env.APP_BASE_URL ?? "").replace(/\/$/, "");
  const snippet = key && origin ? embedSnippet(origin, key.public_key) : null;
  const checks: LaunchCheck[] = [
    {
      label: "Kişilik ve karşılama mesajı kaydedildi",
      done: true,
    },
    approvedSources
      ? {
          label: `${approvedSources} onaylı bilgi kaynağı`,
          done: true,
        }
      : {
          label: "Onaylı bilgi kaynağı yok",
          done: false,
          hint: "Temsilci onaylanmamış bilgiyi kullanmaz; o zamana kadar soruları ekibinize devreder. Eğitim sayfasında bilgiyi onaylayın.",
          href: "/app/knowledge",
        },
    snippet
      ? { label: "Kurulum kodu hazır", done: true }
      : {
          label: "Kurulum kodu yok",
          done: false,
          hint: "Yayından sonra alan adınızı ekleyince kod hazırlanır.",
        },
  ];
  return (
    <LaunchStep
      siteId={siteId}
      versionId={draftId}
      published={published}
      checks={checks}
      installedAt={setup.installed_at}
      canPublish={hasPermission(membership.role, "agent:manage")}
      initialPhase={!draftId || params.phase === "deploy" ? "deploy" : "test"}
      name={version.agentName}
      welcome={version.welcomeMessage}
      starters={starters}
      accent={site.widget_accent_color}
      snippet={snippet}
      hostname={domain?.hostname ?? null}
      canInstall={hasPermission(membership.role, "organization:update")}
    />
  );
}
