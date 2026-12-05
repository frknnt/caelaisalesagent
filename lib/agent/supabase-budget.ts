import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import type { BudgetLedger } from "./budget";

/**
 * Reads the authoritative, invoice-independent usage ledger. The metrics sink
 * appends each real LLM cost exactly once through a database trigger. Errors
 * throw so the turn fails closed.
 */
export const supabaseBudgetLedger: BudgetLedger = {
  async spentMicrosSince(organizationId, since) {
    const { data, error } = await createAdminClient()
      .from("usage_ledger")
      .select("quantity")
      .eq("organization_id", organizationId)
      .eq("metric", "llm_cost_micros")
      .gte("occurred_at", since.toISOString())
      .gt("quantity", 0);
    if (error) throw new Error("BUDGET_LEDGER_UNAVAILABLE");
    return (data ?? []).reduce(
      (total, row) => total + Number(row.quantity ?? 0),
      0,
    );
  },
  async planRemainingMicros(organizationId) {
    const { data, error } = await createAdminClient().rpc("check_entitlement", {
      p_organization_id: organizationId,
      p_metric: "llm_cost_micros",
      p_quantity: 1,
    });
    if (error) throw new Error("BUDGET_LEDGER_UNAVAILABLE");
    const row = data?.[0];
    if (!row || !row.allowed) return 0;
    if (row.hard_limit === null) return null;
    return Math.max(0, Number(row.hard_limit) - Number(row.used ?? 0));
  },
};
