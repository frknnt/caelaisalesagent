import { describe, expect, it } from "vitest";

import {
  completionMessage,
  CONVERSION_SURFACES,
  defaultConversionTheme,
  parseConversionTheme,
} from "@/lib/conversion-renderer/contract";

describe("P2.2 conversion renderer contract", () => {
  it("keeps the four analytics surfaces explicit", () => {
    expect(CONVERSION_SURFACES).toEqual([
      "chat",
      "inline",
      "modal",
      "standalone",
    ]);
    expect(
      CONVERSION_SURFACES.map((surface) =>
        completionMessage("schema", "session", surface),
      ),
    ).toEqual(
      CONVERSION_SURFACES.map((surface) => ({
        cael: 1,
        type: "conversion-complete",
        schemaId: "schema",
        sessionId: "session",
        surface,
      })),
    );
  });

  it("accepts only bounded theme tokens", () => {
    const unsafe = new URLSearchParams({
      accent: "url(javascript:alert(1))",
      surface: "#FAFAFA",
      ink: "red",
      muted: "#123456",
      radius: "999",
    });
    expect(parseConversionTheme(unsafe)).toEqual({
      ...defaultConversionTheme,
      surface: "#fafafa",
      muted: "#123456",
    });
  });

  it("keeps custom theme text readable", () => {
    expect(
      parseConversionTheme(
        new URLSearchParams({
          accent: "#fff200",
          surface: "#ffffff",
          ink: "#ffffff",
          muted: "#eeeeee",
        }),
      ),
    ).toMatchObject({
      onAccent: "#0b0c0f",
      ink: defaultConversionTheme.ink,
      muted: defaultConversionTheme.muted,
    });
  });
});
