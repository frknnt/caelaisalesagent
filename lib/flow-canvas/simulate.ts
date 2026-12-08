import {
  isFieldVisible,
  validateSubmission,
  type ConversionAnswers,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";

import {
  bindingNodeId,
  conditionNodeId,
  END_NODE_ID,
  fieldNodeId,
  stepNodeId,
} from "./graph";
import type { FlowLayout } from "./types";

export type SimulationStep = {
  nodeId: string;
  outcome: "shown" | "hidden" | "passed" | "dry_run" | "finished" | "blocked";
  note: string;
};

export type SimulationResult = {
  trace: SimulationStep[];
  ok: boolean;
  errors: Record<string, string>;
};

const bindingKindLabel: Record<string, string> = {
  tool: "Araç",
  result: "Sonuç",
  route: "Yönlendirme",
};

const successActionLabel: Record<string, string> = {
  message: "Mesaj",
  redirect: "Yönlendirme",
  handoff: "Temsilciye aktarım",
};

/**
 * Walks the draft with sample answers using the same visibility and
 * validation rules as the live renderers. Tool, result and route nodes are a
 * dry run: nothing is sent, stored or charged.
 */
export function simulateFlow(
  definition: ConversionSchemaDefinition,
  layout: FlowLayout,
  sample: ConversionAnswers,
): SimulationResult {
  const trace: SimulationStep[] = [];
  const fields = new Map(definition.fields.map((field) => [field.id, field]));
  const answers: ConversionAnswers = {};
  for (const step of definition.steps) {
    trace.push({
      nodeId: stepNodeId(step.id),
      outcome: "passed",
      note: step.title,
    });
    for (const fieldId of step.fieldIds) {
      const field = fields.get(fieldId);
      if (!field) continue;
      const visible = isFieldVisible(field, answers);
      if (field.conditions?.length)
        trace.push({
          nodeId: conditionNodeId(field.id),
          outcome: visible ? "passed" : "hidden",
          note: visible ? "Koşul sağlandı" : "Koşul sağlanmadı; alan atlandı",
        });
      if (!visible) continue;
      trace.push({
        nodeId: fieldNodeId(field.id),
        outcome: "shown",
        note:
          sample[field.id] === undefined
            ? "Örnek yanıt yok"
            : `Yanıt: ${JSON.stringify(sample[field.id]).slice(0, 80)}`,
      });
      if (sample[field.id] !== undefined) answers[field.id] = sample[field.id]!;
    }
    for (const binding of layout.bindings.filter((b) => b.stepId === step.id))
      trace.push({
        nodeId: bindingNodeId(binding),
        outcome: "dry_run",
        note: `${bindingKindLabel[binding.kind] ?? binding.kind} çalıştırılırdı (deneme; yan etki yok)`,
      });
  }
  const result = validateSubmission(definition, answers, {
    acceptedAt: "1970-01-01T00:00:00.000Z",
    source: "flow_simulator",
  });
  trace.push({
    nodeId: END_NODE_ID,
    outcome: result.ok ? "finished" : "blocked",
    note: result.ok
      ? `Tamamlandı: ${successActionLabel[definition.successAction.type] ?? definition.successAction.type}`
      : "Gönderim reddedilirdi",
  });
  return { trace, ok: result.ok, errors: result.ok ? {} : result.errors };
}
