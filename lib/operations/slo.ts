export const PRODUCTION_SLOS = {
  availabilityRatio: 0.999,
  widgetP95Ms: 2_000,
  alertAcknowledgementMinutes: 15,
  containmentMinutes: 30,
} as const;

export interface ServiceWindow {
  totalRequests: number;
  successfulRequests: number;
  widgetLatencyMs: readonly number[];
}

export interface SloEvaluation {
  availabilityRatio: number;
  widgetP95Ms: number | null;
  breached: readonly ("availability" | "widget_latency" | "no_data")[];
}

function percentile95(values: readonly number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null;
}

export function evaluateSlo(window: ServiceWindow): SloEvaluation {
  if (
    !Number.isSafeInteger(window.totalRequests) ||
    !Number.isSafeInteger(window.successfulRequests) ||
    window.totalRequests < 0 ||
    window.successfulRequests < 0 ||
    window.successfulRequests > window.totalRequests ||
    window.widgetLatencyMs.some((value) => !Number.isFinite(value) || value < 0)
  ) {
    throw new Error("INVALID_SLO_WINDOW");
  }
  if (window.totalRequests === 0)
    return { availabilityRatio: 0, widgetP95Ms: null, breached: ["no_data"] };

  const availabilityRatio = window.successfulRequests / window.totalRequests;
  const widgetP95Ms = percentile95(window.widgetLatencyMs);
  const breached: SloEvaluation["breached"][number][] = [];
  if (availabilityRatio < PRODUCTION_SLOS.availabilityRatio)
    breached.push("availability");
  if (widgetP95Ms !== null && widgetP95Ms > PRODUCTION_SLOS.widgetP95Ms)
    breached.push("widget_latency");
  return { availabilityRatio, widgetP95Ms, breached };
}
