"use client";

import { useMemo, useState, type KeyboardEvent } from "react";

import type {
  ConversionAnswers,
  ConversionSchemaDefinition,
  FieldCondition,
} from "@/lib/conversion-schema/types";
import { validateCanvas } from "@/lib/flow-canvas/analyze";
import {
  addBinding,
  diffCanvas,
  moveField,
  moveNode,
  removeBinding,
  renameStep,
  setCondition,
  setSuccessMessage,
  updateField,
} from "@/lib/flow-canvas/edit";
import { autoLayout, END_NODE_ID } from "@/lib/flow-canvas/graph";
import type { LoadedCanvas } from "@/lib/flow-canvas/repository";
import {
  simulateFlow,
  type SimulationResult,
} from "@/lib/flow-canvas/simulate";
import type {
  BindingKind,
  CanvasReferences,
  FlowLayout,
  FlowNode,
} from "@/lib/flow-canvas/types";
import {
  FINDING_TEXT,
  scanPasses,
  scanTemplateContent,
} from "@/lib/flow-marketplace/scan";

import {
  publishCanvas,
  rollbackCanvas,
  saveCanvas,
  shareTemplate,
} from "../actions";

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  "focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
const input =
  "focus-ring border-line mt-1 min-h-11 w-full rounded-lg border bg-white px-3 py-2";
const panel = "rounded-card border-line bg-paper space-y-4 border p-5";

const NODE_W = 208;
const NODE_H = 76;
const STEP = 16;

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  message: "Message",
  field: "Field",
  condition: "Condition",
  tool: "Tool",
  result: "Result",
  route: "Route",
};

type Props = {
  siteId: string;
  canvas: LoadedCanvas;
  references: CanvasReferences & { connectorsVisible: boolean };
  canManage: boolean;
  canPublishPublic: boolean;
  ownTemplates: { id: string; name: string; visibility: string }[];
};

