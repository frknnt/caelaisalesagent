export const agencyRoles = ["owner", "admin", "operator", "viewer"] as const;
export type AgencyRole = (typeof agencyRoles)[number];

export const clientWorkspaceRoles = ["approver", "read_only"] as const;
export type ClientWorkspaceRole = (typeof clientWorkspaceRoles)[number];

export type AgencyCapability =
  | "portfolio:read"
  | "client:manage"
  | "template:clone"
  | "brand:manage"
  | "connector:manage";

const agencyMatrix: Record<AgencyRole, readonly AgencyCapability[]> = {
  owner: [
    "portfolio:read",
    "client:manage",
    "template:clone",
    "brand:manage",
    "connector:manage",
  ],
  admin: [
    "portfolio:read",
    "client:manage",
    "template:clone",
    "brand:manage",
    "connector:manage",
  ],
  operator: ["portfolio:read", "template:clone", "brand:manage"],
  viewer: ["portfolio:read"],
};

export function agencyCan(role: AgencyRole, capability: AgencyCapability) {
  return agencyMatrix[role].includes(capability);
}

export function clientCanDecide(role: ClientWorkspaceRole) {
  return role === "approver";
}

export function assetPathBelongsToScope(
  path: string,
  organizationId: string,
  siteId: string | null,
) {
  return path.startsWith(`${organizationId}/${siteId ?? "_client"}/`);
}

export function mergeBrandTokens(
  agency: Record<string, string>,
  client: Record<string, string>,
  site: Record<string, string>,
) {
  return { ...agency, ...client, ...site };
}
