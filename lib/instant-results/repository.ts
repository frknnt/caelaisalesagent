import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { Json } from "@/db/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

import { generateInstantResult } from "./generator";
import type { InstantResult } from "./types";
import { validateResultTemplateDefinition } from "./types";

const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const fromRows = (
  result: {
    id: string;
    session_id: string;
    created_at: string;
    deterministic_sections: Json;
    ai_narrative: string;
    assumptions: Json;
    sources: Json;
    disclaimer: string;
    structure_hash: string;
  },
  template: { template_key: string; name: string; vertical: string },
  title: string,
): InstantResult => ({
  id: result.id,
  sessionId: result.session_id,
  templateKey: template.template_key,
  templateName: template.name,
  vertical: template.vertical as InstantResult["vertical"],
  title,
  sections:
    result.deterministic_sections as unknown as InstantResult["sections"],
  narrative: result.ai_narrative,
  assumptions: result.assumptions as unknown as string[],
  sources: result.sources as unknown as InstantResult["sources"],
  disclaimer: result.disclaimer,
  structureHash: result.structure_hash,
  createdAt: result.created_at,
});

export async function createResultForSession(input: {
  sessionId: string;
  templateKey: string;
  inputs?: unknown;
}) {
  const admin = createAdminClient();
  const { data: session, error: sessionError } = await admin
    .from("conversion_sessions")
    .select("id, site_id, status, answers")
    .eq("id", input.sessionId)
    .maybeSingle();
  if (sessionError) throw sessionError;
  if (!session || !["open", "submitted"].includes(session.status)) return null;
  const { data: template, error: templateError } = await admin
    .from("result_templates")
    .select("id, template_key, name, vertical, published_version_id")
    .eq("site_id", session.site_id)
    .eq("template_key", input.templateKey)
    .maybeSingle();
  if (templateError) throw templateError;
  if (!template?.published_version_id) return null;
  const { data: version, error: versionError } = await admin
    .from("result_template_versions")
    .select("definition")
    .eq("id", template.published_version_id)
    .eq("template_id", template.id)
    .eq("state", "published")
    .maybeSingle();
  if (versionError) throw versionError;
  const definition = validateResultTemplateDefinition(version?.definition);
  if (!definition) return null;
  const raw =
    input.inputs && typeof input.inputs === "object"
      ? input.inputs
      : (session.answers ?? {});
  const generated = await generateInstantResult({
    definition,
    rawInputs: raw,
  });
  const { data: resultId, error: createError } = await admin.rpc(
    "create_instant_result",
    {
      p_assumptions: generated.assumptions as Json,
      p_disclaimer: generated.disclaimer,
      p_inputs: generated.minimizedInputs as Json,
      p_narrative: generated.narrative,
      p_sections: generated.sections as unknown as Json,
      p_session_id: input.sessionId,
      p_sources: generated.sources as unknown as Json,
      p_structure_hash: generated.structureHash,
      p_template_key: input.templateKey,
    },
  );
  if (createError || !resultId)
    throw createError ?? new Error("instant_result_not_created");
  return getResult(resultId);
}

export async function getResult(resultId: string) {
  const admin = createAdminClient();
  const { data: result, error } = await admin
    .from("instant_results")
    .select(
      "id, session_id, created_at, deterministic_sections, ai_narrative, assumptions, sources, disclaimer, structure_hash, template_id, template_version_id",
    )
    .eq("id", resultId)
    .maybeSingle();
  if (error) throw error;
  if (!result) return null;
  const { data: template, error: templateError } = await admin
    .from("result_templates")
    .select("template_key, name, vertical")
    .eq("id", result.template_id)
    .maybeSingle();
  if (templateError) throw templateError;
  if (!template) return null;
  const { data: version } = await admin
    .from("result_template_versions")
    .select("definition")
    .eq("id", result.template_version_id)
    .maybeSingle();
  const definition = validateResultTemplateDefinition(version?.definition);
  if (!definition) return null;
  return fromRows(result, template, definition.title);
}

export async function createResultShare(resultId: string, now = new Date()) {
  const admin = createAdminClient();
  const result = await getResult(resultId);
  if (!result) return null;
  const { data: tenant } = await admin
    .from("instant_results")
    .select("organization_id, site_id")
    .eq("id", resultId)
    .single();
  if (!tenant) return null;
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const { error } = await admin.from("instant_result_shares").insert({
    result_id: resultId,
    organization_id: tenant.organization_id,
    site_id: tenant.site_id,
    token_hash: tokenHash(token),
    expires_at: expiresAt.toISOString(),
  });
  if (error) throw error;
  await recordDelivery(resultId, "share");
  return { token, expiresAt: expiresAt.toISOString() };
}

export async function getSharedResult(token: string, now = new Date()) {
  if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data: share, error } = await admin
    .from("instant_result_shares")
    .select("result_id, expires_at, revoked_at")
    .eq("token_hash", tokenHash(token))
    .maybeSingle();
  if (error) throw error;
  if (!share || share.revoked_at || new Date(share.expires_at) <= now)
    return null;
  return getResult(share.result_id);
}

export async function recordDelivery(
  resultId: string,
  channel: "download" | "share" | "email",
  email?: { recipient: string; consentedAt: string; textVersion: string },
) {
  const admin = createAdminClient();
  const { data: tenant, error: tenantError } = await admin
    .from("instant_results")
    .select("organization_id, site_id")
    .eq("id", resultId)
    .maybeSingle();
  if (tenantError) throw tenantError;
  if (!tenant) return false;
  const { error } = await admin.from("instant_result_deliveries").insert({
    result_id: resultId,
    organization_id: tenant.organization_id,
    site_id: tenant.site_id,
    channel,
    recipient_hash: email
      ? tokenHash(email.recipient.trim().toLowerCase())
      : null,
    consent_purpose: email ? "requested_result_email" : null,
    consent_text_version: email?.textVersion ?? null,
    consented_at: email?.consentedAt ?? null,
    consent_source: email ? "instant_result" : null,
    status: "accepted",
  });
  if (error) throw error;
  return true;
}
