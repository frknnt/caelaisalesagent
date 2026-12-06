import { createHash } from "node:crypto";

/**
 * Reference implementation of the database assignment rule
 * (`private.experiment_bucket` + `assign_experiment_variant`). The database is
 * authoritative; this mirror documents the rule and is checked against the
 * same fixed vector in unit and pgTAP tests.
 */
export const BUCKETS = 10_000;

export function experimentBucket(
  salt: string,
  subjectKind: "visitor" | "session",
  subjectId: string,
) {
  const digest = createHash("sha256")
    .update(`${salt}:${subjectKind}:${subjectId}`, "utf8")
    .digest("hex");
  return Number.parseInt(digest.slice(0, 8), 16) % BUCKETS;
}

export function pickVariant<
  T extends { key: string; isControl: boolean; weight: number },
>(bucket: number, variants: readonly T[]): T {
  const ordered = [...variants].sort((a, b) =>
    a.isControl === b.isControl
      ? a.key < b.key
        ? -1
        : a.key > b.key
          ? 1
          : 0
      : a.isControl
        ? -1
        : 1,
  );
  let upper = 0;
  for (const variant of ordered) {
    upper += variant.weight;
    if (bucket < upper) return variant;
  }
  throw new Error("EXPERIMENT_WEIGHTS_INVALID");
}
