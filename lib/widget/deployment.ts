type Key = {
  environment: string;
  public_key: string;
  revoked_at: string | null;
  expires_at: string | null;
  created_at?: string;
};

type Domain = {
  environment: string;
  verification_method: string | null;
  verified_at: string | null;
  expires_at: string | null;
};

type Denial = {
  reason: string;
  bucket: string;
  denials: number;
  last_denied_at?: string;
};

export const denialReasons = [
  "revoked_key",
  "expired_key",
  "domain_not_allowed",
  "site_inactive",
] as const;
export type DenialReason = (typeof denialReasons)[number];

// Only pass keys read through RLS for the selected tenant and site.
// A replacement key doesn't fix an embed that still points at a revoked key.
export function widgetDeployment(
  keys: Key[],
  configured: string | undefined,
  now: number,
) {
  const active = keys.filter(
    (k) => !k.revoked_at && (!k.expires_at || Date.parse(k.expires_at) > now),
  );
  const production = keys.filter((k) => k.environment === "production");
  const installed = production.find((k) => k.public_key === configured);
  const current = active.find((k) => k.environment === "production");
  const target = installed ?? (!current ? production[0] : undefined);
  const problem = target?.revoked_at
    ? "revoked"
    : target?.expires_at && Date.parse(target.expires_at) <= now
      ? "expired"
      : null;
  return { active, problem, replacement: !!current };
}

/** Same rule as private.is_widget_host_allowed, without the host match. */
export function hostReady(domain: Domain, now: number) {
  return domain.environment === "production"
    ? Boolean(domain.verification_method && domain.verified_at)
    : Boolean(domain.expires_at && Date.parse(domain.expires_at) > now);
}

/**
 * What stops the widget of one site from opening, and how often it was
 * refused in the last 24 hours. `noHost` means a site that had a key can no
 * longer open anywhere.
 */
export function widgetHealth(
  input: {
    keys: Key[];
    domains: Domain[];
    denials: Denial[];
    configured: string | undefined;
  },
  now: number,
) {
  const deployment = widgetDeployment(input.keys, input.configured, now);
  const usable = deployment.active.some((key) =>
    input.domains.some(
      (domain) =>
        domain.environment === key.environment && hostReady(domain, now),
    ),
  );
  const since = now - 24 * 60 * 60 * 1000;
  const recent: Partial<Record<DenialReason, number>> = {};
  let denied = 0;
  // A stale key refused after the newest live key was made: the site's code
  // still has to change. Refusals before it may already be fixed.
  const newest = Math.max(
    0,
    ...deployment.active
      .filter((key) => key.environment === "production" && key.created_at)
      .map((key) => Date.parse(key.created_at!)),
  );
  let staleKeyInUse = false;
  for (const row of input.denials) {
    // An hourly bucket counts while any part of it is in the window.
    if (Date.parse(row.bucket) + 60 * 60 * 1000 <= since) continue;
    if (!(denialReasons as readonly string[]).includes(row.reason)) continue;
    const reason = row.reason as DenialReason;
    recent[reason] = (recent[reason] ?? 0) + row.denials;
    denied += row.denials;
    if (
      (reason === "revoked_key" || reason === "expired_key") &&
      Date.parse(row.last_denied_at ?? row.bucket) > newest
    )
      staleKeyInUse = true;
  }
  return {
    ...deployment,
    // A site that never had a key is still in setup, not broken.
    noHost: input.keys.length > 0 && !usable,
    noLiveKey: !deployment.replacement,
    staleKeyInUse,
    denied,
    recent,
  };
}
