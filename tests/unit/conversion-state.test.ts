import { describe, expect, it } from "vitest";

import { buildSystemPrompt } from "@/lib/agent/prompt";
import type { ConversionSchemaDefinition } from "@/lib/conversion-schema/types";
import {
  extractCandidates,
  extractWithRules,
  EXTRACTION_TOOL,
  type VisitorText,
} from "@/lib/conversion-state/extract";
import {
  criticalFieldIds,
  prefillOf,
  type FieldStateMap,
} from "@/lib/conversion-state/fields";
import { mergeCandidates } from "@/lib/conversion-state/merge";
import { FakeLlm } from "@/lib/testing/fake-llm";

const schema: ConversionSchemaDefinition = {
  contractVersion: 1,
  title: "Project",
  steps: [
    {
      id: "one",
      title: "Project",
      fieldIds: [
        "full_name",
        "work_email",
        "phone",
        "budget",
        "start_date",
        "interest",
        "consent",
      ],
    },
  ],
  fields: [
    { id: "full_name", type: "text", label: "Full name", required: true },
    { id: "work_email", type: "email", label: "Work email", required: true },
    { id: "phone", type: "phone", label: "Phone", required: false },
    {
      id: "budget",
      type: "number",
      label: "Budget",
      required: false,
      validations: { min: 1000, max: 1_000_000 },
    },
    { id: "start_date", type: "date", label: "Start date", required: false },
    {
      id: "interest",
      type: "select",
      label: "Interest",
      required: true,
      options: [
        { value: "demo", label: "Product demo" },
        { value: "pricing", label: "Pricing" },
      ],
    },
    {
      id: "consent",
      type: "consent",
      label: "Permission",
      required: true,
      consent: { purpose: "contact", text: "I agree", textVersion: "v1" },
    },
  ],
  successAction: { type: "message", message: "Thanks" },
};

const at = (minute: number) =>
  new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString();
const say = (body: string, minute = 0): VisitorText => ({
  body,
  createdAt: at(minute),
});
const byField = (candidates: ReturnType<typeof extractWithRules>) =>
  Object.fromEntries(candidates.map((item) => [item.fieldId, item]));

describe("P2.3 critical fields", () => {
  it("marks email, phone, date and budget as critical, never plain text", () => {
    expect(criticalFieldIds(schema)).toEqual([
      "work_email",
      "phone",
      "budget",
      "start_date",
    ]);
  });
});

describe("P2.3 rule extraction", () => {
  it("extracts what the visitor clearly said, with confidence", () => {
    const found = byField(
      extractWithRules(schema, [
        say(
          "Hi, my name is Ada Lovelace. Write to ada@example.com or call +90 532 111 22 33. Our budget is 50 bin TL, start 2027-02-01, we want pricing.",
        ),
      ]),
    );
    expect(found.full_name).toMatchObject({ value: "Ada Lovelace" });
    expect(found.work_email).toMatchObject({
      value: "ada@example.com",
      confidence: 0.95,
      source: "conversation_rule",
    });
    expect(found.phone?.value).toBe("+90 532 111 22 33");
    expect(found.budget).toMatchObject({ value: 50000, confidence: 0.75 });
    expect(found.start_date?.value).toBe("2027-02-01");
    expect(found.interest?.value).toBe("pricing");
    expect(found.consent).toBeUndefined();
  });

  it("drops wrong extractions that fail the field's validation", () => {
    const found = byField(
      extractWithRules(schema, [
        say(
          "budget is 5 (that is a typo), date 31.02.2027, phone 12345, both a product demo and pricing please",
        ),
      ]),
    );
    expect(found.budget).toBeUndefined(); // below the field's min
    expect(found.start_date).toBeUndefined(); // not a real date
    expect(found.phone).toBeUndefined(); // too few digits
    expect(found.interest).toBeUndefined(); // two options: ambiguous
  });

  it("gives low confidence to hedged or ambiguous statements", () => {
    const found = byField(
      extractWithRules(schema, [
        say(
          "Budget maybe around 20k. Use a@example.com or b@example.com, not sure.",
        ),
      ]),
    );
    expect(found.budget).toMatchObject({ value: 20000, confidence: 0.45 });
    expect(found.work_email?.confidence).toBe(0.4);
    expect(
      prefillOf({ ...found.budget!, status: "suggested", updatedAt: at(0) }),
    ).toEqual({
      kind: "offer",
      value: 20000,
    });
    expect(
      prefillOf({
        value: "ada@example.com",
        source: "conversation_rule",
        confidence: 0.95,
        status: "suggested",
        updatedAt: at(0),
      }).kind,
    ).toBe("fill");
  });
});

