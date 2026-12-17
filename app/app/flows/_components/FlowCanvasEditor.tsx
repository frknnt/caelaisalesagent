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
  "focus-ring border-line mt-2 min-h-11 w-full rounded-xl border bg-paper px-4 py-3 text-sm disabled:bg-mist";
const panel =
  "border-line space-y-4 rounded-[1.25rem] border bg-paper p-5 sm:p-6";

const NODE_W = 208;
const NODE_H = 76;
const STEP = 16;

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  message: "Mesaj",
  field: "Alan",
  condition: "Koşul",
  tool: "Araç",
  result: "Sonuç",
  route: "Yönlendirme",
};

const ISSUE_LABEL: Record<string, string> = {
  schema_invalid: "Şema geçersiz",
  cycle: "Döngü",
  dead_end: "Çıkmaz",
  unreachable: "Ulaşılamayan düğüm",
  broken_connector: "Bağlantı sorunu",
  missing_result_template: "Eksik sonuç şablonu",
  missing_route: "Eksik yönlendirme",
};

const VERSION_STATE: Record<string, string> = {
  draft: "Taslak",
  published: "Yayında",
  archived: "Arşivlendi",
};

const DIFF_KIND: Record<string, string> = {
  added: "Eklendi",
  removed: "Kaldırıldı",
  changed: "Değiştirildi",
};

const SIMULATION_OUTCOME: Record<string, string> = {
  shown: "Gösterildi",
  hidden: "Gizlendi",
  passed: "Geçildi",
  dry_run: "Deneme",
  finished: "Tamamlandı",
  blocked: "Engellendi",
};

