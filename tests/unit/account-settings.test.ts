import { describe, expect, it } from "vitest";

import {
  accountNavGroups,
  accountSectionMeta,
  accountSections,
  parseAccountSection,
} from "@/lib/workspace/account-settings";

describe("account-settings", () => {
  it("defaults unknown, removed or missing section values to reports", () => {
    expect(parseAccountSection(undefined)).toBe("reports");
    expect(parseAccountSection("")).toBe("reports");
    expect(parseAccountSection("unknown")).toBe("reports");
    expect(parseAccountSection("portal")).toBe("reports");
    expect(parseAccountSection("api")).toBe("reports");
  });

  it("accepts every defined account section and returns its metadata", () => {
    for (const section of accountSections) {
      expect(parseAccountSection(section)).toBe(section);
      const meta = accountSectionMeta(section);
      expect(meta.id).toBe(section);
      expect(meta.label.length).toBeGreaterThan(0);
    }
  });

  it("organizes sections into the five expected groups", () => {
    expect(accountNavGroups.map((group) => group.label)).toEqual([
      "Genel",
      "Gelen kutusu ve canlı sohbet",
      "Ekip ve marka",
      "Geliştiriciler",
      "Hesap",
    ]);
  });
});
