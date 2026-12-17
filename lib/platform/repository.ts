import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Read models for the management panel. Every call runs with the staff
 * member's own session; the database decides role and MFA.
 */

export class PlatformReadError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

async function rows<T>(
  run: (
    client: Awaited<ReturnType<typeof createClient>>,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const client = await createClient();
  const { data, error } = await run(client);
  if (error) throw new PlatformReadError(error.message);
  return data ?? [];
}

export async function listOrganizations(search: string | null) {
  return rows((client) =>
    client.rpc("platform_organizations", search ? { p_search: search } : {}),
  );
}
export type OrganizationRow = Awaited<
  ReturnType<typeof listOrganizations>
>[number];

export type UsageRow = {
  metric: string;
  used: number;
  soft_limit: number | null;
  hard_limit: number | null;
  grace_amount: number | null;
  overridden: boolean;
};
export type OrganizationDetail = {
  organization: {
    id: string;
    name: string;
    public_name: string;
    slug: string;
    created_at: string;
  };
  subscription: {
    plan_id: string;
    plan_name: string | null;
    status: string;
    billing_mode: string;
    current_period_start: string;
    current_period_end: string;
    version: number;
  } | null;
  usage: UsageRow[];
  overrides: {
    id: string;
    metric: string;
    soft_limit: number | null;
    hard_limit: number | null;
    grace_amount: number | null;
    reason_code: string;
    expires_at: string | null;
    created_at: string;
  }[];
  plans: { id: string; name: string; billing_mode: string }[];
  sites: {
    id: string;
    name: string;
    is_active: boolean;
    created_at: string;
    hostname: string | null;
    conversations_30d: number;
    last_message_at: string | null;
  }[];
  members: Record<string, number>;
  support_grants: {
    id: string;
    support_user: string;
    reason: string;
    starts_at: string;
    expires_at: string;
    revoked_at: string | null;
  }[];
};

/** `null` when the organization does not exist. */
export async function loadOrganizationDetail(organizationId: string) {
  const client = await createClient();
  const { data, error } = await client.rpc("platform_organization_detail", {
    p_organization_id: organizationId,
  });
  if (error) {
    if (error.message === "platform_organization_not_found") return null;
    throw new PlatformReadError(error.message);
  }
  return data as unknown as OrganizationDetail;
}

export async function listPilotSites() {
  return rows((client) => client.rpc("platform_pilot_sites"));
}
export type PilotSiteRow = Awaited<ReturnType<typeof listPilotSites>>[number];

export async function listMarketplaceQueue() {
  return rows((client) => client.rpc("platform_marketplace_queue"));
}
export type MarketplaceRow = Awaited<
  ReturnType<typeof listMarketplaceQueue>
>[number];

export async function listReleaseGateReports() {
  return rows((client) => client.rpc("platform_release_gate_reports"));
}
export type ReleaseGateRow = Awaited<
  ReturnType<typeof listReleaseGateReports>
>[number];

export async function listSupportGrants() {
  return rows((client) => client.rpc("platform_support_grants"));
}
export type SupportGrantRow = Awaited<
  ReturnType<typeof listSupportGrants>
>[number];

export async function listSupportConversations(organizationId: string) {
  return rows((client) =>
    client.rpc("platform_support_conversations", {
      p_organization_id: organizationId,
    }),
  );
}

export type SupportConversation = {
  id: string;
  status: string;
  handoff_state: string | null;
  messages: { role: string; body: string; created_at: string }[];
};

/** Reads one conversation under an active grant. The database audits the read. */
export async function readSupportConversation(
  organizationId: string,
  conversationId: string,
) {
  const client = await createClient();
  const { data, error } = await client.rpc("support_read_conversation", {
    p_organization_id: organizationId,
    p_conversation_id: conversationId,
  });
  if (error) throw new PlatformReadError(error.message);
  return data as unknown as SupportConversation;
}

export async function listActionLog(organizationId: string | null) {
  return rows((client) =>
    client.rpc(
      "platform_action_log",
      organizationId ? { p_organization_id: organizationId } : {},
    ),
  );
}
export type ActionLogRow = Awaited<ReturnType<typeof listActionLog>>[number];

export async function listStaff() {
  return rows((client) => client.rpc("platform_list_staff"));
}
export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

// Plans and add-ons (P7.2) ------------------------------------------------

export type AdminPlan = {
  id: string;
  name: string;
  active: boolean;
  visibility: "public" | "hidden";
  recommended: boolean;
  sort_order: number;
  billing_mode: string;
  audience: string;
  description: string;
  features: string[];
  trial_days: number | null;
  price_id: string | null;
  monthly_kurus: number | null;
  annual_kurus: number | null;
  price_since: string | null;
  limits: Record<
    string,
    {
      soft_limit: number | null;
      hard_limit: number | null;
      grace_amount: number;
    }
  >;
  subscribers: number;
  subscribers_on_old_price: number;
};

export async function listPlanCatalog() {
  const client = await createClient();
  const { data, error } = await client.rpc("platform_plan_catalog");
  if (error) throw new PlatformReadError(error.message);
  return (Array.isArray(data) ? data : []) as unknown as AdminPlan[];
}

export type AdminAddon = {
  key: string;
  title: string;
  detail: string;
  metric: string;
  quantity: number;
  price_kurus: number;
  active: boolean;
  sort_order: number;
};

export async function loadAddons() {
  const client = await createClient();
  const { data, error } = await client.rpc("platform_addons");
  if (error) throw new PlatformReadError(error.message);
  const value = (data ?? {}) as { monthly_cap?: number; addons?: AdminAddon[] };
  return {
    monthlyCap: Number(value.monthly_cap ?? 0),
    addons: Array.isArray(value.addons) ? value.addons : [],
  };
}

/** Open plan requests from customers, oldest first. */
export async function listPlanRequests(organizationId: string | null = null) {
  return rows((client) =>
    client.rpc(
      "platform_plan_requests",
      organizationId ? { p_organization_id: organizationId } : {},
    ),
  );
}
export type PlanRequestRow = Awaited<
  ReturnType<typeof listPlanRequests>
>[number];

export async function listAddonPurchases(includeInvoiced = false) {
  return rows((client) =>
    client.rpc(
      "platform_addon_purchases",
      includeInvoiced ? { p_include_invoiced: true } : {},
    ),
  );
}
export type AddonPurchaseRow = Awaited<
  ReturnType<typeof listAddonPurchases>
>[number];

type PriceSnapshot = {
  monthly_kurus: number;
  annual_kurus: number | null;
  since: string;
} | null;
export type OrganizationBilling = {
  locked: PriceSnapshot;
  current: PriceSnapshot;
  addons: {
    id: string;
    title: string;
    metric: string;
    quantity: number;
    price_kurus: number;
    status: "active" | "pending" | "rejected";
    period_start: string;
    period_end: string;
    invoiced_at: string | null;
    created_at: string;
  }[];
};

export async function loadOrganizationBilling(organizationId: string) {
  const client = await createClient();
  const { data, error } = await client.rpc("platform_organization_billing", {
    p_organization_id: organizationId,
  });
  if (error) throw new PlatformReadError(error.message);
  return data as unknown as OrganizationBilling;
}
