import "server-only";

import { createClient } from "@/lib/supabase/server";

export type PortfolioClient = {
  organizationId: string;
  name: string;
  status: string;
  sites: { id: string; name: string; active: boolean; domain: string | null }[];
};

export type AgencyPortfolio = {
  agency: { id: string; name: string } | null;
  metrics: {
    clients: number;
    sites: number;
    activeClients: number;
    pendingApprovals: number;
  };
  clients: PortfolioClient[];
  templates: { id: string; name: string; version: number }[];
  approvals: {
    id: string;
    summary: string;
    status: string;
    requestedAt: string;
  }[];
};

export async function loadAgencyPortfolio(): Promise<AgencyPortfolio> {
  const client = await createClient();
  const { data: agencies, error: agencyError } = await client
    .from("agencies")
    .select("id,name")
    .order("name")
    .limit(1);
  if (agencyError) throw agencyError;
  const agency = agencies?.[0] ?? null;
  if (!agency) {
    return {
      agency: null,
      metrics: { clients: 0, sites: 0, activeClients: 0, pendingApprovals: 0 },
      clients: [],
      templates: [],
      approvals: [],
    };
  }

  const [
    { data: metricRows, error: metricError },
    { data: clientRows, error: clientError },
    { data: templates, error: templateError },
    { data: approvals, error: approvalError },
  ] = await Promise.all([
    client.rpc("get_agency_portfolio", { p_agency_id: agency.id }),
    client
      .from("agency_clients")
      .select("organization_id,display_name,status")
      .eq("agency_id", agency.id)
      .order("display_name"),
    client
      .from("workspace_templates")
      .select("id,name,current_version")
      .eq("agency_id", agency.id)
      .order("name"),
    client
      .from("client_approval_requests")
      .select("id,summary,status,requested_at")
      .eq("agency_id", agency.id)
      .order("requested_at", { ascending: false })
      .limit(8),
  ]);
  if (metricError) throw metricError;
  if (clientError) throw clientError;
  if (templateError) throw templateError;
  if (approvalError) throw approvalError;

  const organizationIds = (clientRows ?? []).map((row) => row.organization_id);
  const { data: sites, error: siteError } = organizationIds.length
    ? await client
        .from("sites")
        .select("id,organization_id,public_name,is_active")
        .in("organization_id", organizationIds)
        .order("public_name")
    : { data: [], error: null };
  if (siteError) throw siteError;
  const siteIds = (sites ?? []).map((site) => site.id);
  const { data: domains, error: domainError } = siteIds.length
    ? await client
        .from("domains")
        .select("site_id,hostname,is_primary,verified_at")
        .in("site_id", siteIds)
        .order("is_primary", { ascending: false })
    : { data: [], error: null };
  if (domainError) throw domainError;
  const metric = metricRows?.[0];
  return {
    agency,
    metrics: {
      clients: Number(metric?.client_count ?? 0),
      sites: Number(metric?.site_count ?? 0),
      activeClients: Number(metric?.active_client_count ?? 0),
      pendingApprovals: Number(metric?.pending_approval_count ?? 0),
    },
    clients: (clientRows ?? []).map((row) => ({
      organizationId: row.organization_id,
      name: row.display_name,
      status: row.status,
      sites: (sites ?? [])
        .filter((site) => site.organization_id === row.organization_id)
        .map((site) => ({
          id: site.id,
          name: site.public_name,
          active: site.is_active,
          domain:
            (domains ?? []).find((domain) => domain.site_id === site.id)
              ?.hostname ?? null,
        })),
    })),
    templates: (templates ?? []).map((template) => ({
      id: template.id,
      name: template.name,
      version: template.current_version,
    })),
    approvals: (approvals ?? []).map((approval) => ({
      id: approval.id,
      summary: approval.summary,
      status: approval.status,
      requestedAt: approval.requested_at,
    })),
  };
}
