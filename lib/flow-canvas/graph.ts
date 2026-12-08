import type {
  ConversionField,
  ConversionSchemaDefinition,
  FieldCondition,
} from "@/lib/conversion-schema/types";

import type {
  FlowBinding,
  FlowEdge,
  FlowGraph,
  FlowLayout,
  FlowNode,
  FlowPosition,
} from "./types";

export const stepNodeId = (id: string) => `step:${id}`;
export const fieldNodeId = (id: string) => `field:${id}`;
export const conditionNodeId = (fieldId: string) => `cond:${fieldId}`;
export const bindingNodeId = (binding: FlowBinding) =>
  `${binding.kind}:${binding.nodeId}`;
export const END_NODE_ID = "route:end";

/** A condition no answer can satisfy hides its field forever. */
export function conditionSatisfiable(
  condition: FieldCondition,
  fields: ConversionField[],
) {
  if (condition.operator !== "equals" && condition.operator !== "contains")
    return true;
  const source = fields.find((field) => field.id === condition.fieldId);
  if (!source || (source.type !== "select" && source.type !== "multi"))
    return true;
  return (source.options ?? []).some(
    (option) => option.value === condition.value,
  );
}

function describeCondition(condition: FieldCondition) {
  const operator = {
    equals: "eşittir",
    not_equals: "eşit değildir",
    contains: "içerir",
    is_set: "yanıtlanmıştır",
  }[condition.operator];
  return condition.operator === "is_set"
    ? `${condition.fieldId} yanıtlanmış`
    : `${condition.fieldId} ${operator} “${condition.value ?? ""}”`;
}

const fieldTypeLabel: Record<string, string> = {
  text: "Metin",
  textarea: "Uzun metin",
  email: "E-posta",
  phone: "Telefon",
  number: "Sayı",
  select: "Seçim",
  multi: "Çoklu seçim",
  date: "Tarih",
  file: "Dosya",
  consent: "İzin",
};

const bindingKindLabel: Record<string, string> = {
  tool: "Araç",
  result: "Sonuç",
  route: "Yönlendirme",
};

function successDetail(definition: ConversionSchemaDefinition) {
  const action = definition.successAction;
  return action.type === "redirect"
    ? `${action.url} adresine yönlendir`
    : `${action.type === "handoff" ? "Temsilciye aktar" : "Mesaj"}: ${action.message}`;
}

/**
 * Builds the canvas graph from the schema and overlay. Flow edges follow the
 * renderer order (steps, then fields); a condition sits before its field with
 * a "when_true" edge into the field and a "skip" edge past it. "data" edges
 * point from the answered field to the condition that reads it, so a
 * condition on a later field (or itself) shows up as a cycle.
 */
export function buildFlowGraph(
  definition: ConversionSchemaDefinition,
  layout: FlowLayout,
  labels: (binding: FlowBinding) => string = (binding) => binding.targetId,
): FlowGraph {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const fieldById = new Map(
    definition.fields.map((field) => [field.id, field]),
  );
  let pending: string[] = [];
  const link = (to: string, kind: FlowEdge["kind"] = "next") => {
    for (const from of pending) edges.push({ from, to, kind });
  };

  for (const step of definition.steps) {
    const stepId = stepNodeId(step.id);
    nodes.push({
      id: stepId,
      kind: "message",
      label: step.title,
      detail: `Adım ${step.id}`,
      ref: step.id,
    });
    link(stepId);
    pending = [stepId];
    for (const fieldId of step.fieldIds) {
      const field = fieldById.get(fieldId);
      if (!field) continue;
      const id = fieldNodeId(field.id);
      const conditions = field.conditions ?? [];
      nodes.push({
        id,
        kind: "field",
        label: field.label,
        detail: `${fieldTypeLabel[field.type] ?? field.type}${field.required ? " · zorunlu" : ""}`,
        ref: field.id,
      });
      if (conditions.length) {
        const condId = conditionNodeId(field.id);
        nodes.push({
          id: condId,
          kind: "condition",
          label: `“${field.label}” alanını göster`,
          detail: conditions.map(describeCondition).join(" ve "),
          ref: field.id,
        });
        link(condId);
        if (
          conditions.every((condition) =>
            conditionSatisfiable(condition, definition.fields),
          )
        )
          edges.push({ from: condId, to: id, kind: "when_true" });
        for (const condition of conditions)
          edges.push({
            from: fieldNodeId(condition.fieldId),
            to: condId,
            kind: "data",
          });
        pending = [id, condId];
        // The skip edge is created when the next node links from `pending`.
      } else {
        link(id);
        pending = [id];
      }
    }
    for (const binding of layout.bindings.filter(
      (item) => item.stepId === step.id,
    )) {
      const id = bindingNodeId(binding);
      nodes.push({
        id,
        kind: binding.kind,
        label: labels(binding),
        detail: bindingKindLabel[binding.kind] ?? binding.kind,
        ref: binding.nodeId,
      });
      link(id);
      pending = [id];
    }
  }
  nodes.push({
    id: END_NODE_ID,
    kind: "route",
    label: "Tamamla",
    detail: successDetail(definition),
    ref: "successAction",
  });
  link(END_NODE_ID);
  // Bindings attached to a step that does not exist are detached nodes.
  const stepIds = new Set(definition.steps.map((step) => step.id));
  for (const binding of layout.bindings.filter(
    (item) => !stepIds.has(item.stepId),
  ))
    nodes.push({
      id: bindingNodeId(binding),
      kind: binding.kind,
      label: labels(binding),
      detail: `${bindingKindLabel[binding.kind] ?? binding.kind} · bağlı değil`,
      ref: binding.nodeId,
    });
  // A condition followed by another node: the edge from the condition is a skip.
  for (const edge of edges)
    if (edge.kind === "next" && edge.from.startsWith("cond:"))
      edge.kind = "skip";
  return {
    nodes,
    edges,
    startId: definition.steps[0] ? stepNodeId(definition.steps[0].id) : null,
    endId: END_NODE_ID,
  };
}

/** Column per step, row per node; used when a node has no saved position. */
export function autoLayout(
  graph: FlowGraph,
  saved: Record<string, FlowPosition> = {},
): Record<string, FlowPosition> {
  const positions: Record<string, FlowPosition> = {};
  let column = -1;
  let row = 0;
  for (const node of graph.nodes) {
    if (node.kind === "message" || node.id === END_NODE_ID) {
      column += 1;
      row = 0;
    }
    positions[node.id] = saved[node.id] ?? {
      x: 24 + column * 260,
      y: 24 + row * 112,
    };
    row += 1;
  }
  return positions;
}
