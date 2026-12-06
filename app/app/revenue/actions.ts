"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export async function submitManualOutcome(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const outcome = String(formData.get("outcome") ?? "");
  const currency = String(formData.get("currency") ?? "").toUpperCase();
  const revenueMinorValue = String(formData.get("revenueMinor") ?? "");
  const revenueMinor =
    revenueMinorValue === "" ? null : Number(revenueMinorValue);
  if (
    !/^[0-9a-f-]{36}$/i.test(opportunityId) ||
    !["open", "won", "lost", "no_show"].includes(outcome)
  )
    throw new Error("CRM_MANUAL_INVALID");
  if (
    revenueMinor !== null &&
    (!Number.isSafeInteger(revenueMinor) ||
      revenueMinor < 0 ||
      !/^[A-Z]{3}$/.test(currency))
  )
    throw new Error("CRM_MANUAL_INVALID");
  const client = await createClient();
  const { error } = await client.rpc("record_manual_crm_outcome", {
    p_event_id: randomUUID(),
    p_opportunity_id: opportunityId,
    p_event_kind: "snapshot",
    p_outcome: outcome,
    ...(revenueMinor !== null
      ? { p_revenue_minor: revenueMinor, p_currency: currency }
      : {}),
    p_occurred_at: new Date().toISOString(),
    p_override: formData.get("override") === "on",
  });
  if (error) throw error;
  revalidatePath("/app/revenue");
}
