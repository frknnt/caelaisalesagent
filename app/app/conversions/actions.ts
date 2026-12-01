"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  migrateSchemaDefinition,
  validateSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const destination = (siteId: string, schemaId = "") =>
  `/app/conversions?site=${encodeURIComponent(siteId)}${schemaId ? `&schema=${encodeURIComponent(schemaId)}` : ""}`;
const fail = (siteId: string, schemaId: string, code: string): never =>
  redirect(
    `${destination(siteId, schemaId)}&error=${encodeURIComponent(code)}`,
  );

export async function saveConversionDraft(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const expectedDraftId = value(formData, "expectedDraftId");
  const name = value(formData, "name");
  if (
    !uuid.test(siteId) ||
    (schemaId && !uuid.test(schemaId)) ||
    (expectedDraftId && !uuid.test(expectedDraftId)) ||
    name.length < 2 ||
    name.length > 120
  )
    fail(siteId, schemaId, "INVALID_INPUT");
  let parsed: unknown;
  try {
    parsed = JSON.parse(value(formData, "schemaJson"));
  } catch {
    fail(siteId, schemaId, "INVALID_SCHEMA_JSON");
  }
  const validated = validateSchemaDefinition(migrateSchemaDefinition(parsed));
  if (!validated.ok) {
    return fail(
      siteId,
      schemaId,
      `INVALID_SCHEMA:${validated.errors[0] ?? "UNKNOWN"}`,
    );
  }
  const definition = validated.value;
  const client = await createClient();
  const { data: site } = await client
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!site) fail(siteId, schemaId, "SITE_NOT_FOUND");
  const { data, error } = await client.rpc("save_conversion_schema_draft", {
    p_site_id: siteId,
    p_schema_id: (schemaId || null) as never,
    p_expected_draft_id: (expectedDraftId || null) as never,
    p_name: name,
    p_definition: definition,
  });
  if (error || !data)
    return fail(
      siteId,
      schemaId,
      error?.code === "40001" ? "DRAFT_CONFLICT" : "SAVE_FAILED",
    );
  const { data: saved } = await client
    .from("conversion_schema_versions")
    .select("schema_id")
    .eq("id", data)
    .single();
  revalidatePath("/app/conversions");
  redirect(
    `${destination(siteId, saved?.schema_id ?? schemaId)}&notice=draft-saved`,
  );
}

async function target(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const siteId = value(formData, "siteId");
  const schemaId = value(formData, "schemaId");
  const versionId = value(formData, "versionId");
  if (![siteId, schemaId, versionId].every((id) => uuid.test(id)))
    fail(siteId, schemaId, "INVALID_ACTION");
  const client = await createClient();
  const { data: schema } = await client
    .from("conversion_schemas")
    .select("id")
    .eq("id", schemaId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (!schema) fail(siteId, schemaId, "SCHEMA_NOT_FOUND");
  return { client, siteId, schemaId, versionId };
}

export async function publishConversionVersion(formData: FormData) {
  const item = await target(formData);
  const { error } = await item.client.rpc("publish_conversion_schema_version", {
    p_schema_id: item.schemaId,
    p_version_id: item.versionId,
  });
  if (error)
    fail(
      item.siteId,
      item.schemaId,
      error.code === "40001" ? "PUBLISH_CONFLICT" : "PUBLISH_FAILED",
    );
  revalidatePath("/app/conversions");
  redirect(`${destination(item.siteId, item.schemaId)}&notice=published`);
}

export async function rollbackConversionVersion(formData: FormData) {
  const item = await target(formData);
  const { error } = await item.client.rpc(
    "rollback_conversion_schema_version",
    { p_schema_id: item.schemaId, p_version_id: item.versionId },
  );
  if (error)
    fail(
      item.siteId,
      item.schemaId,
      error.code === "40001" ? "ROLLBACK_CONFLICT" : "ROLLBACK_FAILED",
    );
  revalidatePath("/app/conversions");
  redirect(`${destination(item.siteId, item.schemaId)}&notice=rolled-back`);
}
