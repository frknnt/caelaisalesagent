import "server-only";

import type { ConversionSchemaDefinition } from "@/lib/conversion-schema/types";
import type { ResultTemplateDefinition } from "@/lib/instant-results/types";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/db/database.types";

import { diffSchemas } from "./diff";
import { evaluateTemplateQuality } from "./quality";
import { assessRisks } from "./risk";
import type {
  DraftRubric,
  GeneratorInfo,
  ImprovementProposal,
  ProposalOrigin,
  SuggestionEvidence,
} from "./types";

export type PublishedSchema = {
  id: string;
  name: string;
  publishedVersionId: string;
  definition: ConversionSchemaDefinition;
};

export async function loadPublishedSchemas(
  siteId: string,
): Promise<PublishedSchema[]> {
  const client = await createClient();
  const { data, error } = await client
    .from("conversion_schemas")
    .select("id,name,published_version_id")
    .eq("site_id", siteId)
    .not("published_version_id", "is", null)
    .order("name");
  if (error) throw error;
  const versionIds = (data ?? []).map((row) => row.published_version_id!);
  if (!versionIds.length) return [];
  const versions = await client
    .from("conversion_schema_versions")
    .select("id,definition")
    .in("id", versionIds);
  if (versions.error) throw versions.error;
  const byId = new Map(versions.data.map((row) => [row.id, row.definition]));
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    publishedVersionId: row.published_version_id!,
    definition: byId.get(
      row.published_version_id!,
    ) as unknown as ConversionSchemaDefinition,
  }));
}

export async function loadProposals(
  organizationId: string,
  siteId: string,
): Promise<ImprovementProposal[]> {
  const client = await createClient();
  const { data, error } = await client
    .from("improvement_proposals")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("site_id", siteId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    siteId: row.site_id,
    origin: row.origin as ProposalOrigin,
    status: row.status as ImprovementProposal["status"],
    title: row.title,
    promptText: row.prompt_text,
    schemaId: row.schema_id,
    schemaName: row.schema_name,
    baseVersionId: row.base_version_id,
    definition:
      row.proposed_definition as unknown as ConversionSchemaDefinition,
    rubric: row.proposed_rubric as unknown as DraftRubric | null,
    resultTemplate:
      row.proposed_result_template as unknown as ResultTemplateDefinition | null,
    diff: row.diff as unknown as ImprovementProposal["diff"],
    riskFlags: row.risk_flags as unknown as ImprovementProposal["riskFlags"],
    quality: row.quality as unknown as ImprovementProposal["quality"],
    evidence: row.evidence as unknown as SuggestionEvidence[],
    generator: row.generator as unknown as GeneratorInfo,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    acknowledgedRisks: row.acknowledged_risks,
    publishedVersionId: row.published_version_id,
    previousPublishedVersionId: row.previous_published_version_id,
    rolledBackAt: row.rolled_back_at,
  }));
}

/** Computes diff, risk and quality, then stores the draft. Never publishes. */
export async function createProposal(input: {
  siteId: string;
  origin: ProposalOrigin;
  title: string;
  promptText: string | null;
  schemaId: string | null;
  schemaName: string;
  base: ConversionSchemaDefinition | null;
  definition: ConversionSchemaDefinition;
  rubric: DraftRubric | null;
  resultTemplate: ResultTemplateDefinition | null;
  evidence: SuggestionEvidence[];
  generator: GeneratorInfo;
}) {
  const quality = evaluateTemplateQuality({
    definition: input.definition,
    rubric: input.rubric,
    resultTemplate: input.resultTemplate,
  });
  const client = await createClient();
  const json = (value: unknown) => value as Json;
  const { data, error } = await client.rpc("create_improvement_proposal", {
    p_site_id: input.siteId,
    p_origin: input.origin,
    p_title: input.title,
    // Nullable in SQL; the generated types mark every argument required.
    p_prompt_text: input.promptText as string,
    p_schema_id: input.schemaId as string,
    p_schema_name: input.schemaName,
    p_proposed_definition: json(input.definition),
    p_proposed_rubric: input.rubric ? json(input.rubric) : null,
    p_proposed_result_template: input.resultTemplate
      ? json(input.resultTemplate)
      : null,
    p_diff: json(diffSchemas(input.base, input.definition)),
    p_risk_flags: json(assessRisks(input.base, input.definition)),
    p_quality: json(quality),
    p_evidence: json(input.evidence),
    p_generator: json(input.generator),
  });
  if (error) throw error;
  return data as string;
}
