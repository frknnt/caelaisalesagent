import {
  validateSchemaDefinition,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

import { bindingNodeId, buildFlowGraph } from "./graph";
import type {
  CanvasReferences,
  FlowBinding,
  FlowGraph,
  FlowIssue,
  FlowLayout,
} from "./types";

/** Every cycle once, as the node path that closes it (iterative DFS). */
export function findCycles(graph: FlowGraph): string[][] {
  const next = new Map<string, string[]>();
  for (const edge of graph.edges)
    next.set(edge.from, [...(next.get(edge.from) ?? []), edge.to]);
  const state = new Map<string, "open" | "done">();
  const cycles: string[][] = [];
  const seen = new Set<string>();
  for (const root of graph.nodes) {
    if (state.has(root.id)) continue;
    const stack: { id: string; index: number }[] = [{ id: root.id, index: 0 }];
    const path: string[] = [root.id];
    state.set(root.id, "open");
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const targets = next.get(top.id) ?? [];
      if (top.index >= targets.length) {
        state.set(top.id, "done");
        stack.pop();
        path.pop();
        continue;
      }
      const target = targets[top.index++]!;
      if (state.get(target) === "open") {
        const cycle = path.slice(path.indexOf(target));
        const key = [...cycle].sort().join("|");
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(cycle);
        }
      } else if (!state.has(target)) {
        state.set(target, "open");
        stack.push({ id: target, index: 0 });
        path.push(target);
      }
    }
  }
  return cycles;
}

function reach(
  from: string[],
  edges: FlowGraph["edges"],
  forward: boolean,
): Set<string> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.kind === "data") continue;
    const [a, b] = forward ? [edge.from, edge.to] : [edge.to, edge.from];
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
  }
  const seen = new Set(from);
  const queue = [...from];
  while (queue.length) {
    const id = queue.shift()!;
    for (const target of adjacency.get(id) ?? [])
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
  }
  return seen;
}

/** Structural problems of any canvas graph. */
export function analyzeGraph(graph: FlowGraph): FlowIssue[] {
  const issues: FlowIssue[] = [];
  for (const cycle of findCycles(graph))
    issues.push({
      code: "cycle",
      nodeIds: cycle,
      message: `Döngü: ${[...cycle, cycle[0]].join(" → ")}. Bir koşul yalnızca daha önceki bir yanıtı okuyabilir.`,
    });
  const fromStart = graph.startId
    ? reach([graph.startId], graph.edges, true)
    : new Set<string>();
  const toEnd = reach([graph.endId], graph.edges, false);
  for (const node of graph.nodes) {
    if (!fromStart.has(node.id))
      issues.push({
        code: toEnd.has(node.id) ? "unreachable" : "dead_end",
        nodeIds: [node.id],
        message: toEnd.has(node.id)
          ? `Ziyaretçi “${node.label}” düğümüne hiçbir zaman ulaşamaz.`
          : `“${node.label}” akışa bağlı değil.`,
      });
    else if (!toEnd.has(node.id))
      issues.push({
        code: "dead_end",
        nodeIds: [node.id],
        message: `“${node.label}” düğümünden tamamlama adımına giden bir yol yok.`,
      });
  }
  return issues;
}

/** Binding checks against the tenant's current objects (mirrors the DB). */
export function bindingIssues(
  bindings: FlowBinding[],
  references: CanvasReferences,
  siteId: string,
  now: Date,
): FlowIssue[] {
  const issues: FlowIssue[] = [];
  for (const binding of bindings) {
    const nodeIds = [bindingNodeId(binding)];
    if (binding.kind === "tool") {
      const connector = references.connectors.find(
        (item) => item.id === binding.targetId,
      );
      const broken =
        !connector ||
        !connector.enabled ||
        (connector.siteId !== null && connector.siteId !== siteId) ||
        (connector.tokenExpiresAt !== null &&
          new Date(connector.tokenExpiresAt) <= now);
      if (broken)
        issues.push({
          code: "broken_connector",
          nodeIds,
          message: connector
            ? `“${connector.name}” bağlantısı ${connector.enabled ? "süresi dolmuş veya başka bir siteye ait" : "devre dışı"}.`
            : "Bağlantı artık mevcut değil.",
        });
    } else if (binding.kind === "result") {
      if (
        !references.resultTemplates.some(
          (item) => item.id === binding.targetId && item.published,
        )
      )
        issues.push({
          code: "missing_result_template",
          nodeIds,
          message: "Sonuç şablonu eksik veya yayınlanmamış.",
        });
    } else if (!references.rubrics.some((item) => item.id === binding.targetId))
      issues.push({
        code: "missing_route",
        nodeIds,
        message: "Nitelendirme rotası artık mevcut değil.",
      });
  }
  return issues;
}

/**
 * Full draft validation: the P2.1 schema validator (which the renderers and
 * the database share), graph structure, and binding health. A draft with any
 * issue is not saved or published.
 */
export function validateCanvas(
  definition: ConversionSchemaDefinition,
  layout: FlowLayout,
  references: CanvasReferences,
  siteId: string,
  now = new Date(),
): { graph: FlowGraph; issues: FlowIssue[] } {
  const graph = buildFlowGraph(definition, layout);
  const issues = analyzeGraph(graph);
  const schema = validateSchemaDefinition(definition);
  // A cycle already explains the "earlier field" schema error.
  if (!schema.ok && !issues.some((issue) => issue.code === "cycle"))
    for (const error of schema.errors)
      issues.push({ code: "schema_invalid", nodeIds: [], message: error });
  issues.push(...bindingIssues(layout.bindings, references, siteId, now));
  return { graph, issues };
}
