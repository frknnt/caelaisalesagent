import { describe, expect, it } from "vitest";

import {
  canOpenSection,
  isPlatformRole,
  platformSections,
  visibleSections,
} from "@/lib/platform/roles";
import {
  parseJustification,
  parseOverride,
  platformErrorMessage,
  safeAdminNext,
} from "@/lib/platform/validation";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const reason = {
  reasonCode: "CUSTOMER_REQUEST",
  justification: "Kampanya için geçici artış",
};

describe("platform roles", () => {
  it("accepts only the three platform roles", () => {
    expect(isPlatformRole("platform_admin")).toBe(true);
    expect(isPlatformRole("platform_billing")).toBe(true);
    expect(isPlatformRole("owner")).toBe(false);
    expect(isPlatformRole(null)).toBe(false);
  });

  it("splits sections the same way the database does", () => {
    expect(canOpenSection("platform_admin", "staff")).toBe(true);
    expect(canOpenSection("platform_support", "staff")).toBe(false);
    expect(canOpenSection("platform_support", "marketplace")).toBe(false);
    expect(canOpenSection("platform_support", "support")).toBe(true);
    expect(canOpenSection("platform_billing", "pilot")).toBe(false);
    expect(canOpenSection("platform_billing", "support")).toBe(false);
    expect(canOpenSection("platform_billing", "customers")).toBe(true);
  });

  it("lists every section for an admin and the customers page for every role", () => {
    expect(visibleSections("platform_admin")).toHaveLength(
      Object.keys(platformSections).length,
    );
    for (const role of [
      "platform_admin",
      "platform_support",
      "platform_billing",
    ] as const)
      expect(visibleSections(role)[0]?.href).toBe("/admin");
  });
});

describe("platform justification", () => {
  it("requires a known reason code and at least ten characters", () => {
    expect(parseJustification(form(reason)).ok).toBe(true);
    const missing = parseJustification(
      form({ reasonCode: "WHATEVER", justification: "kısa" }),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.errors.reasonCode).toBeDefined();
      expect(missing.errors.justification).toBeDefined();
    }
  });

  it("rejects a justification over 500 characters", () => {
    const long = parseJustification(
      form({ ...reason, justification: "a".repeat(501) }),
    );
    expect(long.ok).toBe(false);
  });
});

describe("platform limit override", () => {
  const now = new Date("2026-12-14T10:00:00Z");

  it("keeps empty fields as null so the plan value stays", () => {
    const parsed = parseOverride(
      form({ ...reason, metric: "message", hardLimit: "5000" }),
      now,
    );
    expect(parsed).toEqual({
      ok: true,
      value: {
        metric: "message",
        softLimit: null,
        hardLimit: 5000,
        graceAmount: null,
        expiresAt: null,
        ...reason,
      },
    });
  });

  it("needs at least one value, a known metric and soft below hard", () => {
    expect(parseOverride(form({ ...reason, metric: "message" }), now).ok).toBe(
      false,
    );
    expect(
      parseOverride(form({ ...reason, metric: "rows", hardLimit: "1" }), now)
        .ok,
    ).toBe(false);
    const inverted = parseOverride(
      form({ ...reason, metric: "seat", softLimit: "10", hardLimit: "5" }),
      now,
    );
    expect(inverted.ok).toBe(false);
  });

  it("rejects negative, fractional and past values", () => {
    expect(
      parseOverride(form({ ...reason, metric: "seat", hardLimit: "-1" }), now)
        .ok,
    ).toBe(false);
    expect(
      parseOverride(form({ ...reason, metric: "seat", hardLimit: "1.5" }), now)
        .ok,
    ).toBe(false);
    expect(
      parseOverride(
        form({
          ...reason,
          metric: "seat",
          hardLimit: "5",
          expiresOn: "2026-12-01",
        }),
        now,
      ).ok,
    ).toBe(false);
    const future = parseOverride(
      form({
        ...reason,
        metric: "seat",
        hardLimit: "5",
        expiresOn: "2027-01-31",
      }),
      now,
    );
    expect(future.ok && future.value.expiresAt).toBe(
      "2027-01-31T23:59:59.000Z",
    );
  });
});

describe("platform helpers", () => {
  it("maps database errors and hides unknown ones", () => {
    expect(platformErrorMessage("platform_access_denied")).toBe(
      "Rolünüz bu işlemi yapamaz.",
    );
    expect(platformErrorMessage('duplicate key value violates "x"')).toMatch(
      /tamamlanamadı/,
    );
    expect(platformErrorMessage(null)).toMatch(/tamamlanamadı/);
  });

  it("sends MFA back only to panel paths", () => {
    expect(safeAdminNext("/admin/customers/abc")).toBe("/admin/customers/abc");
    expect(safeAdminNext("/admin/mfa")).toBe("/admin");
    expect(safeAdminNext("/app")).toBe("/admin");
    expect(safeAdminNext("//evil.test/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/../app")).toBe("/admin");
    expect(safeAdminNext(undefined)).toBe("/admin");
  });
});
