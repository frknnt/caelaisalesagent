import type {
  ConversionSchemaDefinition,
  FieldCondition,
} from "@/lib/conversion-schema/types";
import { diffSchemas } from "@/lib/improvements/diff";
import type { DiffEntry } from "@/lib/improvements/types";

import {
  EMPTY_LAYOUT,
  type BindingKind,
  type FlowBinding,
  type FlowLayout,
  type FlowPosition,
} from "./types";

const ID = /^[a-z][a-z0-9_]{1,49}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const POSITION_KEY =
  /^(step|field|cond|tool|result|route):[a-z][a-z0-9_]{0,49}$/;

const clone = <T>(value: T): T => structuredClone(value);

/** Untrusted layout JSON -> safe layout; anything invalid is dropped. */
export function parseLayout(input: unknown): FlowLayout {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return clone(EMPTY_LAYOUT);
  const raw = input as Record<string, unknown>;
  const positions: Record<string, FlowPosition> = {};
  if (raw.positions && typeof raw.positions === "object")
    for (const [key, value] of Object.entries(
      raw.positions as Record<string, unknown>,
    )) {
      const point = value as Partial<FlowPosition> | null;
      if (
        POSITION_KEY.test(key) &&
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y) &&
        Math.abs(point.x!) <= 100_000 &&
        Math.abs(point.y!) <= 100_000
      )
        positions[key] = { x: Math.round(point.x!), y: Math.round(point.y!) };
    }
  const bindings: FlowBinding[] = [];
  if (Array.isArray(raw.bindings))
    for (const item of raw.bindings.slice(0, 50)) {
      const binding = item as Partial<FlowBinding> | null;
      if (
        binding &&
        typeof binding.nodeId === "string" &&
        ID.test(binding.nodeId) &&
        (binding.kind === "tool" ||
          binding.kind === "result" ||
          binding.kind === "route") &&
        typeof binding.targetId === "string" &&
        UUID.test(binding.targetId) &&
        typeof binding.stepId === "string" &&
        ID.test(binding.stepId) &&
        !bindings.some((other) => other.nodeId === binding.nodeId)
      )
        bindings.push({
          nodeId: binding.nodeId,
          kind: binding.kind,
          targetId: binding.targetId,
          stepId: binding.stepId,
        });
    }
  return { positions, bindings };
}

/** Moves a field one slot up or down in render order, across steps. */
export function moveField(
  definition: ConversionSchemaDefinition,
  fieldId: string,
  direction: -1 | 1,
): ConversionSchemaDefinition {
  const next = clone(definition);
  const order = next.steps.flatMap((step) =>
    step.fieldIds.map((id) => ({ stepId: step.id, id })),
  );
  const index = order.findIndex((item) => item.id === fieldId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= order.length) return definition;
  const current = order[index]!;
  const other = order[target]!;
  if (current.stepId !== other.stepId) {
    // Crossing a step boundary moves the field into the neighbouring step,
    // unless that would leave its own step empty.
    const from = next.steps.find((step) => step.id === current.stepId)!;
    const to = next.steps.find((step) => step.id === other.stepId)!;
    if (from.fieldIds.length === 1) return definition;
    from.fieldIds = from.fieldIds.filter((id) => id !== fieldId);
    if (direction === -1) to.fieldIds.push(fieldId);
    else to.fieldIds.unshift(fieldId);
  } else {
    const step = next.steps.find((item) => item.id === current.stepId)!;
    const a = step.fieldIds.indexOf(fieldId);
    const b = step.fieldIds.indexOf(other.id);
    [step.fieldIds[a], step.fieldIds[b]] = [
      step.fieldIds[b]!,
      step.fieldIds[a]!,
    ];
  }
  // Keep `fields` in render order: the schema guard reads conditions in order.
  const rank = new Map(
    next.steps.flatMap((step) => step.fieldIds).map((id, i) => [id, i]),
  );
  next.fields.sort((x, y) => (rank.get(x.id) ?? 0) - (rank.get(y.id) ?? 0));
  return next;
}

