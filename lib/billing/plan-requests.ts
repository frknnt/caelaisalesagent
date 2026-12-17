import "server-only";

import { createClient } from "@/lib/supabase/server";

export type PlanRequest = {
  id: string;
  planId: string;
  planName: string;
  createdAt: string;
};

/**
 * The tenant's open plan request. Only owners and admins can read requests
 * (RLS), so everyone else gets null and sees no request status.
 */
export async function loadOpenPlanRequest(
  organizationId: string,
): Promise<PlanRequest | null> {
  const client = await createClient();
  const { data, error } = await client
    .from("plan_change_requests")
    .select("id,plan_id,plan_name,created_at")
    .eq("organization_id", organizationId)
    .eq("status", "open")
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id,
    planId: data.plan_id,
    planName: data.plan_name,
    createdAt: data.created_at,
  };
}
