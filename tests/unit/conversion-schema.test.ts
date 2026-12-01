import { describe, expect, it } from "vitest";

import {
  leadTemplate,
  migrateSchemaDefinition,
  validateSchemaDefinition,
  validateSubmission,
} from "@/lib/conversion-schema/types";

describe("P2.1 conversion schema contract", () => {
  it("validates conditional fields only when visible and rejects hidden injection", () => {
    expect(
      validateSubmission(
        leadTemplate,
        {
          full_name: "Ada Lovelace",
          work_email: "ada@example.test",
          interest: "pricing",
          marketing_consent: true,
        },
        { acceptedAt: "2026-11-28T10:00:00.000Z", source: "inline" },
      ).ok,
    ).toBe(true);

    const missing = validateSubmission(
      leadTemplate,
      {
        full_name: "Ada Lovelace",
        work_email: "ada@example.test",
        interest: "demo",
        marketing_consent: true,
      },
      { acceptedAt: "2026-11-28T10:00:00.000Z", source: "chat" },
    );
    expect(missing).toMatchObject({
      ok: false,
      errors: { details: "This field is required." },
    });

    const manipulated = validateSubmission(
      leadTemplate,
      {
        full_name: "Ada Lovelace",
        work_email: "ada@example.test",
        interest: "pricing",
        details: "Injected while hidden",
        marketing_consent: true,
      },
      { acceptedAt: "2026-11-28T10:00:00.000Z", source: "chat" },
    );
    expect(manipulated).toMatchObject({
      ok: false,
      errors: { details: "Hidden field must not be submitted." },
    });
  });

  it("accepts an allowed file and records immutable consent metadata", () => {
    const result = validateSubmission(
      leadTemplate,
      {
        full_name: "Grace Hopper",
        work_email: "grace@example.test",
        interest: "pricing",
        attachment: {
          storageObjectId: "tenant/site/file-1",
          name: "brief.pdf",
          size: 42_000,
          mimeType: "application/pdf",
        },
        marketing_consent: true,
      },
      { acceptedAt: "2026-11-28T10:00:00.000Z", source: "standalone" },
    );
    expect(result).toMatchObject({
      ok: true,
      consents: [
        {
          fieldId: "marketing_consent",
          purpose: "marketing",
          textVersion: "marketing-v1",
          source: "standalone",
        },
      ],
    });
  });

  it("rejects invalid/manipulated payload values on the server", () => {
    const result = validateSubmission(
      leadTemplate,
      {
        full_name: "X",
        work_email: "not-email",
        interest: "admin_override",
        attachment: {
          storageObjectId: "x",
          name: "payload.exe",
          size: 10,
          mimeType: "application/x-msdownload",
        },
        marketing_consent: "yes",
        is_admin: true,
      },
      { acceptedAt: "2026-11-28T10:00:00.000Z", source: "inline" },
    );
    expect(result).toMatchObject({
      ok: false,
      errors: {
        full_name: "Value is too short.",
        work_email: "Invalid email.",
        interest: "Invalid option.",
        attachment: "File is not allowed.",
        marketing_consent: "Consent must be explicitly accepted.",
        is_admin: "Unknown field.",
      },
    });
  });

  it("migrates a legacy schema deterministically without changing fields", () => {
    const { fields, steps, title, successAction } = leadTemplate;
    const migrated = migrateSchemaDefinition({
      fields,
      steps,
      title,
      successMessage:
        successAction.type === "message" ? successAction.message : "Done",
    });
    const result = validateSchemaDefinition(migrated);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.contractVersion).toBe(1);
      expect(result.value.fields).toEqual(leadTemplate.fields);
    }
  });

  it("rejects cycles/forward references and malformed definitions", () => {
    const invalid = structuredClone(leadTemplate);
    invalid.fields[0]!.conditions = [
      { fieldId: "details", operator: "equals", value: "x" },
    ];
    const result = validateSchemaDefinition(invalid);
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.errors.join(" ")).toContain("earlier field");
  });

  it("returns validation errors for manipulated nested schema values", () => {
    const malformed = {
      contractVersion: 1,
      title: "Manipulated schema",
      fields: [null, { ...leadTemplate.fields[0], validations: "unsafe" }],
      steps: [null],
      successAction: { type: "message", message: "Done" },
    };

    expect(() => validateSchemaDefinition(malformed)).not.toThrow();
    const result = validateSchemaDefinition(malformed);
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.errors).toContain("Every field must be an object.");
      expect(result.errors).toContain("Every step must be an object.");
      expect(result.errors).toContain(
        "Field full_name has invalid validations.",
      );
    }
  });
});
