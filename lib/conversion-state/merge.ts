import type { FieldCandidate } from "./extract";
import {
  sameValue,
  type FieldSource,
  type FieldStateMap,
  type FieldValue,
} from "./fields";

export type FieldWrite = {
  fieldId: string;
  value: FieldValue;
  source: FieldSource;
  confidence: number;
  status: "suggested" | "provided" | "rejected";
};

/**
 * Newest statement wins. For each field the latest candidate is taken (rule
 * and model candidates of the same message: the higher confidence). It is
 * written only when the visitor said it after the stored state was last
 * changed and the value differs. A newer conversation value replaces even a
 * confirmed one, as a fresh suggestion that needs review again.
 */
export function mergeCandidates(
  existing: FieldStateMap,
  candidates: readonly FieldCandidate[],
): FieldWrite[] {
  const latest = new Map<string, FieldCandidate>();
  for (const candidate of candidates) {
    const current = latest.get(candidate.fieldId);
    if (
      !current ||
      candidate.observedAt > current.observedAt ||
      (candidate.observedAt === current.observedAt &&
        candidate.confidence > current.confidence)
    )
      latest.set(candidate.fieldId, candidate);
  }
  const writes: FieldWrite[] = [];
  for (const candidate of latest.values()) {
    const stored = existing[candidate.fieldId];
    if (stored) {
      if (Date.parse(stored.updatedAt) >= Date.parse(candidate.observedAt))
        continue;
      if (sameValue(stored.value, candidate.value)) continue;
    }
    writes.push({
      fieldId: candidate.fieldId,
      value: candidate.value,
      source: candidate.source,
      confidence: Math.round(candidate.confidence * 100) / 100,
      status: "suggested",
    });
  }
  return writes;
}
