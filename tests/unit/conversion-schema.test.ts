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
      errors: { details: "Bu alan zorunludur." },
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
      errors: { details: "Gizli alan gönderilmemelidir." },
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
        full_name: "Değer çok kısa.",
        work_email: "Geçersiz e-posta adresi.",
        interest: "Geçersiz seçenek.",
        attachment: "Bu dosyaya izin verilmiyor.",
        marketing_consent: "İzin açıkça kabul edilmelidir.",
        is_admin: "Bilinmeyen alan.",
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
    if (!result.ok)
      expect(result.errors.join(" ")).toContain("daha önceki bir alana");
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
      expect(result.errors).toContain("Her alan bir nesne olmalıdır.");
      expect(result.errors).toContain("Her adım bir nesne olmalıdır.");
      expect(result.errors).toContain(
        "full_name alanında geçersiz doğrulama kuralları var.",
      );
    }
  });
});