const VISIBILITY_LABEL: Record<string, string> = {
  private: "Özel",
  public: "Herkese açık",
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
    ).find((item) => item.id === id)?.name ?? "Bilinmeyen hedef";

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
    setAnnounce(`${from.x + move[0]}, ${from.y + move[1]} konumuna taşındı`);
  }

  return (
    <div className="space-y-6">
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <section aria-labelledby="issues-heading" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="issues-heading" className="display-sm">
            Taslak doğrulama
          </h2>
          <p className="text-caption">
            {canvas.schema.name} · v{canvas.version.versionNumber} (
            {VERSION_STATE[canvas.version.state] ?? canvas.version.state})
            {dirty ? " · kaydedilmemiş değişiklikler" : ""}
          </p>
        </div>
        {issues.length ? (
          <ul className="space-y-2" aria-label="Doğrulama sorunları">
            {issues.map((issue, index) => (
              <li
                key={`${issue.code}-${index}`}
                className="border-rose-ink bg-rose-soft text-rose-ink rounded-xl border p-3 text-sm"
              >
                <span className="font-semibold">
                  {ISSUE_LABEL[issue.code] ?? issue.code.replaceAll("_", " ")}
                </span>
                {": "}
                {issue.message}
                {issue.nodeIds[0] ? (
                  <button
                    type="button"
                    className="focus-ring text-link ml-2 min-h-11 underline"
                    onClick={() => setSelected(issue.nodeIds[0]!)}
                  >
                    Düğümü göster
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm" role="status">
            Sorun yok: döngü, çıkmaz, ulaşılamayan alan veya bozuk bağlantı
            bulunmadı.
          </p>
        )}
        {!references.connectorsVisible &&
        layout.bindings.some((b) => b.kind === "tool") ? (
          <p className="text-caption">
            Rolünüz bağlantıları listeleyemiyor; durumları kaydetme sırasında
            kontrol edilir.
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="canvas-heading" className={panel}>
          <h2 id="canvas-heading" className="display-sm">
            Akış alanı
          </h2>
          <p className="text-caption">
            Tab tuşuyla düğümler arasında akış sırasına göre ilerleyin; Enter
            ile seçin. Alt + yön tuşları seçili düğümü taşır. Küçük ekranlarda
            düğümler akış sırasıyla listelenir.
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
                aria-label="Akış düğümleri"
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
                        aria-label={`${KIND_LABEL[item.kind]}: ${item.label}${problem ? " (sorunlu)" : ""}`}
                        onClick={() => setSelected(item.id)}
                        onKeyDown={(event) => onNodeKey(event, item.id)}
                        className={`focus-ring flex w-full flex-col items-start rounded-lg border bg-white px-3 py-2 text-left text-sm md:h-[76px] md:w-[208px] aria-pressed:ring-2 aria-pressed:ring-black ${
                          problem ? "border-red-500" : "border-line"
                        }`}
                      >
                        <span className="text-caption">
                          {KIND_LABEL[item.kind]}
                          {problem ? " · sorun" : ""}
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
          Sürüm farkı
        </h2>
        <p className="text-caption">
          Çalışma kopyası yayınlanmış sürümle karşılaştırılıyor
          {canvas.published ? "" : " (henüz yayınlanan sürüm yok)"}.
        </p>
        {diff.length ? (
          <ul className="space-y-1 text-sm" aria-label="Değişiklikler">
            {diff.map((entry, index) => (
              <li key={index} className="break-words">
                <span className="font-semibold">
                  {DIFF_KIND[entry.kind] ?? entry.kind}
                </span>{" "}
                <code>{entry.path}</code>
                {entry.before ? ` · önce ${entry.before}` : ""}
                {entry.after ? ` · şimdi ${entry.after}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">Fark yok.</p>
        )}
      </section>

      {canManage ? (
        <section aria-labelledby="save-heading" className={panel}>
          <h2 id="save-heading" className="display-sm">
            Kaydet ve yayınla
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
              Taslağı kaydet
            </button>
            {issues.length ? (
              <p className="text-caption">
                Kaydetmeden önce doğrulama sorunlarını düzeltin.
              </p>
            ) : null}
          </form>
          <ul className="space-y-2" aria-label="Sürümler">
            {canvas.versions.map((version) => (
              <li
                key={version.id}
                className="border-line flex flex-wrap items-center gap-3 rounded-xl border bg-paper p-3 text-sm"
              >
                <span className="font-semibold">v{version.versionNumber}</span>
                <span>{VERSION_STATE[version.state] ?? version.state}</span>
                <span className="text-caption">
                  {version.hasCanvas ? "akış yerleşimi" : "otomatik yerleşim"}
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
                      v{version.versionNumber} sürümünü yayınla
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
                      v{version.versionNumber} sürümüne dön
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          {dirty ? (
            <p className="text-caption">Yayınlamadan önce taslağı kaydedin.</p>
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
        {node ? `${KIND_LABEL[node.kind]} düğümü` : "Düğüm ayarları"}
      </h2>
      {!node ? (
        <p className="text-sm">
          Düzenlemek için akış alanından bir düğüm seçin.
        </p>
      ) : null}
      {step ? (
        <label className="block text-sm font-semibold">
          Adım başlığı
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
            Alan etiketi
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
            Zorunlu
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() => onDefinition(moveField(definition, field.id, -1))}
            >
              Önceye taşı
            </button>
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() => onDefinition(moveField(definition, field.id, 1))}
            >
              Sonraya taşı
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
            · <code>{binding.stepId}</code> adımından sonra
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
            Düğümü kaldır
          </button>
        </div>
      ) : null}
      {node?.id === END_NODE_ID ? (
        definition.successAction.type === "redirect" ? (
          <p className="text-sm">
            {definition.successAction.url} adresine yönlendirir. Yönlendirmeleri
            dönüşüm formlarında düzenleyin.
          </p>
        ) : (
          <label className="block text-sm font-semibold">
            Tamamlama mesajı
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
        Bu alanı yalnızca şu durumda göster
      </legend>
      <label className="block text-sm">
        Yanıt alınacak alan
        <select
          className={input}
          value={current?.fieldId ?? ""}
          disabled={disabled}
          onChange={(event) => update({ fieldId: event.target.value })}
        >
          <option value="">Her zaman göster (koşul yok)</option>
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
            İşleç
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
              <option value="equals">eşittir</option>
              <option value="not_equals">eşit değildir</option>
              <option value="contains">içerir</option>
              <option value="is_set">yanıtlanmıştır</option>
            </select>
          </label>
          {current.operator !== "is_set" ? (
            <label className="block text-sm">
              Değer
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
                      {current.value || "(seçin)"}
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
          name: `${item.name}${item.enabled ? "" : " (devre dışı)"}`,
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
        Araç, sonuç veya yönlendirme ekle
      </h2>
      <label className="block text-sm font-semibold">
        Düğüm türü
        <select
          className={input}
          value={kind}
          onChange={(event) => setKind(event.target.value as BindingKind)}
        >
          <option value="tool">Araç (bağlantı)</option>
          <option value="result">Sonuç (anlık sonuç şablonu)</option>
          <option value="route">Yönlendirme (nitelendirme rotası)</option>
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Hedef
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
            ? "Rolünüz bağlantıları listeleyemiyor."
            : "Bu sitede henüz bu türde bir öğe yok."}
        </p>
      ) : null}
      <label className="block text-sm font-semibold">
        Şu adımdan sonra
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
        Düğüm ekle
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
        Simülatör
      </h2>
      <p className="text-caption">
        Çalışma kopyasını örnek yanıtlarla deneyin. Araçlar, sonuçlar ve
        yönlendirmeler yalnızca deneme olarak çalışır; hiçbir şey gönderilmez
        veya kaydedilmez. Dosya alanları atlanır.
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
                Örnek: {field.label}
              </label>
            ) : (
              <label key={field.id} className="block text-sm">
                Örnek: {field.label}
                {field.type === "select" ? (
                  <select
                    className={input}
                    value={String(values[field.id] ?? "")}
                    onChange={(event) =>
                      setValues({ ...values, [field.id]: event.target.value })
                    }
                  >
                    <option value="">(yanıt yok)</option>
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
        Simülasyonu çalıştır
      </button>
      {result ? (
        <div role="status" className="space-y-2">
          <p className="text-sm font-semibold">
            {result.ok
              ? "Ziyaretçi tamamlama adımına ulaşıyor."
              : "Gönderim reddedilirdi."}
          </p>
          <ol className="space-y-1 text-sm" aria-label="Simülasyon adımları">
            {result.trace.map((step, index) => (
              <li key={index}>
                {index + 1}. {labelOf(step.nodeId)} ·{" "}
                <span className="font-semibold">
                  {SIMULATION_OUTCOME[step.outcome] ??
                    step.outcome.replace("_", " ")}
                </span>{" "}
                · {step.note}
              </li>
            ))}
          </ol>
          {Object.keys(result.errors).length ? (
            <ul className="text-sm" aria-label="Simülasyon hataları">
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
        Şablon olarak paylaş
      </h2>
      <p className="text-caption">
        Kaydedilmiş sürümü paylaşır; kaydedilmemiş değişiklikleri paylaşmaz.
        Bağlantı, sonuç ve yönlendirme bağları hiçbir zaman kopyalanmaz. Her
        sürüm gizli bilgi, betik ve kişisel veri için taranır; herkese açık
        sürümler yalnızca bir Cael inceleyicisi onayladıktan sonra listelenir.
      </p>
      <div role="status" className="text-sm">
        {findings.length ? (
          <ul className="space-y-1" aria-label="Tarama önizlemesi">
            {findings.map((finding) => (
              <li key={finding.code}>
                {FINDING_TEXT[finding.code] ?? finding.code} ({finding.count}) ·{" "}
                {finding.severity === "block"
                  ? "tüm şablonları engeller"
                  : "herkese açık şablonları engeller"}
              </li>
            ))}
          </ul>
        ) : (
          <p>Tarama önizlemesi: bulgu yok.</p>
        )}
        <p className="mt-1 font-semibold">
          {passes
            ? "Taramayı geçmesi bekleniyor."
            : "Tarama tarafından engellenmesi bekleniyor."}
        </p>
      </div>
      <form action={shareTemplate} className="space-y-3">
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="versionId" value={versionId} />
        <label className="block text-sm font-semibold">
          Şablon
          <select
            name="templateId"
            className={input}
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            <option value="">Yeni şablon</option>
            {ownTemplates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} için yeni sürüm (
                {VISIBILITY_LABEL[item.visibility] ?? item.visibility})
              </option>
            ))}
          </select>
        </label>
        {!templateId ? (
          <>
            <label className="block text-sm font-semibold">
              Şablon adı
              <input
                name="templateName"
                className={input}
                required
                minLength={2}
                maxLength={120}
              />
            </label>
            <label className="block text-sm font-semibold">
              Açıklama
              <textarea name="description" className={input} maxLength={500} />
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-semibold">Görünürlük</legend>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  checked={visibility === "private"}
                  onChange={() => setVisibility("private")}
                />
                Özel: yalnızca bu kuruluş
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
                Herkese açık pazar (sahip veya yönetici; inceleme gerekir)
              </label>
            </fieldset>
            {visibility === "public" ? (
              <>
                <label className="block text-sm font-semibold">
                  İş ortağı adı (atıf)
                  <input name="partnerName" className={input} maxLength={80} />
                </label>
                <label className="block text-sm font-semibold">
                  İş ortağı web sitesi (https)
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
          Şablon sürümünü gönder
        </button>
      </form>
    </section>
  );
}
