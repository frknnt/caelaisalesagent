"use server";

import { revalidatePath } from "next/cache";

import { requireAuthorization } from "@/lib/auth/guard";
import { parseQuestionVariantConfig } from "@/lib/experiments/question-variant";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;
const text = (formData: FormData, key: string) =>
  String(formData.get(key) ?? "").trim();

function experimentId(formData: FormData) {
  const id = text(formData, "experimentId");
  if (!UUID.test(id)) throw new Error("EXPERIMENT_INVALID");
  return id;
}

export async function createExperimentDraft(formData: FormData) {
  const context = await requireAuthorization("conversion:manage");
  const key = text(formData, "experimentKey");
  const fieldKey = text(formData, "targetFieldKey");
  const metric = text(formData, "primaryMetric");
  const siteId = text(formData, "siteId");
  const config = parseQuestionVariantConfig({
    label: text(formData, "variantLabel"),
  });
  if (
    !/^[a-z][a-z0-9_-]{1,63}$/.test(key) ||
    !/^[a-z][a-z0-9_-]{0,63}$/.test(fieldKey) ||
    !["qualified", "revenue"].includes(metric) ||
    !UUID.test(siteId) ||
    !config
  )
    throw new Error("EXPERIMENT_INVALID");
  const client = await createClient();
  const { error } = await client.rpc("create_experiment", {
    p_organization_id: context.activeMembership.organization_id,
    p_site_id: siteId,
    p_experiment_key: key,
    p_name: text(formData, "name"),
    p_target_field_key: fieldKey,
    p_primary_metric: metric,
    p_hypothesis: text(formData, "hypothesis"),
    p_min_sample_per_variant: 100,
    p_variants: [
      {
        key: "control",
        name: "Current question",
        isControl: true,
        weight: 5000,
      },
      {
        key: "treatment",
        name: "New copy",
        weight: 5000,
        config: { ...config } as Record<string, string>,
      },
    ],
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}

export async function startExperiment(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const client = await createClient();
  const { error } = await client.rpc("start_experiment", {
    p_experiment_id: experimentId(formData),
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}

export async function setExperimentPaused(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const client = await createClient();
  const { error } = await client.rpc("set_experiment_paused", {
    p_experiment_id: experimentId(formData),
    p_paused: text(formData, "paused") === "true",
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}

export async function rollbackExperiment(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const client = await createClient();
  const { error } = await client.rpc("rollback_experiment", {
    p_experiment_id: experimentId(formData),
    p_reason: text(formData, "reason"),
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}

export async function refreshExperimentResults(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const client = await createClient();
  const { error } = await client.rpc("sync_experiment_conversions", {
    p_experiment_id: experimentId(formData),
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}

/** The database enforces owner/admin, the sample guard and the acknowledgement. */
export async function approveExperimentWinner(formData: FormData) {
  await requireAuthorization("conversion:manage");
  const variantId = text(formData, "variantId");
  if (!UUID.test(variantId)) throw new Error("EXPERIMENT_INVALID");
  const client = await createClient();
  const { error } = await client.rpc("approve_experiment_winner", {
    p_experiment_id: experimentId(formData),
    p_variant_id: variantId,
    p_note: text(formData, "note"),
    p_acknowledged_uncertainty: formData.get("acknowledge") === "on",
  });
  if (error) throw error;
  revalidatePath("/app/experiments");
}