export function FlowCanvasEditor({
  siteId,
  canvas,
  references,
  canManage,
  canPublishPublic,
  ownTemplates,
}: Props) {
  const [definition, setDefinition] = useState(canvas.definition);
  const [layout, setLayout] = useState<FlowLayout>(canvas.layout);
  const [selected, setSelected] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const targetName = (kind: BindingKind, id: string) =>
    (kind === "tool"
      ? references.connectors
      : kind === "result"
        ? references.resultTemplates
        : references.rubrics
    ).find((item) => item.id === id)?.name ?? "Unknown target";

  const { graph, issues } = useMemo(() => {
    const result = validateCanvas(definition, layout, references, siteId);
    const named = result.graph.nodes.map((node) => {
      const binding = layout.bindings.find(
        (item) => `${item.kind}:${item.nodeId}` === node.id,
      );
      return binding
        ? { ...node, label: targetName(binding.kind, binding.targetId) }
        : node;
    });
    return {
      graph: { ...result.graph, nodes: named },
      issues: result.issues.filter(
        (issue) =>
          issue.code !== "broken_connector" || references.connectorsVisible,
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definition, layout, references, siteId]);

  const positions = useMemo(
    () => autoLayout(graph, layout.positions),
    [graph, layout.positions],
  );
  const width =
    Math.max(...Object.values(positions).map((p) => p.x)) + NODE_W + 32;
  const height =
    Math.max(...Object.values(positions).map((p) => p.y)) + NODE_H + 32;
  const issueNodes = new Set(issues.flatMap((issue) => issue.nodeIds));
  const dirty =
    JSON.stringify(definition) !== JSON.stringify(canvas.definition) ||
    JSON.stringify(layout) !== JSON.stringify(canvas.layout);
  const diff = useMemo(
    () => diffCanvas(canvas.published, { definition, layout }),
    [canvas.published, definition, layout],
  );
  const node = graph.nodes.find((item) => item.id === selected) ?? null;

  function onNodeKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (!event.altKey || !canManage) return;
    const delta: Record<string, [number, number]> = {
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
    };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    const from = positions[id]!;
    setLayout((current) => moveNode(current, id, from, move[0], move[1]));
    setAnnounce(`Moved to ${from.x + move[0]}, ${from.y + move[1]}`);
  }

  return (
    <div className="space-y-6">
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <section aria-labelledby="issues-heading" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="issues-heading" className="display-sm">
            Draft validation
          </h2>
          <p className="text-caption">
            {canvas.schema.name} · v{canvas.version.versionNumber} (
            {canvas.version.state}){dirty ? " · unsaved changes" : ""}
          </p>
        </div>
        {issues.length ? (
          <ul className="space-y-2" aria-label="Validation issues">
            {issues.map((issue, index) => (
              <li
                key={`${issue.code}-${index}`}
                className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm"
              >
                <span className="font-semibold">
                  {issue.code.replaceAll("_", " ")}
                </span>
                {": "}
                {issue.message}
                {issue.nodeIds[0] ? (
                  <button
                    type="button"
                    className="focus-ring text-link ml-2 min-h-11 underline"
                    onClick={() => setSelected(issue.nodeIds[0]!)}
                  >
                    Show node
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm" role="status">
            No issues: no cycles, dead ends, unreachable fields or broken
            connectors.
          </p>
        )}
        {!references.connectorsVisible &&
        layout.bindings.some((b) => b.kind === "tool") ? (
          <p className="text-caption">
            Your role cannot list connectors; their health is checked when you
            save.
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="canvas-heading" className={panel}>
          <h2 id="canvas-heading" className="display-sm">
            Canvas
          </h2>
          <p className="text-caption">
            Tab through nodes in flow order; Enter selects. Alt + arrow keys
            move the selected node. On small screens nodes are listed in flow
            order.
          </p>
          <div className="overflow-x-auto md:max-h-[36rem] md:overflow-auto">
            <div className="relative">
              <div
                aria-hidden="true"
                className="hidden md:block"
                style={{ width, height }}
              >
                <svg width={width} height={height} className="absolute inset-0">
                  <defs>
                    <marker
                      id="arrow"
                      viewBox="0 0 10 10"
                      refX="9"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M0 0L10 5L0 10z" fill="currentColor" />
                    </marker>
                  </defs>
                  {graph.edges.map((edge, index) => {
                    const a = positions[edge.from];
                    const b = positions[edge.to];
                    if (!a || !b) return null;
                    return (
                      <line
                        key={index}
                        x1={a.x + NODE_W / 2}
                        y1={a.y + NODE_H}
                        x2={b.x + NODE_W / 2}
                        y2={b.y}
                        stroke="currentColor"
                        strokeWidth={edge.kind === "data" ? 1 : 1.5}
                        strokeDasharray={
                          edge.kind === "data"
                            ? "4 4"
                            : edge.kind === "skip"
                              ? "8 4"
                              : undefined
                        }
                        className={
                          edge.kind === "data"
                            ? "text-sky-700"
                            : "text-neutral-500"
                        }
                        markerEnd="url(#arrow)"
                      />
                    );
                  })}
                </svg>
              </div>
              <ol
                aria-label="Flow nodes"
                className="space-y-2 md:absolute md:inset-0 md:space-y-0"
              >
                {graph.nodes.map((item) => {
                  const point = positions[item.id]!;
                  const problem = issueNodes.has(item.id);
                  return (
                    <li
                      key={item.id}
                      className="md:absolute"
                      style={{ left: point.x, top: point.y }}
                    >
                      <button
                        type="button"
                        aria-pressed={selected === item.id}
                        aria-label={`${KIND_LABEL[item.kind]}: ${item.label}${problem ? " (has an issue)" : ""}`}
                        onClick={() => setSelected(item.id)}
                        onKeyDown={(event) => onNodeKey(event, item.id)}
                        className={`focus-ring flex w-full flex-col items-start rounded-lg border bg-white px-3 py-2 text-left text-sm md:h-[76px] md:w-[208px] aria-pressed:ring-2 aria-pressed:ring-black ${
                          problem ? "border-red-500" : "border-line"
                        }`}
                      >
                        <span className="text-caption">
                          {KIND_LABEL[item.kind]}
                          {problem ? " · issue" : ""}
                        </span>
                        <span className="w-full truncate font-semibold">
                          {item.label}
                        </span>
                        <span className="text-caption w-full truncate">
                          {item.detail}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <Inspector
            node={node}
            definition={definition}
            layout={layout}
            canManage={canManage}
            targetName={targetName}
            onDefinition={setDefinition}
            onLayout={setLayout}
            onRemoved={() => setSelected(null)}
          />
          {canManage ? (
            <AddNode
              definition={definition}
              references={references}
              onAdd={(kind, targetId, stepId) =>
                setLayout((current) =>
                  addBinding(current, kind, targetId, stepId),
                )
              }
            />
          ) : null}
        </div>
      </div>

      <Simulator
        definition={definition}
        layout={layout}
        labelOf={(id) => graph.nodes.find((n) => n.id === id)?.label ?? id}
      />

      <section aria-labelledby="diff-heading" className={panel}>
        <h2 id="diff-heading" className="display-sm">
          Version diff
        </h2>
        <p className="text-caption">
          Working copy compared with the published version
          {canvas.published ? "" : " (nothing published yet)"}.
        </p>
        {diff.length ? (
          <ul className="space-y-1 text-sm" aria-label="Changes">
            {diff.map((entry, index) => (
              <li key={index} className="break-words">
                <span className="font-semibold">{entry.kind}</span>{" "}
                <code>{entry.path}</code>
                {entry.before ? ` · was ${entry.before}` : ""}
                {entry.after ? ` · now ${entry.after}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No differences.</p>
        )}
      </section>

      {canManage ? (
        <section aria-labelledby="save-heading" className={panel}>
          <h2 id="save-heading" className="display-sm">
            Save and publish
          </h2>
          <form action={saveCanvas} className="space-y-3">
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="schemaId" value={canvas.schema.id} />
            <input
              type="hidden"
              name="expectedDraftId"
              value={canvas.schema.draftVersionId ?? ""}
            />
            <input type="hidden" name="name" value={canvas.schema.name} />
            <input
              type="hidden"
              name="payload"
              value={JSON.stringify({ definition, layout })}
            />
            <button
              type="submit"
              className={primary}
              disabled={issues.length > 0 || !dirty}
            >
              Save draft
            </button>
            {issues.length ? (
              <p className="text-caption">
                Fix the validation issues before saving.
              </p>
            ) : null}
          </form>
          <ul className="space-y-2" aria-label="Versions">
            {canvas.versions.map((version) => (
              <li
                key={version.id}
                className="border-line flex flex-wrap items-center gap-3 rounded-lg border bg-white p-3 text-sm"
              >
                <span className="font-semibold">v{version.versionNumber}</span>
                <span>{version.state}</span>
                <span className="text-caption">
                  {version.hasCanvas ? "canvas" : "auto layout"}
                </span>
                {version.state === "draft" ? (
                  <form action={publishCanvas} className="ml-auto">
                    <input type="hidden" name="siteId" value={siteId} />
                    <input
                      type="hidden"
                      name="schemaId"
                      value={canvas.schema.id}
                    />
                    <input type="hidden" name="versionId" value={version.id} />
                    <button type="submit" className={primary} disabled={dirty}>
                      Publish v{version.versionNumber}
                    </button>
                  </form>
                ) : null}
                {version.state === "archived" ? (
                  <form action={rollbackCanvas} className="ml-auto">
                    <input type="hidden" name="siteId" value={siteId} />
                    <input
                      type="hidden"
                      name="schemaId"
                      value={canvas.schema.id}
                    />
                    <input type="hidden" name="versionId" value={version.id} />
                    <button type="submit" className={button}>
                      Roll back to v{version.versionNumber}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          {dirty ? (
            <p className="text-caption">Save the draft before publishing.</p>
          ) : null}
        </section>
      ) : null}

      {canManage ? (
        <ShareTemplate
          siteId={siteId}
          versionId={canvas.version.id}
          definition={canvas.definition}
          canPublishPublic={canPublishPublic}
          ownTemplates={ownTemplates}
        />
      ) : null}
    </div>
  );
}

function Inspector({
  node,
  definition,
  layout,
  canManage,
  targetName,
  onDefinition,
  onLayout,
  onRemoved,
}: {
  node: FlowNode | null;
  definition: ConversionSchemaDefinition;
  layout: FlowLayout;
  canManage: boolean;
  targetName: (kind: BindingKind, id: string) => string;
  onDefinition: (next: ConversionSchemaDefinition) => void;
  onLayout: (next: FlowLayout) => void;
  onRemoved: () => void;
}) {
  const disabled = !canManage;
  const field =
    node && (node.kind === "field" || node.kind === "condition")
      ? definition.fields.find((item) => item.id === node.ref)
      : undefined;
  const step =
    node?.kind === "message"
      ? definition.steps.find((item) => item.id === node.ref)
      : undefined;
  const binding = node
    ? layout.bindings.find((item) => `${item.kind}:${item.nodeId}` === node.id)
    : undefined;
  return (
    <section aria-labelledby="inspector-heading" className={panel}>
      <h2 id="inspector-heading" className="display-sm">
        {node ? `${KIND_LABEL[node.kind]} node` : "Inspector"}
      </h2>
      {!node ? (
        <p className="text-sm">Select a node on the canvas to edit it.</p>
      ) : null}
      {step ? (
        <label className="block text-sm font-semibold">
          Step title
          <input
            className={input}
            value={step.title}
            disabled={disabled}
            maxLength={80}
            onChange={(event) =>
              onDefinition(renameStep(definition, step.id, event.target.value))
            }
          />
        </label>
      ) : null}
      {field && node?.kind === "field" ? (
        <div className="space-y-3">
          <label className="block text-sm font-semibold">
            Field label
            <input
              className={input}
              value={field.label}
              disabled={disabled}
              maxLength={120}
              onChange={(event) =>
                onDefinition(
                  updateField(definition, field.id, {
                    label: event.target.value,
                  }),
                )
              }
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={field.required}
              disabled={disabled}
              onChange={(event) =>
                onDefinition(
                  updateField(definition, field.id, {
                    required: event.target.checked,
                  }),
                )
              }
            />
            Required
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() => onDefinition(moveField(definition, field.id, -1))}
            >
              Move earlier
            </button>
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() => onDefinition(moveField(definition, field.id, 1))}
            >
              Move later
            </button>
          </div>
        </div>
      ) : null}
      {field ? (
        <ConditionEditor
          key={field.id}
          fieldId={field.id}
          definition={definition}
          disabled={disabled}
          onChange={(condition) =>
            onDefinition(setCondition(definition, field.id, condition))
          }
        />
      ) : null}
      {binding ? (
        <div className="space-y-3 text-sm">
          <p>
            {KIND_LABEL[binding.kind]} →{" "}
            <span className="font-semibold">
              {targetName(binding.kind, binding.targetId)}
            </span>{" "}
            after step <code>{binding.stepId}</code>
          </p>
          <button
            type="button"
            className={button}
            disabled={disabled}
            onClick={() => {
              onLayout(removeBinding(layout, binding.nodeId));
              onRemoved();
            }}
          >
            Remove node
          </button>
        </div>
      ) : null}
      {node?.id === END_NODE_ID ? (
        definition.successAction.type === "redirect" ? (
          <p className="text-sm">
            Redirects to {definition.successAction.url}. Edit redirects in
            conversion forms.
          </p>
        ) : (
          <label className="block text-sm font-semibold">
            Finish message
            <textarea
              className={input}
              value={definition.successAction.message}
              disabled={disabled}
              maxLength={500}
              onChange={(event) =>
                onDefinition(setSuccessMessage(definition, event.target.value))
              }
            />
          </label>
        )
      ) : null}
    </section>
  );
}

function ConditionEditor({
  fieldId,
  definition,
  disabled,
  onChange,
}: {
  fieldId: string;
  definition: ConversionSchemaDefinition;
  disabled: boolean;
  onChange: (condition: FieldCondition | null) => void;
}) {
  const current = definition.fields.find((item) => item.id === fieldId)
    ?.conditions?.[0];
  const source = definition.fields.find((item) => item.id === current?.fieldId);
  const update = (patch: Partial<FieldCondition>) => {
    const next = {
      ...(current ?? { fieldId: "", operator: "equals" as const }),
      ...patch,
    };
    if (!next.fieldId) return onChange(null);
    if (next.operator === "is_set") delete next.value;
    else next.value = next.value ?? "";
    onChange(next);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">
        Show this field only when
      </legend>
      <label className="block text-sm">
        Answer of
        <select
          className={input}
          value={current?.fieldId ?? ""}
          disabled={disabled}
          onChange={(event) => update({ fieldId: event.target.value })}
        >
          <option value="">Always show (no condition)</option>
          {definition.fields.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} ({item.id})
            </option>
          ))}
        </select>
      </label>
      {current ? (
        <>
          <label className="block text-sm">
            Operator
            <select
              className={input}
              value={current.operator}
              disabled={disabled}
              onChange={(event) =>
                update({
                  operator: event.target.value as FieldCondition["operator"],
                })
              }
            >
              <option value="equals">equals</option>
              <option value="not_equals">does not equal</option>
              <option value="contains">contains</option>
              <option value="is_set">is answered</option>
            </select>
          </label>
          {current.operator !== "is_set" ? (
            <label className="block text-sm">
              Value
              {source?.options ? (
                <select
                  className={input}
                  value={current.value ?? ""}
                  disabled={disabled}
                  onChange={(event) => update({ value: event.target.value })}
                >
                  {!source.options.some(
                    (option) => option.value === current.value,
                  ) ? (
                    <option value={current.value ?? ""}>
                      {current.value || "(choose)"}
                    </option>
                  ) : null}
                  {source.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={input}
                  value={current.value ?? ""}
                  disabled={disabled}
                  maxLength={200}
                  onChange={(event) => update({ value: event.target.value })}
                />
              )}
            </label>
          ) : null}
        </>
      ) : null}
    </fieldset>
  );
}

function AddNode({
  definition,
  references,
  onAdd,
}: {
  definition: ConversionSchemaDefinition;
  references: CanvasReferences & { connectorsVisible: boolean };
  onAdd: (kind: BindingKind, targetId: string, stepId: string) => void;
}) {
  const [kind, setKind] = useState<BindingKind>("tool");
  const targets =
    kind === "tool"
      ? references.connectors.map((item) => ({
          id: item.id,
          name: `${item.name}${item.enabled ? "" : " (disabled)"}`,
        }))
      : kind === "result"
        ? references.resultTemplates.filter((item) => item.published)
        : references.rubrics;
  const [target, setTarget] = useState("");
  const [stepId, setStepId] = useState(definition.steps.at(-1)?.id ?? "");
  const chosen = targets.some((item) => item.id === target)
    ? target
    : (targets[0]?.id ?? "");
  return (
    <section aria-labelledby="add-heading" className={panel}>
      <h2 id="add-heading" className="display-sm">
        Add tool, result or route
      </h2>
      <label className="block text-sm font-semibold">
        Node type
        <select
          className={input}
          value={kind}
          onChange={(event) => setKind(event.target.value as BindingKind)}
        >
          <option value="tool">Tool (connector)</option>
          <option value="result">Result (instant result template)</option>
          <option value="route">Route (qualification route)</option>
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Target
        <select
          className={input}
          value={chosen}
          onChange={(event) => setTarget(event.target.value)}
          disabled={!targets.length}
        >
          {targets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {!targets.length ? (
        <p className="text-caption">
          {kind === "tool" && !references.connectorsVisible
            ? "Your role cannot list connectors."
            : "Nothing of this type exists on this site yet."}
        </p>
      ) : null}
      <label className="block text-sm font-semibold">
        After step
        <select
          className={input}
          value={stepId}
          onChange={(event) => setStepId(event.target.value)}
        >
          {definition.steps.map((step) => (
            <option key={step.id} value={step.id}>
              {step.title}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={button}
        disabled={!chosen || !stepId}
        onClick={() => onAdd(kind, chosen, stepId)}
      >
        Add node
      </button>
    </section>
  );
}

function Simulator({
  definition,
  layout,
  labelOf,
}: {
  definition: ConversionSchemaDefinition;
  layout: FlowLayout;
  labelOf: (nodeId: string) => string;
}) {
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [result, setResult] = useState<SimulationResult | null>(null);
  function run() {
    const sample: ConversionAnswers = {};
    for (const field of definition.fields) {
      const raw = values[field.id];
      if (raw === undefined || raw === "") continue;
      if (field.type === "consent") sample[field.id] = raw === true;
      else if (field.type === "number") sample[field.id] = Number(raw);
      else if (field.type === "multi")
        sample[field.id] = String(raw)
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
      else if (field.type !== "file") sample[field.id] = String(raw);
    }
    setResult(simulateFlow(definition, layout, sample));
  }
  return (
    <section aria-labelledby="sim-heading" className={panel}>
      <h2 id="sim-heading" className="display-sm">
        Simulator
      </h2>
      <p className="text-caption">
        Try sample answers against the working copy. Tools, results and routes
        are a dry run; nothing is sent or stored. File fields are skipped.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {definition.fields
          .filter((field) => field.type !== "file")
          .map((field) =>
            field.type === "consent" ? (
              <label
                key={field.id}
                className="flex min-h-11 items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={values[field.id] === true}
                  onChange={(event) =>
                    setValues({ ...values, [field.id]: event.target.checked })
                  }
                />
                Sample: {field.label}
              </label>
            ) : (
              <label key={field.id} className="block text-sm">
                Sample: {field.label}
                {field.type === "select" ? (
                  <select
                    className={input}
                    value={String(values[field.id] ?? "")}
                    onChange={(event) =>
                      setValues({ ...values, [field.id]: event.target.value })
                    }
                  >
                    <option value="">(no answer)</option>
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={input}
                    value={String(values[field.id] ?? "")}
                    onChange={(event) =>
                      setValues({ ...values, [field.id]: event.target.value })
                    }
                  />
                )}
              </label>
            ),
          )}
      </div>
      <button type="button" className={button} onClick={run}>
        Run simulation
      </button>
      {result ? (
        <div role="status" className="space-y-2">
          <p className="text-sm font-semibold">
            {result.ok
              ? "The visitor reaches Finish."
              : "The submission would be rejected."}
          </p>
          <ol className="space-y-1 text-sm" aria-label="Simulation trace">
            {result.trace.map((step, index) => (
              <li key={index}>
                {index + 1}. {labelOf(step.nodeId)} ·{" "}
                <span className="font-semibold">
                  {step.outcome.replace("_", " ")}
                </span>{" "}
                · {step.note}
              </li>
            ))}
          </ol>
          {Object.keys(result.errors).length ? (
            <ul className="text-sm" aria-label="Simulation errors">
              {Object.entries(result.errors).map(([key, message]) => (
                <li key={key}>
                  <code>{key}</code>: {message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ShareTemplate({
  siteId,
  versionId,
  definition,
  canPublishPublic,
  ownTemplates,
}: {
  siteId: string;
  versionId: string;
  definition: ConversionSchemaDefinition;
  canPublishPublic: boolean;
  ownTemplates: { id: string; name: string; visibility: string }[];
}) {
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [templateId, setTemplateId] = useState("");
  const effective = templateId
    ? ((ownTemplates.find((item) => item.id === templateId)?.visibility as
        "private" | "public") ?? "private")
    : visibility;
  const findings = scanTemplateContent({ definition });
  const passes = scanPasses(findings, effective);
  return (
    <section aria-labelledby="share-heading" className={panel}>
      <h2 id="share-heading" className="display-sm">
        Share as template
      </h2>
      <p className="text-caption">
        Shares the saved version (not unsaved edits). Connector, result and
        route bindings are never copied. Every version is scanned for secrets,
        scripts and personal data; public versions are listed only after a Cael
        reviewer approves them.
      </p>
      <div role="status" className="text-sm">
        {findings.length ? (
          <ul className="space-y-1" aria-label="Scan preview">
            {findings.map((finding) => (
              <li key={finding.code}>
                {FINDING_TEXT[finding.code] ?? finding.code} ({finding.count}) ·{" "}
                {finding.severity === "block"
                  ? "blocks every template"
                  : "blocks public templates"}
              </li>
            ))}
          </ul>
        ) : (
          <p>Scan preview: no findings.</p>
        )}
        <p className="mt-1 font-semibold">
          {passes
            ? "Expected to pass the scan."
            : "Expected to be blocked by the scan."}
        </p>
      </div>
      <form action={shareTemplate} className="space-y-3">
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="versionId" value={versionId} />
        <label className="block text-sm font-semibold">
          Template
          <select
            name="templateId"
            className={input}
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            <option value="">New template</option>
            {ownTemplates.map((item) => (
              <option key={item.id} value={item.id}>
                New version of {item.name} ({item.visibility})
              </option>
            ))}
          </select>
        </label>
        {!templateId ? (
          <>
            <label className="block text-sm font-semibold">
              Template name
              <input
                name="templateName"
                className={input}
                required
                minLength={2}
                maxLength={120}
              />
            </label>
            <label className="block text-sm font-semibold">
              Description
              <textarea name="description" className={input} maxLength={500} />
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-semibold">Visibility</legend>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  checked={visibility === "private"}
                  onChange={() => setVisibility("private")}
                />
                Private: only this organization
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="visibility"
                  value="public"
                  checked={visibility === "public"}
                  disabled={!canPublishPublic}
                  onChange={() => setVisibility("public")}
                />
                Public marketplace (owner or admin; needs review)
              </label>
            </fieldset>
            {visibility === "public" ? (
              <>
                <label className="block text-sm font-semibold">
                  Partner name (attribution)
                  <input name="partnerName" className={input} maxLength={80} />
                </label>
                <label className="block text-sm font-semibold">
                  Partner website (https)
                  <input
                    name="partnerUrl"
                    type="url"
                    className={input}
                    maxLength={300}
                    pattern="https://.*"
                  />
                </label>
              </>
            ) : null}
          </>
        ) : null}
        <button type="submit" className={button}>
          Submit template version
        </button>
      </form>
    </section>
  );
}
