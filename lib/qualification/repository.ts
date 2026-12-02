import "server-only";

import { createHash } from "node:crypto";

import type { Json } from "@/db/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

import { DEFAULT_RUBRIC, qualifyLead } from "./score";
import type {
  QualificationCriterion,
  QualificationResult,
  QualificationRubric,
  RouteKind,
} from "./types";

const stable = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, stable(item)]),
    );
  return value;
};

const hash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(stable(value)))
    .digest("hex");

function parseRubric(
  key: string,
  version: number,
  criteria: unknown,
  thresholds: unknown,
): QualificationRubric {
  if (!Array.isArray(criteria) || !thresholds || typeof thresholds !== "object")
    return { ...DEFAULT_RUBRIC, key, version };
  const parsed = criteria.filter((item): item is QualificationCriterion => {
    if (!item || typeof item !== "object") return false;
    const row = item as Partial<QualificationCriterion>;
    return (
      ["need", "budget", "timeline", "authority", "engagement"].includes(
        row.key ?? "",
      ) &&
      Number.isInteger(row.weight) &&
      (row.weight ?? 0) > 0 &&
      Array.isArray(row.fields) &&
      row.fields.every((field) => typeof field === "string") &&
      typeof row.required === "boolean"
    );
  });
  const limits = thresholds as Record<string, unknown>;
  const qualified = Number(limits.qualified);
  const promising = Number(limits.promising);
  if (
    parsed.length !== criteria.length ||
    parsed.reduce((sum, item) => sum + item.weight, 0) !== 100 ||
    !Number.isInteger(qualified) ||
    !Number.isInteger(promising) ||
    qualified <= promising
  )
    return { ...DEFAULT_RUBRIC, key, version };
  return {
    key,
    version,
    criteria: parsed,
    thresholds: { qualified, promising },
  };
}

export type StoredQualification = QualificationResult & {
  id: string;
  rubricKey: string;
  rubricVersion: number;
  narrativeSummary: string | null;
  createdAt: string;
  selectedRoute: RouteKind | null;
};

export async function ensureQualification(
  conversationId: string,
): Promise<StoredQualification | null> {
  const admin = createAdminClient();
  const { data: conversation, error: conversationError } = await admin
    .from("conversations")
    .select("id, organization_id, site_id, lead_context, summary")
    .eq("id", conversationId)
    .maybeSingle();
  if (conversationError) throw conversationError;
  if (!conversation) return null;
  const { data: versionId, error: rubricError } = await admin.rpc(
    "ensure_default_qualification_rubric",
    {
      p_organization_id: conversation.organization_id,
      p_site_id: conversation.site_id,
    },
  );
  if (rubricError || !versionId)
    throw rubricError ?? new Error("qualification_rubric_missing");
  const { data: version, error: versionError } = await admin
    .from("qualification_rubric_versions")
    .select(
      "id, version, criteria, thresholds, qualification_rubrics!inner(rubric_key)",
    )
    .eq("id", versionId)
    .single();
  if (versionError) throw versionError;
  const rubricRelation = version.qualification_rubrics as unknown as {
    rubric_key: string;
  };
  const rubric = parseRubric(
    rubricRelation.rubric_key,
    version.version,
    version.criteria,
    version.thresholds,
  );
  const { data: session, error: sessionError } = await admin
    .from("conversion_sessions")
    .select("id, answers, consent_receipts")
    .eq("conversation_id", conversation.id)
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (sessionError) throw sessionError;
  const { data: fields, error: fieldsError } = session
    ? await admin
        .from("conversion_session_fields")
        .select("field_id, value")
        .eq("session_id", session.id)
        .eq("status", "confirmed")
    : { data: [], error: null };
  if (fieldsError) throw fieldsError;
  const confirmedFields = Object.fromEntries(
    (fields ?? []).map((field) => [field.field_id, field.value]),
  );
  const sourceInput = {
    leadContext: conversation.lead_context,
    answers: session?.answers,
    confirmedFields,
    consentReceipts: session?.consent_receipts,
  };
  const result = qualifyLead(rubric, {
    ...sourceInput,
    narrativeSummary: conversation.summary,
  });
  const inputHash = hash(sourceInput);
  const { data: qualificationId, error: createError } = await admin.rpc(
    "record_lead_qualification",
    {
      p_conversation_id: conversation.id,
      p_rubric_version_id: version.id,
      p_input_hash: inputHash,
      p_score: result.score,
      p_band: result.band,
      p_reason_codes: result.reasonCodes as Json,
      p_evidence: result.evidence as unknown as Json,
      p_dossier: result.dossier as unknown as Json,
      p_narrative_summary: conversation.summary ?? "",
      p_recommended_route: result.recommendedRoute,
      p_allowed_routes: result.allowedRoutes as Json,
    },
  );
  if (createError || !qualificationId)
    throw createError ?? new Error("qualification_not_recorded");
  const [{ data: stored, error: storedError }, { data: route }] =
    await Promise.all([
      admin
        .from("lead_qualifications")
        .select("created_at, narrative_summary")
        .eq("id", qualificationId)
        .single(),
      admin
        .from("lead_route_decisions")
        .select("route")
        .eq("qualification_id", qualificationId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  if (storedError) throw storedError;
  return {
    ...result,
    id: qualificationId,
    rubricKey: rubric.key,
    rubricVersion: rubric.version,
    narrativeSummary: stored.narrative_summary,
    createdAt: stored.created_at,
    selectedRoute: (route?.route as RouteKind | undefined) ?? null,
  };
}
