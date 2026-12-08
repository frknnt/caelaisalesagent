// How the widget looks beyond its color and corner. Shared by the server
// (bootstrap answer and frame), the loader (which applies it) and the panel
// (which previews and saves it), so all three use the same limits.
//
// Auto open and a greeting bubble are left out on purpose: the loader has no
// room for them in its 6 KiB gzip budget (tests/unit/widget-assets.test.ts).

export const OFFSET_MAX = 240;
export const STARTERS_MAX = 3;
export const STARTER_LENGTH = 80;
export const SUBTITLE_LENGTH = 80;
export const LAUNCHER_LABEL_LENGTH = 40;

/** What the loader reads from the bootstrap answer under `look`. */
export interface LauncherLook {
  /** Words next to the chat icon; empty shows the round button. */
  label: string;
  /** Distance from the side edge, added to the 16 px inset. */
  x: number;
  /** Distance from the bottom edge, added to the 16 px inset. */
  y: number;
}

export const defaultLook: LauncherLook = { label: "", x: 0, y: 0 };

/** Up to three starters, trimmed, without empty or overlong ones. */
export function cleanStarters(values: readonly unknown[]): string[] {
  return values
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value && value.length <= STARTER_LENGTH)
    .slice(0, STARTERS_MAX);
}
