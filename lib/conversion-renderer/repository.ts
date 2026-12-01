import "server-only";

import { fileTypeFromBuffer } from "file-type";

import type { Json } from "@/db/database.types";
import {
  type ConsentReceipt,
  type ConversionAnswers,
  type ConversionSchemaDefinition,
  validateSchemaDefinition,
  validateSubmission,
} from "@/lib/conversion-schema/types";
import type { ConversionSurface } from "@/lib/conversion-renderer/contract";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublishedConversion = {
  schemaId: string;
  versionId: string;
  name: string;
  definition: ConversionSchemaDefinition;
};

export async function getPublishedConversion(
  schemaId: string,
): Promise<PublishedConversion | null> {
  const admin = createAdminClient();
  const { data: schema, error: schemaError } = await admin
    .from("conversion_schemas")
    .select("id, name, published_version_id, sites!inner(is_active)")
    .eq("id", schemaId)
    .eq("sites.is_active", true)
    .maybeSingle();
  if (schemaError) throw schemaError;
  if (!schema?.published_version_id) return null;
  const { data: version, error: versionError } = await admin
    .from("conversion_schema_versions")
    .select("id, definition")
    .eq("id", schema.published_version_id)
    .eq("schema_id", schema.id)
    .maybeSingle();
  if (versionError) throw versionError;
  if (!version) return null;
  const checked = validateSchemaDefinition(version.definition);
  if (!checked.ok) return null;
  return {
    schemaId: schema.id,
    versionId: version.id,
    name: schema.name,
    definition: checked.value,
  };
}

export async function openConversionSession(input: {
  schemaId: string;
  versionId: string;
  surface: ConversionSurface;
}) {
  const { data, error } = await createAdminClient().rpc(
    "open_conversion_session_v2",
    {
      p_expected_version_id: input.versionId,
      p_schema_id: input.schemaId,
      p_surface: input.surface,
    },
  );
  if (error || !data) throw error ?? new Error("conversion_session_not_opened");
  return data;
}

export async function validateAndCompleteConversion(input: {
  sessionId: string;
  payload: unknown;
  acceptedAt: string;
}) {
  const admin = createAdminClient();
  const { data: session, error: sessionError } = await admin
    .from("conversion_sessions")
    .select("id, schema_version_id, status, surface, organization_id, site_id")
    .eq("id", input.sessionId)
    .maybeSingle();
  if (sessionError) throw sessionError;
  if (!session || session.status !== "open" || !session.surface)
    return {
      ok: false as const,
      status: 409,
      errors: { _form: "This form session is no longer open." },
    };
  const { data: version, error: versionError } = await admin
    .from("conversion_schema_versions")
    .select("definition")
    .eq("id", session.schema_version_id)
    .maybeSingle();
  if (versionError) throw versionError;
  const checked = validateSchemaDefinition(version?.definition);
  if (!checked.ok)
    return {
      ok: false as const,
      status: 409,
      errors: { _form: "This form version is unavailable." },
    };
  const validation = validateSubmission(checked.value, input.payload, {
    acceptedAt: input.acceptedAt,
    source: session.surface,
  });
  if (!validation.ok)
    return { ok: false as const, status: 422, errors: validation.errors };
  for (const field of checked.value.fields.filter(
    (item) => item.type === "file",
  )) {
    const answer = validation.answers[field.id];
    if (!answer || typeof answer !== "object" || Array.isArray(answer))
      continue;
    const expectedPrefix = `${session.organization_id}/${session.site_id}/${session.id}/`;
    if (!answer.storageObjectId.startsWith(expectedPrefix))
      return {
        ok: false as const,
        status: 422,
        errors: { [field.id]: "File upload is not valid." },
      };
    const folder = expectedPrefix.slice(0, -1);
    const objectName = answer.storageObjectId.slice(expectedPrefix.length);
    const { data: objects, error: storageError } = await admin.storage
      .from("conversion-uploads")
      .list(folder, { search: objectName, limit: 2 });
    if (storageError || !objects?.some((object) => object.name === objectName))
      return {
        ok: false as const,
        status: 422,
        errors: { [field.id]: "File upload is not valid." },
      };
  }
  const { error } = await admin.rpc("complete_conversion_session", {
    p_answers: validation.answers as Json,
    p_consents: validation.consents as unknown as Json,
    p_session_id: input.sessionId,
  });
  if (error) {
    if (error.code === "40001")
      return {
        ok: false as const,
        status: 409,
        errors: { _form: "This form was already submitted." },
      };
    // P2.3: a critical value without the visitor's confirmation is refused.
    if (
      error.code === "23514" &&
      error.message === "conversion_field_unconfirmed"
    )
      return {
        ok: false as const,
        status: 422,
        errors: {
          [error.details || "_form"]: "Please review and confirm this value.",
        },
      };
    throw error;
  }
  return {
    ok: true as const,
    answers: validation.answers as ConversionAnswers,
    consents: validation.consents as ConsentReceipt[],
    surface: session.surface as ConversionSurface,
  };
}

export async function uploadConversionFile(input: {
  sessionId: string;
  fieldId: string;
  file: File;
}) {
  const admin = createAdminClient();
  const { data: session, error: sessionError } = await admin
    .from("conversion_sessions")
    .select("id, schema_version_id, status, organization_id, site_id")
    .eq("id", input.sessionId)
    .maybeSingle();
  if (sessionError) throw sessionError;
  if (!session || session.status !== "open") return null;
  const { data: version, error: versionError } = await admin
    .from("conversion_schema_versions")
    .select("definition")
    .eq("id", session.schema_version_id)
    .maybeSingle();
  if (versionError) throw versionError;
  const checked = validateSchemaDefinition(version?.definition);
  if (!checked.ok) return null;
  const field = checked.value.fields.find(
    (item) => item.id === input.fieldId && item.type === "file",
  );
  if (!field) return null;
  const bytes = Buffer.from(await input.file.arrayBuffer());
  const detected = await fileTypeFromBuffer(bytes);
  const mimeType = detected?.mime ?? input.file.type;
  if (
    bytes.length < 1 ||
    bytes.length > (field.validations?.maxFileBytes ?? 0) ||
    !field.validations?.allowedMimeTypes?.includes(mimeType)
  )
    return null;
  const safeName =
    input.file.name.replace(/[^a-z0-9._-]+/gi, "-").slice(-120) || "upload";
  const path = `${session.organization_id}/${session.site_id}/${session.id}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await admin.storage
    .from("conversion-uploads")
    .upload(path, bytes, {
      contentType: mimeType,
      upsert: false,
    });
  if (error) throw error;
  return {
    storageObjectId: path,
    name: input.file.name.slice(0, 255),
    size: bytes.length,
    mimeType,
  };
}
