import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import { customerPlanName } from "./pending";
import { BILLING_METRICS, type BillingOverview } from "./types";

export async function loadBillingOverview(
  organizationId: string,
): Promise<BillingOverview> {
  const client = createAdminClient();
  const { data: subscriptions, error: subscriptionError } = await client
    .from("billing_subscriptions")
    .select(
      "plan_id,status,billing_mode,current_period_start,current_period_end,billing_plans!inner(name)",
    )
    .eq("organization_id", organizationId)
    .limit(1);
  if (subscriptionError) throw new Error("BILLING_SUBSCRIPTION_UNAVAILABLE");
  const subscription = subscriptions?.[0];
  if (!subscription) throw new Error("BILLING_SUBSCRIPTION_MISSING");

  // Stock metrics are running totals and flow metrics period totals; the
  // database computes both with any active admin override applied.
  const [overview, ledger, alerts] = await Promise.all([
    client.rpc("billing_usage_overview", { p_organization_id: organizationId }),
    client
      .from("usage_ledger")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId),
    client
      .from("usage_alerts")
      .select("id,metric,kind,used,threshold,created_at")
      .eq("organization_id", organizationId)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: false }),
  ]);
  if (overview.error || ledger.error || alerts.error)
    throw new Error("BILLING_USAGE_UNAVAILABLE");
  const usageByMetric = new Map(
    (overview.data ?? []).map((item) => [item.metric, item]),
  );

  const plan = subscription.billing_plans as unknown as { name: string };
  return {
    planId: subscription.plan_id,
    planName: customerPlanName(
      subscription.plan_id,
      plan.name,
      subscription.status,
    ),
    status: subscription.status as BillingOverview["status"],
    billingMode: subscription.billing_mode as BillingOverview["billingMode"],
    periodStart: subscription.current_period_start,
    periodEnd: subscription.current_period_end,
    ledgerEntries: ledger.count ?? 0,
    usage: BILLING_METRICS.map((metric) => {
      const item = usageByMetric.get(metric);
      if (!item) throw new Error("BILLING_USAGE_INCOMPLETE");
      return {
        metric,
        used: Number(item.used),
        softLimit: item.soft_limit,
        hardLimit: item.hard_limit,
        graceAmount: Number(item.grace_amount),
      };
    }),
    alerts: (alerts.data ?? []).map((alert) => ({
      id: Number(alert.id),
      metric: alert.metric,
      kind: alert.kind as "soft_limit" | "hard_limit",
      used: Number(alert.used),
      threshold: Number(alert.threshold),
      createdAt: alert.created_at,
    })),
  };
}
