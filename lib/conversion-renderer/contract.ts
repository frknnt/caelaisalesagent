import type { CSSProperties } from "react";

export const CONVERSION_SURFACES = [
  "chat",
  "inline",
  "modal",
  "standalone",
] as const;

export type ConversionSurface = (typeof CONVERSION_SURFACES)[number];

export type ConversionTheme = {
  accent: string;
  onAccent: string;
  surface: string;
  ink: string;
  muted: string;
  radius: number;
};

export const defaultConversionTheme: ConversionTheme = {
  accent: "#6657e2",
  onAccent: "#ffffff",
  surface: "#ffffff",
  ink: "#0b0c0f",
  muted: "#545a65",
  radius: 20,
};

const colorPattern = /^#[0-9a-f]{6}$/i;

export function isConversionSurface(
  value: unknown,
): value is ConversionSurface {
  return CONVERSION_SURFACES.includes(value as ConversionSurface);
}

function safeColor(value: string | null, fallback: string) {
  return value && colorPattern.test(value) ? value.toLowerCase() : fallback;
}

function relativeLuminance(color: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return (
    (channels[0] ?? 0) * 0.2126 +
    (channels[1] ?? 0) * 0.7152 +
    (channels[2] ?? 0) * 0.0722
  );
}

function contrastRatio(first: string, second: string) {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

function readableColor(color: string, surface: string, fallback: string) {
  return contrastRatio(color, surface) >= 4.5 ? color : fallback;
}

function inkOn(color: string) {
  return contrastRatio("#0b0c0f", color) >= contrastRatio("#ffffff", color)
    ? "#0b0c0f"
    : "#ffffff";
}

export function parseConversionTheme(
  input: Pick<URLSearchParams, "get">,
): ConversionTheme {
  const radius = Number(input.get("radius"));
  const accent = safeColor(input.get("accent"), defaultConversionTheme.accent);
  const surface = safeColor(
    input.get("surface"),
    defaultConversionTheme.surface,
  );
  const ink = safeColor(input.get("ink"), defaultConversionTheme.ink);
  const muted = safeColor(input.get("muted"), defaultConversionTheme.muted);
  return {
    accent,
    onAccent: inkOn(accent),
    surface,
    ink: readableColor(ink, surface, defaultConversionTheme.ink),
    muted: readableColor(muted, surface, defaultConversionTheme.muted),
    radius:
      Number.isInteger(radius) && radius >= 0 && radius <= 32
        ? radius
        : defaultConversionTheme.radius,
  };
}

export function conversionThemeStyle(theme: ConversionTheme): CSSProperties {
  return {
    "--conversion-accent": theme.accent,
    "--conversion-on-accent": theme.onAccent,
    "--conversion-surface": theme.surface,
    "--conversion-ink": theme.ink,
    "--conversion-muted": theme.muted,
    "--conversion-radius": `${theme.radius}px`,
  } as CSSProperties;
}

export type ConversionCompletionMessage = {
  cael: 1;
  type: "conversion-complete";
  schemaId: string;
  sessionId: string;
  surface: ConversionSurface;
};

export function completionMessage(
  schemaId: string,
  sessionId: string,
  surface: ConversionSurface,
): ConversionCompletionMessage {
  return { cael: 1, type: "conversion-complete", schemaId, sessionId, surface };
}
