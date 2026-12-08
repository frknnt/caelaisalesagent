"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { supabaseBudgetLedger } from "@/lib/agent/supabase-budget";
import { loadAnalyticsReport } from "@/lib/analytics/repository";
import { requireAuthorization } from "@/lib/auth/guard";
import { generateImprovementDraft } from "@/lib/improvements/draft";
import {
  createProposal,
  loadPublishedSchemas,
} from "@/lib/improvements/repository";
import { analyzeBottlenecks } from "@/lib/improvements/suggestions";
import { IMPROVEMENT_PROMPT_VERSION } from "@/lib/improvements/types";
import { demoLlmAdapter } from "@/lib/llm/adapters/demo";
import { createLlmPort, readLlmConfig } from "@/lib/llm/config";
import { createLogger } from "@/lib/observability/logger";
import { readRequestContext } from "@/lib/observability/request-context";
import { supabaseLlmMetricsSink } from "@/lib/observability/supabase-sinks";
import { createClient } from "@/lib/supabase/server";

import { analysisWindow } from "./window";

/** Registered adapters. A real provider is added here and in the widget. */
const adapters = { demo: demoLlmAdapter };
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

/** Database error codes shown to the user; anything else is generic. */
const KNOWN = new Set([
  "improvement_high_risk_requires_admin",
  "improvement_risk_unacknowledged",
  "improvement_quality_failed",
  "improvement_proposal_stale",
  "improvement_draft_in_progress",
  "improvement_note_required",
  "improvement_rollback_unavailable",
  "improvement_transition_invalid",
  "improvement_permission_denied",
]);

const back = (siteId: string, notice: string): never =>
  redirect(
    `/app/improvements?site=${encodeURIComponent(siteId)}&notice=${encodeURIComponent(notice)}`,
  );

function failure(error: unknown) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  if (KNOWN.has(message)) return message;
  if (message.includes("duplicate key")) return "name_taken";
  return "action_failed";
}

async function siteOf(organizationId: string, siteId: string) {
  if (!UUID.test(siteId)) return false;
  const client = await createClient();
  const { data } = await client
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  return Boolean(data);
}

export async function generatePromptDraft(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const organizationId = context.activeMembership.organization_id;
  const siteId = value(formData, "siteId");
  const prompt = value(formData, "prompt");
  const schemaName = value(formData, "schemaName");
  if (!(await siteOf(organizationId, siteId))) back(siteId, "invalid_input");
  if (schemaName.length < 2 || schemaName.length > 120)
    back(siteId, "invalid_input");
  const config = readLlmConfig(process.env);
  const requestContext = readRequestContext(await headers());
  const logger = createLogger({ context: requestContext });
  if (!config.ok) return back(siteId, "draft_unavailable");
  let port;
  try {
    port = createLlmPort(config.value, adapters);
  } catch {
    logger.error("improvement.provider_unavailable", null);
    return back(siteId, "draft_unavailable");
  }
  const generated = await generateImprovementDraft({
    port,
    config: config.value,
    budget: supabaseBudgetLedger,
    metrics: supabaseLlmMetricsSink,
    logger,
    context: requestContext,
    tenant: { organizationId, siteId },
    prompt,
  });
  // No proposal row, no form: a failed or invalid generation leaves nothing.
  if (generated.status === "invalid") back(siteId, "draft_invalid");
  if (generated.status === "unavailable")
    back(
      siteId,
      generated.reason === "prompt_invalid"
        ? "prompt_invalid"
        : "draft_unavailable",
    );
  if (generated.status !== "ok") return;
  try {
    await createProposal({
      siteId,
      origin: "prompt_to_form",
      title: generated.draft.title,
      promptText: prompt,
      schemaId: null,
      schemaName,
      base: null,
      definition: generated.draft.schema,
      rubric: generated.draft.rubric,
      resultTemplate: generated.draft.resultTemplate,
      evidence: [],
      generator: generated.generator,
    });
  } catch (error) {
    back(siteId, failure(error));
  }
  revalidatePath("/app/improvements");
  back(siteId, "draft_created");
}

/** Re-runs the analysis on the server: the browser never supplies evidence. */
export async function createSuggestionDraft(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const organizationId = context.activeMembership.organization_id;
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const fieldKey = value(formData, "fieldKey");
  if (!(await siteOf(organizationId, siteId)) || !UUID.test(schemaId))
    back(siteId, "invalid_input");
  const schema = (await loadPublishedSchemas(siteId)).find(
    (item) => item.id === schemaId,
  );
  if (!schema) return back(siteId, "invalid_input");
  const window = analysisWindow(new Date());
  const report = await loadAnalyticsReport({
    organizationId,
    siteId,
    from: window.from,
    to: window.to,
  });
  const suggestion = analyzeBottlenecks({
    report,
    definition: schema.definition,
    window: window.label,
  }).find(
    (item) =>
      item.kind === "question" &&
      item.fieldKey === fieldKey &&
      item.proposedDefinition,
  );
  if (
    !suggestion ||
    suggestion.kind !== "question" ||
    !suggestion.proposedDefinition
  )
    return back(siteId, "suggestion_unavailable");
  try {
    await createProposal({
      siteId,
      origin: "analytics_suggestion",
      title:
        `${suggestion.action === "make_optional" ? "İsteğe bağlı yap" : "Daha sonra sor"}: ${suggestion.label}`.slice(
          0,
          160,
        ),
      promptText: null,
      schemaId: schema.id,
      schemaName: schema.name,
      base: schema.definition,
      definition: suggestion.proposedDefinition,
      rubric: null,
      resultTemplate: null,
      evidence: [suggestion.evidence],
      generator: {
        provider: "cael-analytics",
        model: "bottleneck-rules-v1",
        simulated: false,
        promptVersion: IMPROVEMENT_PROMPT_VERSION,
      },
    });
  } catch (error) {
    back(siteId, failure(error));
  }
  revalidatePath("/app/improvements");
  back(siteId, "draft_created");
}

function proposalInput(formData: FormData) {
  const siteId = value(formData, "siteId");
  const proposalId = value(formData, "proposalId");
  if (!UUID.test(siteId) || !UUID.test(proposalId))
    back(siteId, "invalid_input");
  return { siteId, proposalId, note: value(formData, "note").slice(0, 500) };
}

export async function publishProposal(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const { siteId, proposalId, note } = proposalInput(formData);
  const acknowledged = formData
    .getAll("acknowledge")
    .map(String)
    .filter((code) => /^[a-z][a-z_]{1,39}$/.test(code));
  const client = await createClient();
  const { error } = await client.rpc("publish_improvement_proposal", {
    p_proposal_id: proposalId,
    p_acknowledged_risks: acknowledged,
    p_note: note,
  });
  if (error) back(siteId, failure(error));
  revalidatePath("/app/improvements");
  revalidatePath("/app/conversions");
  back(siteId, "published");
}

export async function rejectProposal(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const { siteId, proposalId, note } = proposalInput(formData);
  const client = await createClient();
  const { error } = await client.rpc("reject_improvement_proposal", {
    p_proposal_id: proposalId,
    p_note: note,
  });
  if (error) back(siteId, failure(error));
  revalidatePath("/app/improvements");
  back(siteId, "rejected");
}

export async function rollbackProposal(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const { siteId, proposalId, note } = proposalInput(formData);
  const client = await createClient();
  const { error } = await client.rpc("rollback_improvement_proposal", {
    p_proposal_id: proposalId,
    p_note: note,
  });
  if (error) back(siteId, failure(error));
  revalidatePath("/app/improvements");
  revalidatePath("/app/conversions");
  back(siteId, "rolled_back");
}
