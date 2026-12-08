import type { PrimaryMetric, VariantStats } from "./types";

/** Minimum primary conversions per variant before any comparison is shown. */
export const MIN_CONVERSIONS_PER_VARIANT = 5;
export const BASE_ALPHA = 0.05;

export type ComparisonSignal =
  | "insufficient_sample"
  | "no_clear_difference"
  | "likely_better"
  | "likely_worse"
  | "directional_only";

export interface VariantComparison {
  variantKey: string;
  rate: number | null;
  controlRate: number | null;
  /** Absolute rate difference with a 95% (alpha-adjusted) interval. */
  difference: number | null;
  interval: [number, number] | null;
  pValue: number | null;
  signal: ComparisonSignal;
}

export interface ExperimentAnalysis {
  primaryMetric: PrimaryMetric;
  sampleReady: boolean;
  lowSampleVariants: string[];
  alpha: number;
  comparisons: VariantComparison[];
  revenuePerExposed: Array<{
    variantKey: string;
    currency: string;
    minorPerExposed: number;
  }>;
  confidenceNote: string;
}

function erf(x: number) {
  // Abramowitz and Stegun 7.1.26, max error 1.5e-7.
  const sign = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * y;
}

export const normalCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

function inverseNormal(p: number) {
  // Bisection is precise enough for interval bounds and stays dependency-free.
  let low = -10;
  let high = 10;
  for (let i = 0; i < 80; i += 1) {
    const mid = (low + high) / 2;
    if (normalCdf(mid) < p) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Two-sided two-proportion z-test (pooled) and an unpooled difference interval. */
export function compareProportions(
  control: { successes: number; trials: number },
  treatment: { successes: number; trials: number },
  alpha = BASE_ALPHA,
) {
  const p1 = control.successes / control.trials;
  const p2 = treatment.successes / treatment.trials;
  const pooled =
    (control.successes + treatment.successes) /
    (control.trials + treatment.trials);
  const pooledSe = Math.sqrt(
    pooled * (1 - pooled) * (1 / control.trials + 1 / treatment.trials),
  );
  const z = pooledSe === 0 ? 0 : (p2 - p1) / pooledSe;
  const pValue = pooledSe === 0 ? 1 : 2 * (1 - normalCdf(Math.abs(z)));
  const se = Math.sqrt(
    (p1 * (1 - p1)) / control.trials + (p2 * (1 - p2)) / treatment.trials,
  );
  const critical = inverseNormal(1 - alpha / 2);
  const difference = p2 - p1;
  return {
    difference,
    pValue,
    interval: [difference - critical * se, difference + critical * se] as [
      number,
      number,
    ],
  };
}

export function analyzeExperiment(input: {
  primaryMetric: PrimaryMetric;
  minSamplePerVariant: number;
  stats: VariantStats[];
}): ExperimentAnalysis {
  const control = input.stats.find((item) => item.isControl);
  const treatments = input.stats.filter((item) => !item.isControl);
  const lowSampleVariants = input.stats
    .filter((item) => item.exposed < input.minSamplePerVariant)
    .map((item) => item.variantKey);
  const sampleReady = Boolean(control) && lowSampleVariants.length === 0;
  // Several treatments share one control: Bonferroni keeps the family error rate.
  const alpha = BASE_ALPHA / Math.max(1, treatments.length);
  const rate = (item: VariantStats) =>
    item.exposed ? item.qualified / item.exposed : null;

  const comparisons = treatments.map((item): VariantComparison => {
    const base = {
      variantKey: item.variantKey,
      rate: rate(item),
      controlRate: control ? rate(control) : null,
      difference: null,
      interval: null,
      pValue: null,
    };
    if (input.primaryMetric === "revenue")
      return { ...base, signal: "directional_only" };
    if (
      !control ||
      !sampleReady ||
      item.qualified < MIN_CONVERSIONS_PER_VARIANT ||
      control.qualified < MIN_CONVERSIONS_PER_VARIANT
    )
      return { ...base, signal: "insufficient_sample" };
    const result = compareProportions(
      { successes: control.qualified, trials: control.exposed },
      { successes: item.qualified, trials: item.exposed },
      alpha,
    );
    const signal: ComparisonSignal =
      result.pValue >= alpha
        ? "no_clear_difference"
        : result.difference > 0
          ? "likely_better"
          : "likely_worse";
    return { ...base, ...result, signal };
  });

  const revenuePerExposed = input.stats.flatMap((item) =>
    Object.entries(item.revenue)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([currency, minor]) => ({
        variantKey: item.variantKey,
        currency,
        minorPerExposed: item.exposed ? minor / item.exposed : 0,
      })),
  );

  return {
    primaryMetric: input.primaryMetric,
    sampleReady,
    lowSampleVariants,
    alpha,
    comparisons,
    revenuePerExposed,
    confidenceNote: confidenceNote(input.primaryMetric, sampleReady, alpha),
  };
}

function confidenceNote(
  metric: PrimaryMetric,
  sampleReady: boolean,
  alpha: number,
) {
  const level = `${Math.round((1 - alpha) * 1000) / 10}%`;
  if (!sampleReady)
    return "En az bir varyant için örneklem minimumun altında. Eşik karşılanana kadar görünen farklar gürültüdür; kazanan yayınlanamaz.";
  if (metric === "revenue")
    return "Gelir ağır kuyruklu bir dağılıma sahiptir ve anlamlılık testi olmadan para birimi başına raporlanır. Farkları yön göstergesi olarak değerlendirin ve yayınlamadan önce CRM sonuçlarıyla doğrulayın.";
  return `Nitelikli müşteri oranı, karşılaştırma başına %${level.replace("%", "")} güven düzeyinde iki taraflı iki oran testi kullanır. Sinyal bir tahmindir, kesinlik değildir; yanlış olabilir ve test edilmeyen segmentler hakkında bilgi vermez.`;
}
