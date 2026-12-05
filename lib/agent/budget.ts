/**
 * Daily LLM spend per organization. Read before every turn; a read failure
 * blocks the call (fail closed). Simulated calls never count as spend.
 */
export interface BudgetLedger {
  spentMicrosSince(organizationId: string, since: Date): Promise<number>;
  /**
   * Model spend still allowed by the tenant plan (hard limit + grace minus
   * period usage); null when the plan has no cost ceiling. Optional so a
   * deployment without billing keeps the daily budget alone.
   */
  planRemainingMicros?(organizationId: string): Promise<number | null>;
}

export function startOfUtcDay(now: Date) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export function createMemoryBudgetLedger(
  initial: Record<string, number> = {},
  planRemaining: Record<string, number> = {},
) {
  const spent = new Map(Object.entries(initial));
  return {
    ledger: {
      async spentMicrosSince(organizationId: string) {
        return spent.get(organizationId) ?? 0;
      },
      async planRemainingMicros(organizationId: string) {
        return planRemaining[organizationId] ?? null;
      },
    } satisfies BudgetLedger,
    add(organizationId: string, micros: number) {
      spent.set(organizationId, (spent.get(organizationId) ?? 0) + micros);
    },
  };
}