export function setCondition(
  definition: ConversionSchemaDefinition,
  fieldId: string,
  condition: FieldCondition | null,
): ConversionSchemaDefinition {
  const next = clone(definition);
  const field = next.fields.find((item) => item.id === fieldId);
  if (!field) return definition;
  if (condition) field.conditions = [condition];
  else delete field.conditions;
  return next;
}

export function updateField(
  definition: ConversionSchemaDefinition,
  fieldId: string,
  patch: { label?: string; required?: boolean },
): ConversionSchemaDefinition {
  const next = clone(definition);
  const field = next.fields.find((item) => item.id === fieldId);
  if (!field) return definition;
  if (patch.label !== undefined) field.label = patch.label;
  if (patch.required !== undefined) field.required = patch.required;
  return next;
}

export function renameStep(
  definition: ConversionSchemaDefinition,
  stepId: string,
  title: string,
): ConversionSchemaDefinition {
  const next = clone(definition);
  const step = next.steps.find((item) => item.id === stepId);
  if (step) step.title = title;
  return next;
}

export function setSuccessMessage(
  definition: ConversionSchemaDefinition,
  message: string,
): ConversionSchemaDefinition {
  const next = clone(definition);
  if (next.successAction.type !== "redirect")
    next.successAction = { ...next.successAction, message };
  return next;
}

export function addBinding(
  layout: FlowLayout,
  kind: BindingKind,
  targetId: string,
  stepId: string,
): FlowLayout {
  const next = clone(layout);
  let n = 1;
  while (next.bindings.some((item) => item.nodeId === `${kind}_${n}`)) n += 1;
  next.bindings.push({ nodeId: `${kind}_${n}`, kind, targetId, stepId });
  return next;
}

export function removeBinding(layout: FlowLayout, nodeId: string): FlowLayout {
  const next = clone(layout);
  next.bindings = next.bindings.filter((item) => item.nodeId !== nodeId);
  for (const key of Object.keys(next.positions))
    if (key.endsWith(`:${nodeId}`) && !key.startsWith("field:"))
      delete next.positions[key];
  return next;
}

export function moveNode(
  layout: FlowLayout,
  nodeId: string,
  from: FlowPosition,
  dx: number,
  dy: number,
): FlowLayout {
  const next = clone(layout);
  next.positions[nodeId] = {
    x: Math.max(0, Math.min(100_000, from.x + dx)),
    y: Math.max(0, Math.min(100_000, from.y + dy)),
  };
  return next;
}

/** Schema diff (P5.3) plus binding changes between two canvas versions. */
export function diffCanvas(
  base: { definition: ConversionSchemaDefinition; layout: FlowLayout } | null,
  next: { definition: ConversionSchemaDefinition; layout: FlowLayout },
): DiffEntry[] {
  const entries = diffSchemas(base?.definition ?? null, next.definition);
  const bindingLabel: Record<BindingKind, string> = {
    tool: "Araç",
    result: "Sonuç",
    route: "Yönlendirme",
  };
  const describe = (binding: FlowBinding) =>
    `${bindingLabel[binding.kind]} → ${binding.targetId.slice(0, 8)}, ${binding.stepId} adımından sonra`;
  const before = new Map(
    (base?.layout.bindings ?? []).map((item) => [item.nodeId, item]),
  );
  const after = new Map(
    next.layout.bindings.map((item) => [item.nodeId, item]),
  );
  for (const [id, binding] of before)
    if (!after.has(id))
      entries.push({
        kind: "removed",
        path: `bindings.${id}`,
        before: describe(binding),
      });
  for (const [id, binding] of after) {
    const previous = before.get(id);
    if (!previous)
      entries.push({
        kind: "added",
        path: `bindings.${id}`,
        after: describe(binding),
      });
    else if (describe(previous) !== describe(binding))
      entries.push({
        kind: "changed",
        path: `bindings.${id}`,
        before: describe(previous),
        after: describe(binding),
      });
  }
  if (base) {
    const stepsBefore = base.definition.steps.map((s) => s.title).join(" | ");
    const stepsAfter = next.definition.steps.map((s) => s.title).join(" | ");
    if (stepsBefore !== stepsAfter)
      entries.push({
        kind: "changed",
        path: "steps",
        before: stepsBefore,
        after: stepsAfter,
      });
  }
  return entries;
}
