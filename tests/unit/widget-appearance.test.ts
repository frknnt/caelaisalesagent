import { describe, expect, it } from "vitest";

import { parseAppearanceForm } from "@/lib/workspace/widget-appearance";
import { cleanStarters, defaultLook } from "@/widget/appearance";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    accent: "#1D4ED8",
    position: "bottom-left",
    ...values,
  }))
    data.set(key, value);
  return data;
};

describe("widget appearance form", () => {
  it("reads every field, trims text and drops empty starters", () => {
    expect(
      parseAppearanceForm(
        form({
          subtitle: "  Genelde hemen yanıtlar ",
          starter1: " Kargo ne zaman gelir? ",
          starter2: "",
          starter3: "İade nasıl yapılır?",
          launcherLabel: "Sorunuz mu var?",
          offsetX: "24",
          offsetY: "",
        }),
      ),
    ).toEqual({
      ok: true,
      value: {
        accent: "#1d4ed8",
        position: "bottom-left",
        subtitle: "Genelde hemen yanıtlar",
        starters: ["Kargo ne zaman gelir?", "İade nasıl yapılır?"],
        launcherLabel: "Sorunuz mu var?",
        offsetX: 24,
        offsetY: 0,
      },
    });
  });

  it.each([
    [{ accent: "blue" }, "renk"],
    [{ position: "top-left" }, "konumu"],
    [{ subtitle: "a".repeat(81) }, "Alt başlık"],
    [{ starter2: "a".repeat(81) }, "başlatıcı"],
    [{ launcherLabel: "a".repeat(41) }, "Düğme yazısı"],
    [{ offsetX: "241" }, "Kenar boşluğu"],
    [{ offsetY: "-4" }, "Kenar boşluğu"],
    [{ offsetY: "1.5" }, "Kenar boşluğu"],
  ])("refuses %o and names the field", (values, word) => {
    const result = parseAppearanceForm(form(values));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(word);
  });

  it("keeps at most three clean starters and starts from the round button", () => {
    expect(cleanStarters([" a ", "", 3, "b", "c", "d"])).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(defaultLook).toEqual({ label: "", x: 0, y: 0 });
  });
});
