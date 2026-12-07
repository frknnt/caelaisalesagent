"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import {
  migrateSchemaDefinition,
  validateSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { validateCanvas } from "@/lib/flow-canvas/analyze";
import { parseLayout } from "@/lib/flow-canvas/edit";
import { loadReferences, saveCanvasDraft } from "@/lib/flow-canvas/repository";
import { createClient } from "@/lib/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

/** Database error codes shown to the user; anything else is generic. */
const KNOWN = new Set([
  "flow_broken_connector",
  "flow_dead_end",
  "flow_unreachable_field",
  "flow_missing_result_template",
  "flow_missing_route",
  "flow_invalid_layout",
  "flow_permission_denied",
  "flow_template_not_available",
  "flow_template_scan_failed",
  "flow_template_integrity",
  "flow_review_permission_denied",
  "flow_review_own_template",
  "flow_review_not_pending",
  "flow_review_note_required",
  "flow_update_not_newer",
  "invalid_conversion_schema",
  "draft_conflict",
  "publish_conflict",
  "rollback_conflict",
]);

function failure(error: unknown) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  if (KNOWN.has(message)) return message;
  if (message.includes("duplicate key")) return "name_taken";
  return "action_failed";
}

function to(path: string, params: Record<string, string>): never {
  const query = new URLSearchParams(params).toString();
  redirect(`${path}?${query}`);
}

async function ownSite(organizationId: string, siteId: string) {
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

export async function saveCanvas(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const organizationId = context.activeMembership.organization_id;
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const expectedDraftId = value(formData, "expectedDraftId");
  const name = value(formData, "name");
  const back = { site: siteId, schema: schemaId };
  if (
    !(await ownSite(organizationId, siteId)) ||
    (schemaId && !UUID.test(schemaId)) ||
    (expectedDraftId && !UUID.test(expectedDraftId)) ||
    name.length < 2 ||
    name.length > 120
  )
    to("/app/flows", { ...back, notice: "invalid_input" });
  let payload: { definition?: unknown; layout?: unknown };
  try {
    payload = JSON.parse(value(formData, "payload"));
  } catch {
    return to("/app/flows", { ...back, notice: "invalid_input" });
  }
  const schema = validateSchemaDefinition(
    migrateSchemaDefinition(payload.definition),
  );
  const layout = parseLayout(payload.layout);
  if (!schema.ok)
    return to("/app/flows", { ...back, notice: "canvas_invalid" });
  const references = await loadReferences(organizationId, siteId);
  const { issues } = validateCanvas(schema.value, layout, references, siteId);
  // Connector health for roles that cannot read connectors is enforced by the
  // database; every other issue blocks the save here already.
  const blocking = issues.filter(
    (issue) =>
      issue.code !== "broken_connector" || references.connectorsVisible,
  );
  if (blocking.length)
    return to("/app/flows", { ...back, notice: "canvas_invalid" });
  let notice = "draft_saved";
  try {
    await saveCanvasDraft({
      siteId,
      schemaId: schemaId || null,
      expectedDraftId: expectedDraftId || null,
      name,
      definition: schema.value,
      layout,
    });
  } catch (error) {
    notice = failure(error);
  }
  revalidatePath("/app/flows");
  to("/app/flows", { ...back, notice });
}

export async function publishCanvas(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const versionId = value(formData, "versionId");
  if (!UUID.test(schemaId) || !UUID.test(versionId))
    to("/app/flows", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { error } = await client.rpc("publish_flow_canvas_version", {
    p_schema_id: schemaId,
    p_version_id: versionId,
  });
  revalidatePath("/app/flows");
  to("/app/flows", {
    site: siteId,
    schema: schemaId,
    notice: error ? failure(error) : "published",
  });
}

export async function rollbackCanvas(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const versionId = value(formData, "versionId");
  if (!UUID.test(schemaId) || !UUID.test(versionId))
    to("/app/flows", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { error } = await client.rpc("rollback_conversion_schema_version", {
    p_schema_id: schemaId,
    p_version_id: versionId,
  });
  revalidatePath("/app/flows");
  to("/app/flows", {
    site: siteId,
    schema: schemaId,
    notice: error ? failure(error) : "rolled_back",
  });
}

export async function shareTemplate(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const versionId = value(formData, "versionId");
  const templateId = value(formData, "templateId");
  const visibility = value(formData, "visibility");
  const name = value(formData, "templateName");
  if (
    !UUID.test(versionId) ||
    (templateId && !UUID.test(templateId)) ||
    (!templateId &&
      (!["private", "public"].includes(visibility) ||
        name.length < 2 ||
        name.length > 120))
  )
    to("/app/flows/marketplace", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { error } = templateId
    ? await client.rpc("submit_flow_template_version", {
        p_template_id: templateId,
        p_schema_version_id: versionId,
      })
    : await client.rpc("create_flow_template", {
        p_schema_version_id: versionId,
        p_name: name,
        p_description: value(formData, "description").slice(0, 500),
        p_visibility: visibility,
        p_partner_name: value(formData, "partnerName").slice(0, 80),
        p_partner_url: value(formData, "partnerUrl").slice(0, 300),
      });
  revalidatePath("/app/flows/marketplace");
  to("/app/flows/marketplace", {
    site: siteId,
    notice: error ? failure(error) : "template_submitted",
  });
}

export async function cloneTemplate(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const versionId = value(formData, "versionId");
  const schemaName = value(formData, "schemaName");
  if (
    !(await ownSite(context.activeMembership.organization_id, siteId)) ||
    !UUID.test(versionId) ||
    schemaName.length < 2 ||
    schemaName.length > 120
  )
    to("/app/flows/marketplace", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { data, error } = await client.rpc("clone_flow_template", {
    p_version_id: versionId,
    p_site_id: siteId,
    p_schema_name: schemaName,
  });
  revalidatePath("/app/flows");
  if (error)
    to("/app/flows/marketplace", { site: siteId, notice: failure(error) });
  to("/app/flows", { site: siteId, schema: String(data), notice: "cloned" });
}

export async function applyTemplateUpdate(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const cloneId = value(formData, "cloneId");
  const versionId = value(formData, "versionId");
  const schemaId = value(formData, "schemaId");
  if (!UUID.test(cloneId) || !UUID.test(versionId))
    to("/app/flows/marketplace", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { error } = await client.rpc("apply_flow_template_update", {
    p_clone_id: cloneId,
    p_version_id: versionId,
  });
  revalidatePath("/app/flows");
  if (error)
    to("/app/flows/marketplace", { site: siteId, notice: failure(error) });
  to("/app/flows", {
    site: siteId,
    schema: schemaId,
    notice: "update_applied",
  });
}

export async function reviewTemplate(formData: FormData) {
  await requireAuthorization("content:read");
  const siteId = value(formData, "siteId");
  const versionId = value(formData, "versionId");
  const decision = value(formData, "decision");
  const note = value(formData, "note");
  if (!UUID.test(versionId) || !["approved", "rejected"].includes(decision))
    to("/app/flows/marketplace", { site: siteId, notice: "invalid_input" });
  const client = await createClient();
  const { error } = await client.rpc("review_flow_template_version", {
    p_version_id: versionId,
    p_decision: decision,
    p_note: note,
  });
  revalidatePath("/app/flows/marketplace");
  to("/app/flows/marketplace", {
    site: siteId,
    notice: error ? failure(error) : `review_${decision}`,
  });
}
