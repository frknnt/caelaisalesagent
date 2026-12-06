import type { CrmSyncState, RevenueOpportunity } from "./types";

/** A CRM source with no successful sync for this long is shown as stale. */
export const crmStaleAfterMs = 48 * 60 * 60 * 1000;

export function buildRevenueReport(input: {
  opportunities: readonly RevenueOpportunity[];
  syncStates: readonly CrmSyncState[];
  siteCount: number;
  /** Qualified lead (qualification) IDs created in the report window. */
  qualifiedLeadIds?: readonly string[];
  now?: Date;
}) {
  const now = (input.now ?? new Date()).getTime();
  const unique = new Map(input.opportunities.map((row) => [row.id, row]));
  const rows = [...unique.values()];
  // One flow: qualified leads come from the qualification ledger, and any
  // CRM opportunity attributed to a lead joins the same set, so a qualified
  // lead without a CRM record stays visible instead of disappearing.
  const attributed = new Set(
    rows
      .map((row) => row.qualificationId ?? row.leadId)
      .filter((id): id is string => Boolean(id)),
  );
  const qualifiedIds = new Set([
    ...(input.qualifiedLeadIds ?? []),
    ...attributed,
  ]);
  const qualifiedWithCrmCount = [...qualifiedIds].filter((id) =>
    attributed.has(id),
  ).length;
  const won = rows.filter((row) => row.outcome === "won");
  const lost = rows.filter((row) => row.outcome === "lost");
  const noShow = rows.filter((row) => row.outcome === "no_show");
  const revenueByCurrency = new Map<string, number>();
  for (const row of won)
    if (row.revenueMinor != null && row.currency)
      revenueByCurrency.set(
        row.currency,
        (revenueByCurrency.get(row.currency) ?? 0) + row.revenueMinor,
      );
  const cycleValues = rows.flatMap((row) =>
    row.openedAt && row.closedAt
      ? [new Date(row.closedAt).getTime() - new Date(row.openedAt).getTime()]
      : [],
  );
  const isFresh = (state: CrmSyncState) =>
    state.status === "synced" &&
    state.lastSuccessAt !== null &&
    now - new Date(state.lastSuccessAt).getTime() <= crmStaleAfterMs;
  const coveredSites = new Set(
    input.syncStates.filter(isFresh).map((state) => state.siteId),
  );
  const unhealthySources = input.syncStates
    .filter((state) => !isFresh(state))
    .map((state) => ({
      ...state,
      status: state.status === "synced" ? ("stale" as const) : state.status,
    }));
  return {
    opportunityCount: rows.length,
    qualifiedLeadCount: qualifiedIds.size,
    qualifiedWithCrmCount,
    wonCount: won.length,
    lostCount: lost.length,
    noShowCount: noShow.length,
    winRate:
      won.length + lost.length ? won.length / (won.length + lost.length) : null,
    noShowRate: rows.length ? noShow.length / rows.length : null,
    averageSalesCycleMs: cycleValues.length
      ? Math.round(
          cycleValues.reduce((sum, value) => sum + value, 0) /
            cycleValues.length,
        )
      : null,
    revenueByCurrency: [...revenueByCurrency].sort(([a], [b]) =>
      a.localeCompare(b),
    ),
    missingSiteCount: Math.max(0, input.siteCount - coveredSites.size),
    unhealthySources,
    hasRevenueData: won.some((row) => row.revenueMinor != null),
    attributions: rows.map((row) => ({
      opportunityId: row.id,
      leadId: row.leadId,
      sessionId: row.sessionId,
      schemaVersionId: row.schemaVersionId,
      variantKey: row.variantKey,
      outcome: row.outcome,
      revenueMinor: row.revenueMinor,
      currency: row.currency,
    })),
  };
}

export type RevenueReport = ReturnType<typeof buildRevenueReport>;
