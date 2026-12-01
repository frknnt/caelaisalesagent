import "server-only";

import type { Json } from "@/db/database.types";
import {
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  extractCandidates,
  type ModelComplete,
  type VisitorText,
} from "./extract";
import {
  criticalFieldIds,
  isPrefillable,
  fieldValueError,
  sameValue,
  type FieldSource,
  type FieldStateMap,
  type FieldStatus,
  type FieldValue,
} from "./fields";
import { mergeCandidates, type FieldWrite } from "./merge";

export type SessionFieldContext = {
  sessionId: string;
  organizationId: string;
  siteId: string;
  status: string;
  conversationId: string | null;
  definition: ConversionSchemaDefinition;
  fields: FieldStateMap;
};

export type PublicFieldState = {
  fields: FieldStateMap;
  critical: string[];
};

const VISITOR_TEXT_LIMIT = 100;

export async function loadSessionFields(
  sessionId: string,
): Promise<SessionFieldContext | null> {
  const admin = createAdminClient();
  const { data: session, error } = await admin
    .from("conversion_sessions")
    .select(
      "id, organization_id, site_id, status, conversation_id, schema_version_id",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!session) return null;
  const { data: version, error: versionError } = await admin
    .from("conversion_schema_versions")
    .select("definition")
    .eq("id", session.schema_version_id)
    .maybeSingle();
  if (versionError) throw versionError;
  const checked = validateSchemaDefinition(version?.definition);
  if (!checked.ok) return null;
  const { data: rows, error: rowsError } = await admin
    .from("conversion_session_fields")
    .select("field_id, value, source, confidence, status, updated_at")
    .eq("session_id", session.id);
  if (rowsError) throw rowsError;
  const fields: FieldStateMap = {};
  for (const row of rows ?? [])
    fields[row.field_id] = {
      value: row.value as FieldValue,
      source: row.source as FieldSource,
      confidence: Number(row.confidence),
      status: row.status as FieldStatus,
      updatedAt: row.updated_at,
    };
  return {
    sessionId: session.id,
    organizationId: session.organization_id,
    siteId: session.site_id,
    status: session.status,
    conversationId: session.conversation_id,
    definition: checked.value,
    fields,
  };
}

export function publicState(context: SessionFieldContext): PublicFieldState {
  return {
    fields: context.fields,
    critical: criticalFieldIds(context.definition),
  };
}

async function saveWrites(sessionId: string, writes: FieldWrite[]) {
  if (writes.length === 0) return;
  const { error } = await createAdminClient().rpc(
    "save_conversion_session_fields",
    { p_session_id: sessionId, p_fields: writes as unknown as Json },
  );
  if (error) throw error;
}

async function visitorTexts(conversationId: string): Promise<VisitorText[]> {
  const { data, error } = await createAdminClient()
    .from("messages")
    .select("body, created_at")
    .eq("conversation_id", conversationId)
    .eq("role", "visitor")
    .order("created_at", { ascending: false })
    .limit(VISITOR_TEXT_LIMIT);
  if (error) throw error;
  return (data ?? [])
    .reverse()
    .map((row) => ({ body: row.body, createdAt: row.created_at }));
}

/**
 * Links the session to the visitor's own conversation (same site, enforced in
 * SQL) and stores what the conversation newly says as suggestions.
 */
export async function prefillFromConversation(input: {
  sessionId: string;
  conversationId: string;
  complete?: ModelComplete;
}) {
  const context = await loadSessionFields(input.sessionId);
  if (!context || context.status !== "open") return null;
  if (context.conversationId !== input.conversationId) {
    const { error } = await createAdminClient().rpc(
      "link_conversion_session_conversation",
      {
        p_session_id: input.sessionId,
        p_conversation_id: input.conversationId,
      },
    );
    if (error) return null;
  }
  const candidates = await extractCandidates(
    context.definition,
    await visitorTexts(input.conversationId),
    input.complete,
  );
  const writes = mergeCandidates(context.fields, candidates);
  await saveWrites(input.sessionId, writes);
  return writes.length ? await loadSessionFields(input.sessionId) : context;
}

export type VisitorFieldAction =
  | { action: "set"; fieldId: string; value: unknown }
  | { action: "reject"; fieldId: string }
  | { action: "confirm"; fieldId: string; value: unknown };

export type VisitorFieldResult =
  | { ok: true; context: SessionFieldContext }
  | { ok: false; status: number; error: string };

/** A form edit, a dismissed suggestion or a review confirmation. */
export async function applyVisitorFieldAction(
  sessionId: string,
  input: VisitorFieldAction,
): Promise<VisitorFieldResult> {
  const context = await loadSessionFields(sessionId);
  if (!context) return { ok: false, status: 404, error: "not_found" };
  if (context.status !== "open")
    return { ok: false, status: 409, error: "session_closed" };
  const field = context.definition.fields.find(
    (item) => item.id === input.fieldId,
  );
  if (!field || !isPrefillable(field))
    return { ok: false, status: 422, error: "invalid_field" };
  const stored = context.fields[field.id];
  if (input.action === "reject") {
    if (stored)
      await saveWrites(sessionId, [
        {
          fieldId: field.id,
          value: stored.value,
          source: stored.source,
          confidence: stored.confidence,
          status: "rejected",
        },
      ]);
  } else if (input.action === "set") {
    const invalid = fieldValueError(field, input.value);
    if (invalid) return { ok: false, status: 422, error: invalid };
    const accepted = stored && sameValue(stored.value, input.value);
    if (
      !accepted ||
      stored.status === "suggested" ||
      stored.status === "rejected"
    )
      await saveWrites(sessionId, [
        {
          fieldId: field.id,
          value: input.value as FieldValue,
          source: accepted ? stored.source : "visitor_form",
          confidence: accepted ? stored.confidence : 1,
          status: "provided",
        },
      ]);
  } else {
    const { data, error } = await createAdminClient().rpc(
      "confirm_conversion_session_field",
      {
        p_session_id: sessionId,
        p_field_id: field.id,
        p_value: input.value as Json,
      },
    );
    if (error) throw error;
    if (!data) return { ok: false, status: 409, error: "value_changed" };
  }
  const next = await loadSessionFields(sessionId);
  return next
    ? { ok: true, context: next }
    : { ok: false, status: 404, error: "not_found" };
}

/** Labels for the agent prompt: what the open form already knows and lacks. */
export async function formStateForConversation(conversationId: string) {
  const { data, error } = await createAdminClient()
    .from("conversion_sessions")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const context = await loadSessionFields(data.id);
  if (!context) return null;
  const known: string[] = [];
  const missing: string[] = [];
  for (const field of context.definition.fields.filter(isPrefillable)) {
    const state = context.fields[field.id];
    (state && state.status !== "rejected" ? known : missing).push(field.label);
  }
  return { known, missing };
}
