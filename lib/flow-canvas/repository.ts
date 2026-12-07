import "server-only";

import {
  migrateSchemaDefinition,
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/db/database.types";

import { parseLayout } from "./edit";
import type { CanvasReferences, FlowLayout } from "./types";

export type CanvasVersion = {
  id: string;
  versionNumber: number;
  state: "draft" | "published" | "archived";
  createdAt: string;
  hasCanvas: boolean;
};

export type CanvasSchema = {
  id: string;
  name: string;
  draftVersionId: string | null;
  publishedVersionId: string | null;
};

export type LoadedCanvas = {
  schema: CanvasSchema;
  version: { id: string; state: string; versionNumber: number };
  definition: ConversionSchemaDefinition;
  layout: FlowLayout;
  published: {
    definition: ConversionSchemaDefinition;
    layout: FlowLayout;
  } | null;
  versions: CanvasVersion[];
};

function definitionOf(raw: unknown): ConversionSchemaDefinition | null {
  const checked = validateSchemaDefinition(migrateSchemaDefinition(raw));
  return checked.ok ? checked.value : null;
}

export async function loadSchemas(siteId: string): Promise<CanvasSchema[]> {
  const client = await createClient();
  const { data, error } = await client
    .from("conversion_schemas")
    .select("id,name,draft_version_id,published_version_id")
    .eq("site_id", siteId)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    draftVersionId: row.draft_version_id,
    publishedVersionId: row.published_version_id,
  }));
}

/** The working copy (draft, else published) of one schema plus its canvas. */
export async function loadCanvas(
  schema: CanvasSchema,
): Promise<LoadedCanvas | null> {
  const client = await createClient();
  const versions = await client
    .from("conversion_schema_versions")
    .select("id,version_number,state,created_at,definition")
    .eq("schema_id", schema.id)
    .order("version_number", { ascending: false })
    .limit(20);
  if (versions.error) throw versions.error;
  const overlays = await client
    .from("flow_canvas_overlays")
    .select("version_id,layout")
    .eq("schema_id", schema.id);
  if (overlays.error) throw overlays.error;
  const layoutOf = new Map(
    overlays.data.map((row) => [row.version_id, parseLayout(row.layout)]),
  );
  const currentId = schema.draftVersionId ?? schema.publishedVersionId;
  const current = versions.data.find((row) => row.id === currentId);
  const definition = current ? definitionOf(current.definition) : null;
  if (!current || !definition) return null;
  const publishedRow = versions.data.find(
    (row) => row.id === schema.publishedVersionId,
  );
  const publishedDefinition = publishedRow
    ? definitionOf(publishedRow.definition)
    : null;
  return {
    schema,
    version: {
      id: current.id,
      state: current.state,
      versionNumber: current.version_number,
    },
    definition,
    layout: layoutOf.get(current.id) ?? { positions: {}, bindings: [] },
    published:
      publishedRow && publishedDefinition
        ? {
            definition: publishedDefinition,
            layout: layoutOf.get(publishedRow.id) ?? {
              positions: {},
              bindings: [],
            },
          }
        : null,
    versions: versions.data.map((row) => ({
      id: row.id,
      versionNumber: row.version_number,
      state: row.state as CanvasVersion["state"],
      createdAt: row.created_at,
      hasCanvas: layoutOf.has(row.id),
    })),
  };
}

/**
 * Objects a canvas node may bind to. Connectors are readable only by owner,
 * admin and sales; for other roles `connectorsVisible` is false and the
 * database checks connector health on save.
 */
export async function loadReferences(
  organizationId: string,
  siteId: string,
): Promise<CanvasReferences & { connectorsVisible: boolean }> {
  const client = await createClient();
  const [connectors, results, rubrics] = await Promise.all([
    client
      .from("connector_configs")
      .select("id,name,kind,enabled,site_id,token_expires_at")
      .eq("organization_id", organizationId)
      .order("name"),
    client
      .from("result_templates")
      .select("id,name,published_version_id")
      .eq("site_id", siteId)
      .order("name"),
    client
      .from("qualification_rubrics")
      .select("id,name")
      .eq("site_id", siteId)
      .order("name"),
  ]);
  if (results.error) throw results.error;
  if (rubrics.error) throw rubrics.error;
  return {
    connectorsVisible: !connectors.error && connectors.data.length > 0,
    connectors: (connectors.data ?? [])
      .filter((row) => row.site_id === null || row.site_id === siteId)
      .map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        enabled: row.enabled,
        siteId: row.site_id,
        tokenExpiresAt: row.token_expires_at,
      })),
    resultTemplates: results.data.map((row) => ({
      id: row.id,
      name: row.name,
      published: row.published_version_id !== null,
    })),
    rubrics: rubrics.data,
  };
}

export async function saveCanvasDraft(input: {
  siteId: string;
  schemaId: string | null;
  expectedDraftId: string | null;
  name: string;
  definition: ConversionSchemaDefinition;
  layout: FlowLayout;
}) {
  const client = await createClient();
  const { data, error } = await client.rpc("save_flow_canvas_draft", {
    p_site_id: input.siteId,
    p_schema_id: input.schemaId as string,
    p_expected_draft_id: input.expectedDraftId as string,
    p_name: input.name,
    p_definition: input.definition as unknown as Json,
    p_layout: input.layout as unknown as Json,
  });
  if (error) throw error;
  return data;
}
