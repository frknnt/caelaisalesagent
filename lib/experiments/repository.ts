import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parseQuestionVariantConfig } from "./question-variant";
import type {
  Experiment,
  ExperimentStatus,
  PrimaryMetric,
  SecondaryMetric,
  ServedVariant,
} from "./types";

const SERVED_STATUSES = ["running", "paused", "completed"] as const;

export async function loadExperiments(
  organizationId: string,
): Promise<Experiment[]> {
  const client = await createClient();
  const { data, error } = await client
    .from("experiments")
    .select(
      "id,site_id,experiment_key,version,name,hypothesis,target_field_key,primary_metric,secondary_metrics,min_sample_per_variant,status,started_at,rollback_reason,winner_variant_id,winner_note,experiment_variants!experiment_variants_experiment_id_organization_id_fkey(id,variant_key,name,is_control,weight,config),experiment_decisions(action,note,created_at)",
    )
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return Promise.all(
    (data ?? []).map(async (row): Promise<Experiment> => {
      const stats =
        row.status === "draft"
          ? { data: [], error: null }
          : await client.rpc("experiment_variant_stats", {
              p_experiment_id: row.id,
            });
      if (stats.error) throw stats.error;
      return {
        id: row.id,
        siteId: row.site_id,
        key: row.experiment_key,
        version: row.version,
        name: row.name,
        hypothesis: row.hypothesis,
        targetFieldKey: row.target_field_key,
        primaryMetric: row.primary_metric as PrimaryMetric,
        secondaryMetrics: row.secondary_metrics as SecondaryMetric[],
        minSamplePerVariant: row.min_sample_per_variant,
        status: row.status as ExperimentStatus,
        startedAt: row.started_at,
        rollbackReason: row.rollback_reason,
        winnerVariantId: row.winner_variant_id,
        winnerNote: row.winner_note,
        variants: (row.experiment_variants ?? [])
          .map((variant) => ({
            id: variant.id,
            key: variant.variant_key,
            name: variant.name,
            isControl: variant.is_control,
            weight: variant.weight,
            config: parseQuestionVariantConfig(variant.config) ?? {},
          }))
          .sort((a, b) =>
            a.isControl === b.isControl
              ? a.key.localeCompare(b.key)
              : a.isControl
                ? -1
                : 1,
          ),
        stats: (stats.data ?? []).map((item) => ({
          variantId: item.variant_id,
          variantKey: item.variant_key,
          isControl: item.is_control,
          assigned: Number(item.assigned),
          exposed: Number(item.exposed),
          qualified: Number(item.qualified),
          completion: Number(item.completion),
          booking: Number(item.booking),
          revenue: Object.fromEntries(
            Object.entries((item.revenue ?? {}) as Record<string, unknown>).map(
              ([currency, minor]) => [currency, Number(minor)],
            ),
          ),
        })),
        decisions: (row.experiment_decisions ?? [])
          .map((decision) => ({
            action: decision.action,
            note: decision.note,
            createdAt: decision.created_at,
          }))
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      };
    }),
  );
}

/**
 * Serves question variants for a verified widget session. The database picks
 * and stores the variant; the caller can never choose one.
 */
export async function serveExperimentVariants(input: {
  organizationId: string;
  siteId: string;
  sessionId: string;
  fieldKeys: string[];
}): Promise<ServedVariant[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("experiments")
    .select("id,target_field_key,status,version")
    .eq("organization_id", input.organizationId)
    .eq("site_id", input.siteId)
    .in("target_field_key", input.fieldKeys)
    .in("status", [...SERVED_STATUSES])
    .order("version", { ascending: false });
  if (error) throw error;
  const chosen = new Map<string, { id: string; live: boolean }>();
  for (const row of data ?? []) {
    const live = row.status !== "completed";
    const current = chosen.get(row.target_field_key);
    if (!current || (live && !current.live))
      chosen.set(row.target_field_key, { id: row.id, live });
  }
  const served: ServedVariant[] = [];
  for (const [targetFieldKey, experiment] of chosen) {
    const { data: rows, error: assignError } = await admin.rpc(
      "assign_experiment_variant",
      {
        p_organization_id: input.organizationId,
        p_site_id: input.siteId,
        p_session_id: input.sessionId,
        p_experiment_id: experiment.id,
      },
    );
    if (assignError) throw assignError;
    const row = rows?.[0];
    if (!row) continue;
    served.push({
      experimentId: experiment.id,
      targetFieldKey,
      variantKey: row.variant_key,
      config: parseQuestionVariantConfig(row.config) ?? {},
      reason: row.serve_reason as ServedVariant["reason"],
    });
  }
  return served;
}
