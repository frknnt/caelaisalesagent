import type { ConversionSchemaDefinition } from "@/lib/conversion-schema/types";

/**
 * The canvas is a view over the P2.1 conversion schema. Message, field and
 * condition nodes are derived from the schema itself; tool, result and route
 * nodes are bindings to existing tenant objects kept in a per-version overlay.
 */
export const NODE_KINDS = [
  "message",
  "field",
  "condition",
  "tool",
  "result",
  "route",
] as const;
export type FlowNodeKind = (typeof NODE_KINDS)[number];
export type BindingKind = "tool" | "result" | "route";

export type FlowBinding = {
  nodeId: string;
  kind: BindingKind;
  targetId: string;
  stepId: string;
};

export type FlowPosition = { x: number; y: number };

export type FlowLayout = {
  positions: Record<string, FlowPosition>;
  bindings: FlowBinding[];
};

export type FlowNode = {
  id: string;
  kind: FlowNodeKind;
  label: string;
  detail: string;
  /** Schema object the node edits: step id, field id or binding node id. */
  ref: string;
};

export type FlowEdgeKind = "next" | "when_true" | "skip" | "data";
export type FlowEdge = { from: string; to: string; kind: FlowEdgeKind };

export type FlowGraph = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  startId: string | null;
  endId: string;
};

export type FlowIssueCode =
  | "schema_invalid"
  | "cycle"
  | "dead_end"
  | "unreachable"
  | "broken_connector"
  | "missing_result_template"
  | "missing_route";

export type FlowIssue = {
  code: FlowIssueCode;
  nodeIds: string[];
  message: string;
};

export type CanvasReferences = {
  connectors: {
    id: string;
    name: string;
    kind: string;
    enabled: boolean;
    siteId: string | null;
    tokenExpiresAt: string | null;
  }[];
  resultTemplates: { id: string; name: string; published: boolean }[];
  rubrics: { id: string; name: string }[];
};

export type CanvasDraft = {
  definition: ConversionSchemaDefinition;
  layout: FlowLayout;
};

export const EMPTY_LAYOUT: FlowLayout = { positions: {}, bindings: [] };
