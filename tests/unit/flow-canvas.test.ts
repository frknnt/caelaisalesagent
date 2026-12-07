import { describe, expect, it } from "vitest";

import {
  leadTemplate,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import {
  analyzeGraph,
  findCycles,
  validateCanvas,
} from "@/lib/flow-canvas/analyze";
import {
  addBinding,
  diffCanvas,
  moveField,
  moveNode,
  parseLayout,
  setCondition,
} from "@/lib/flow-canvas/edit";
import { buildFlowGraph } from "@/lib/flow-canvas/graph";
import { simulateFlow } from "@/lib/flow-canvas/simulate";
import type {
  CanvasReferences,
  FlowGraph,
  FlowLayout,
} from "@/lib/flow-canvas/types";
import { scanPasses, scanTemplateContent } from "@/lib/flow-marketplace/scan";
import { templatePacks } from "@/lib/onboarding/template-packs";

const site = "a0000000-0000-4000-8000-000000000101";
const healthy = "a0000000-0000-4000-8000-000000006301";
const disabled = "a0000000-0000-4000-8000-000000006302";
const expired = "a0000000-0000-4000-8000-000000006303";
const otherSite = "a0000000-0000-4000-8000-000000006304";
const rubric = "a0000000-0000-4000-8000-000000006311";
const now = new Date("2026-12-06T12:00:00Z");
const refs: CanvasReferences = {
  connectors: [
    {
      id: healthy,
      name: "CRM",
      kind: "generic_crm",
      enabled: true,
      siteId: null,
      tokenExpiresAt: null,
    },
    {
      id: disabled,
      name: "Hook",
      kind: "webhook",
      enabled: false,
      siteId: null,
      tokenExpiresAt: null,
    },
    {
      id: expired,
      name: "Cal",
      kind: "calendar",
      enabled: true,
      siteId: site,
      tokenExpiresAt: "2026-12-01T00:00:00Z",
    },
    {
      id: otherSite,
      name: "Other",
      kind: "webhook",
      enabled: true,
      siteId: "b0000000-0000-4000-8000-000000000101",
      tokenExpiresAt: null,
    },
  ],
  resultTemplates: [],
  rubrics: [{ id: rubric, name: "Sales route" }],
};
const empty: FlowLayout = { positions: {}, bindings: [] };
const codes = (definition: ConversionSchemaDefinition, layout = empty) =>
  validateCanvas(definition, layout, refs, site, now).issues.map((i) => i.code);

describe("canvas over the existing schema", () => {
  it("shows existing schemas with no issues and every node kind", () => {
    expect(codes(leadTemplate)).toEqual([]);
    for (const pack of Object.values(templatePacks))
      expect(codes(pack.schema)).toEqual([]);
    const layout = addBinding(
      addBinding(empty, "tool", healthy, "needs_step"),
      "route",
      rubric,
      "needs_step",
    );
    const graph = buildFlowGraph(leadTemplate, layout);
    expect(new Set(graph.nodes.map((node) => node.kind))).toEqual(
      new Set(["message", "field", "condition", "tool", "route"]),
    );
    expect(codes(leadTemplate, layout)).toEqual([]);
  });

  it("layout edits never touch the schema", () => {
    const before = structuredClone(leadTemplate);
    const layout = moveNode(empty, "field:full_name", { x: 10, y: 10 }, 32, 16);
    expect(layout.positions["field:full_name"]).toEqual({ x: 42, y: 26 });
    expect(leadTemplate).toEqual(before);
    expect(
      diffCanvas(
        { definition: leadTemplate, layout: empty },
        { definition: leadTemplate, layout },
      ),
    ).toEqual([]);
  });

  it("detects a condition on itself as a cycle", () => {
    const def = setCondition(leadTemplate, "details", {
      fieldId: "details",
      operator: "is_set",
    });
    const cycles = findCycles(buildFlowGraph(def, empty));
    expect(cycles).toHaveLength(1);
    expect(cycles[0]).toEqual(
      expect.arrayContaining(["cond:details", "field:details"]),
    );
    expect(codes(def)).toEqual(["cycle"]);
  });

  it("detects a condition on a later field (back edge) as a cycle", () => {
    const def = setCondition(leadTemplate, "full_name", {
      fieldId: "interest",
      operator: "equals",
      value: "demo",
    });
    expect(codes(def)).toContain("cycle");
    // Moving the field below its source resolves it.
    let moved = def;
    for (let i = 0; i < 3; i += 1) moved = moveField(moved, "full_name", 1);
    expect(
      moved.steps.flatMap((s) => s.fieldIds).indexOf("full_name"),
    ).toBeGreaterThan(
      moved.steps.flatMap((s) => s.fieldIds).indexOf("interest"),
    );
    expect(codes(moved)).toEqual([]);
  });

  it("reports unreachable fields and detached dead ends", () => {
    const def = setCondition(leadTemplate, "details", {
      fieldId: "interest",
      operator: "equals",
      value: "support",
    });
    const issues = validateCanvas(def, empty, refs, site, now).issues;
    expect(issues.map((i) => [i.code, i.nodeIds[0]])).toEqual([
      ["unreachable", "field:details"],
    ]);
    const detached = addBinding(empty, "tool", healthy, "gone_step");
    expect(codes(leadTemplate, detached)).toEqual(["dead_end"]);
    const graph: FlowGraph = {
      nodes: ["a", "b", "c", "end"].map((id) => ({
        id,
        kind: "field",
        label: id,
        detail: "",
        ref: id,
      })),
      edges: [
        { from: "a", to: "b", kind: "next" },
        { from: "a", to: "c", kind: "next" },
        { from: "b", to: "end", kind: "next" },
      ],
      startId: "a",
      endId: "end",
    };
    expect(analyzeGraph(graph).map((i) => [i.code, i.nodeIds[0]])).toEqual([
      ["dead_end", "c"],
    ]);
  });

  it("flags broken connectors and accepts a healthy one", () => {
    for (const target of [
      disabled,
      expired,
      otherSite,
      "a0000000-0000-4000-8000-000000009999",
    ])
      expect(
        codes(leadTemplate, addBinding(empty, "tool", target, "needs_step")),
      ).toEqual(["broken_connector"]);
    expect(
      codes(leadTemplate, addBinding(empty, "tool", healthy, "needs_step")),
    ).toEqual([]);
    expect(
      codes(leadTemplate, addBinding(empty, "result", healthy, "needs_step")),
    ).toEqual(["missing_result_template"]);
    expect(
      codes(leadTemplate, addBinding(empty, "route", healthy, "needs_step")),
    ).toEqual(["missing_route"]);
  });

  it("simulates branches with the renderer rules and no side effects", () => {
    const layout = addBinding(empty, "tool", healthy, "needs_step");
    const demo = simulateFlow(leadTemplate, layout, {
      full_name: "Ada Test",
      work_email: "ada@example.test",
      interest: "demo",
      details: "Need a demo",
      marketing_consent: true,
    });
    expect(demo.ok).toBe(true);
    expect(demo.trace.find((s) => s.nodeId === "field:details")?.outcome).toBe(
      "shown",
    );
    expect(demo.trace.find((s) => s.nodeId === "tool:tool_1")?.outcome).toBe(
      "dry_run",
    );
    const pricing = simulateFlow(leadTemplate, layout, {
      full_name: "Ada Test",
      work_email: "ada@example.test",
      interest: "pricing",
      details: "ignored",
      marketing_consent: true,
    });
    expect(pricing.ok).toBe(true);
    expect(
      pricing.trace.find((s) => s.nodeId === "cond:details")?.outcome,
    ).toBe("hidden");
    const blocked = simulateFlow(leadTemplate, layout, { work_email: "nope" });
    expect(blocked.ok).toBe(false);
    expect(blocked.trace.at(-1)?.outcome).toBe("blocked");
  });

  it("diffs schema and binding changes between versions", () => {
    const next = {
      definition: { ...leadTemplate, title: "New title" },
      layout: addBinding(empty, "tool", healthy, "needs_step"),
    };
    const entries = diffCanvas(
      { definition: leadTemplate, layout: empty },
      next,
    );
    expect(entries.map((e) => `${e.kind}:${e.path}`)).toEqual([
      "changed:title",
      "added:bindings.tool_1",
    ]);
  });

  it("drops untrusted layout entries", () => {
    const layout = parseLayout({
      positions: {
        "field:a1": { x: 1, y: 2 },
        "<script>": { x: 1, y: 1 },
        "step:b2": { x: "1", y: 2 },
      },
      bindings: [
        {
          nodeId: "tool_1",
          kind: "tool",
          targetId: healthy,
          stepId: "needs_step",
        },
        {
          nodeId: "tool_1",
          kind: "tool",
          targetId: healthy,
          stepId: "needs_step",
        },
        { nodeId: "x", kind: "shell", targetId: "1", stepId: "s" },
      ],
      extra: "ignored",
    });
    expect(layout).toEqual({
      positions: { "field:a1": { x: 1, y: 2 } },
      bindings: [
        {
          nodeId: "tool_1",
          kind: "tool",
          targetId: healthy,
          stepId: "needs_step",
        },
      ],
    });
  });
});

describe("template security scan preview", () => {
  const withLabel = (label: string) => ({
    definition: {
      ...leadTemplate,
      fields: [{ ...leadTemplate.fields[0]!, label }],
    },
  });
  it("finds secrets without echoing them", () => {
    const findings = scanTemplateContent(
      withLabel("token sk_live_abcdefghijkl123"),
    );
    expect(findings).toEqual([
      { code: "secret_key", count: 1, severity: "block" },
    ]);
    expect(JSON.stringify(findings)).not.toContain("sk_live");
    expect(scanPasses(findings, "private")).toBe(false);
  });
  it("finds script injection, hidden controls and ReDoS patterns", () => {
    expect(
      scanTemplateContent(withLabel('<img src=x onerror="alert(1)">')).map(
        (f) => f.code,
      ),
    ).toEqual(["script_injection"]);
    expect(
      scanTemplateContent(withLabel("Name‮evil")).map((f) => f.code),
    ).toEqual(["hidden_control"]);
    const redos = {
      definition: { fields: [{ validations: { pattern: "^(a+)+$" } }] },
    };
    expect(scanTemplateContent(redos).map((f) => f.code)).toEqual([
      "unsafe_pattern",
    ]);
  });
  it("blocks tenant contact data only for public templates", () => {
    const findings = scanTemplateContent(
      withLabel("Write to sales@tenant.example"),
    );
    expect(findings.map((f) => f.code)).toEqual(["personal_data"]);
    expect(scanPasses(findings, "private")).toBe(true);
    expect(scanPasses(findings, "public")).toBe(false);
  });
  it("passes existing templates", () => {
    expect(scanTemplateContent({ definition: leadTemplate })).toEqual([]);
    for (const pack of Object.values(templatePacks))
      expect(scanTemplateContent({ definition: pack.schema })).toEqual([]);
  });
});
