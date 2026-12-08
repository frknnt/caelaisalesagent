import "server-only";

import {
  migrateSchemaDefinition,
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import { createClient } from "@/lib/supabase/server";

import type { ScanFinding } from "./scan";

export type TemplateVersion = {
  id: string;
  version: number;
  scanStatus: "passed" | "failed";
  findings: ScanFinding[];
  reviewStatus:
    "not_required" | "pending" | "approved" | "rejected" | "blocked";
  reviewNote: string | null;
  definition: ConversionSchemaDefinition | null;
  createdAt: string;
};

export type FlowTemplate = {
  id: string;
  name: string;
  description: string;
  visibility: "private" | "public";
  partnerName: string | null;
  partnerUrl: string | null;
  ownTemplate: boolean;
  publishedVersion: number | null;
  latestVersion: number;
  versions: TemplateVersion[];
};

export type TemplateClone = {
  id: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  schemaId: string;
  schemaName: string;
  latestVersion: number | null;
  latestVersionId: string | null;
};

function findingsOf(raw: unknown): ScanFinding[] {
  return Array.isArray(raw)
    ? raw.flatMap((item) => {
        const finding = item as Partial<ScanFinding>;
        return typeof finding?.code === "string" &&
          typeof finding.count === "number"
          ? [
              {
                code: finding.code,
                count: finding.count,
                severity: finding.severity === "public" ? "public" : "block",
              } as ScanFinding,
            ]
          : [];
      })
    : [];
}

/**
 * Templates visible to this member under RLS: its own organization's, public
 * reviewed ones, and (for marketplace reviewers) public ones pending review.
 * Template content is untrusted: it is re-validated with the schema contract
 * and only ever rendered as text.
 */
export async function loadTemplates(
  organizationId: string,
): Promise<FlowTemplate[]> {
  const client = await createClient();
  const templates = await client
    .from("flow_templates")
    .select(
      "id,name,description,visibility,partner_name,partner_url,owner_organization_id,published_version,latest_version",
    )
    .order("name")
    .limit(200);
  if (templates.error) throw templates.error;
  const ids = templates.data.map((row) => row.id);
  const versions = ids.length
    ? await client
        .from("flow_template_versions")
        .select(
          "id,template_id,version,scan_status,scan_findings,review_status,review_note,definition,created_at",
        )
        .in("template_id", ids)
        .order("version", { ascending: false })
    : { data: [], error: null };
  if (versions.error) throw versions.error;
  return templates.data.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    visibility: row.visibility as FlowTemplate["visibility"],
    partnerName: row.partner_name,
    partnerUrl: row.partner_url,
    ownTemplate: row.owner_organization_id === organizationId,
    publishedVersion: row.published_version,
    latestVersion: row.latest_version,
    versions: (versions.data ?? [])
      .filter((version) => version.template_id === row.id)
      .map((version) => {
        const checked = validateSchemaDefinition(
          migrateSchemaDefinition(version.definition),
        );
        return {
          id: version.id,
          version: version.version,
          scanStatus: version.scan_status as TemplateVersion["scanStatus"],
          findings: findingsOf(version.scan_findings),
          reviewStatus:
            version.review_status as TemplateVersion["reviewStatus"],
          reviewNote: version.review_note,
          definition: checked.ok ? checked.value : null,
          createdAt: version.created_at,
        };
      }),
  }));
}

/** Clones of this site, with the newest version the site may update to. */
export async function loadClones(
  siteId: string,
  templates: FlowTemplate[],
): Promise<TemplateClone[]> {
  const client = await createClient();
  const { data, error } = await client
    .from("flow_template_clones")
    .select("id,template_id,template_version,schema_id")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const schemaIds = data.map((row) => row.schema_id);
  const schemas = schemaIds.length
    ? await client
        .from("conversion_schemas")
        .select("id,name")
        .in("id", schemaIds)
    : { data: [], error: null };
  if (schemas.error) throw schemas.error;
  return data.map((row) => {
    const template = templates.find((item) => item.id === row.template_id);
    const usable = template?.versions.find(
      (version) =>
        version.version === template.publishedVersion &&
        version.scanStatus === "passed" &&
        (version.reviewStatus === "approved" ||
          version.reviewStatus === "not_required"),
    );
    return {
      id: row.id,
      templateId: row.template_id,
      templateName: template?.name ?? "Şablon artık listelenmiyor",
      templateVersion: row.template_version,
      schemaId: row.schema_id,
      schemaName:
        schemas.data?.find((schema) => schema.id === row.schema_id)?.name ?? "",
      latestVersion: usable?.version ?? null,
      latestVersionId: usable?.id ?? null,
    };
  });
}

export async function isMarketplaceReviewer() {
  const client = await createClient();
  const { data, error } = await client.rpc("am_marketplace_reviewer");
  return !error && data === true;
}