describe("P2.3 model extraction (fake provider)", () => {
  const messages = [say("You can reach me at ada@example.com, budget 30000.")];
  const toolCall = (values: unknown[]) =>
    new FakeLlm([
      {
        kind: "tool_call",
        calls: [{ id: "c1", name: EXTRACTION_TOOL, arguments: { values } }],
      },
    ]);

  it("accepts only validated values the visitor actually wrote", async () => {
    const fake = toolCall([
      {
        fieldId: "work_email",
        value: "ada@example.com",
        confidence: 0.99,
        evidence: "reach me at ada@example.com",
      },
      // Invented: the quote is not in any visitor message.
      {
        fieldId: "phone",
        value: "+90 555 000 00 00",
        confidence: 0.9,
        evidence: "my phone is +90 555 000 00 00",
      },
      // Value differs from the quoted evidence.
      {
        fieldId: "work_email",
        value: "boss@example.com",
        confidence: 0.9,
        evidence: "ada@example.com",
      },
      { fieldId: "consent", value: true, confidence: 1, evidence: "budget" },
      { fieldId: "unknown", value: "x", confidence: 1, evidence: "budget" },
      {
        fieldId: "interest",
        value: "enterprise",
        confidence: 0.9,
        evidence: "budget 30000",
      },
    ]);
    const signal = new AbortController().signal;
    const result = await extractCandidates(schema, messages, (request) =>
      fake.complete(request, signal),
    );
    const model = result.filter((item) => item.source === "conversation_model");
    expect(model).toEqual([
      expect.objectContaining({
        fieldId: "work_email",
        value: "ada@example.com",
        confidence: 0.85,
      }),
    ]);
    // Visitor text reaches the model only as wrapped, untrusted data.
    const sent = fake.calls[0]!.messages.at(-1)!;
    expect(sent.content).toContain("<visitor_message>");
  });

  it("falls back to rules on refusal or provider failure, without side effects", async () => {
    const signal = new AbortController().signal;
    for (const step of [
      { kind: "refusal" as const },
      { kind: "unavailable" as const },
    ]) {
      const fake = new FakeLlm([step]);
      const result = await extractCandidates(schema, messages, (request) =>
        fake.complete(request, signal),
      );
      expect(result.every((item) => item.source === "conversation_rule")).toBe(
        true,
      );
      expect(result.map((item) => item.fieldId).sort()).toEqual([
        "budget",
        "work_email",
      ]);
    }
  });
});

describe("P2.3 merging chat and form state", () => {
  it("lets a newer chat answer replace an older one, even a confirmed one", () => {
    const existing: FieldStateMap = {
      work_email: {
        value: "old@example.com",
        source: "visitor_form",
        confidence: 1,
        status: "confirmed",
        updatedAt: at(1),
      },
    };
    const candidates = extractWithRules(schema, [
      say("my email is old@example.com", 0),
      say("sorry, use new@example.com instead", 5),
    ]);
    expect(mergeCandidates(existing, candidates)).toEqual([
      expect.objectContaining({
        fieldId: "work_email",
        value: "new@example.com",
        status: "suggested",
      }),
    ]);
  });

  it("never overwrites a form edit made after the chat message", () => {
    const existing: FieldStateMap = {
      work_email: {
        value: "typed@example.com",
        source: "visitor_form",
        confidence: 1,
        status: "provided",
        updatedAt: at(9),
      },
    };
    const candidates = extractWithRules(schema, [
      say("email ada@example.com", 5),
    ]);
    expect(mergeCandidates(existing, candidates)).toEqual([]);
  });

  it("keeps a confirmation when the chat repeats the same value", () => {
    const existing: FieldStateMap = {
      work_email: {
        value: "ada@example.com",
        source: "visitor_form",
        confidence: 1,
        status: "confirmed",
        updatedAt: at(1),
      },
    };
    const candidates = extractWithRules(schema, [
      say("again: ada@example.com", 5),
    ]);
    expect(mergeCandidates(existing, candidates)).toEqual([]);
  });

  it("does not re-suggest a value the visitor dismissed", () => {
    const existing: FieldStateMap = {
      budget: {
        value: 20000,
        source: "conversation_rule",
        confidence: 0.45,
        status: "rejected",
        updatedAt: at(6),
      },
    };
    const candidates = extractWithRules(schema, [say("budget maybe 20k", 5)]);
    expect(mergeCandidates(existing, candidates)).toEqual([]);
  });
});

describe("P2.3 agent prompt", () => {
  it("lists known and missing form fields so the agent asks only for gaps", () => {
    const prompt = buildSystemPrompt({
      agentName: "Cael",
      siteName: "Acme",
      toolNames: [],
      formState: { known: ["Work email"], missing: ["Budget"] },
    });
    expect(prompt).toContain("zaten bilinen alanlar: Work email");
    expect(prompt).toContain("Formda eksik alanlar: Budget");
  });
});
