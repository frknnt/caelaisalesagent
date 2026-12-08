import {
  cleanStarters,
  LAUNCHER_LABEL_LENGTH,
  OFFSET_MAX,
  STARTER_LENGTH,
  STARTERS_MAX,
  SUBTITLE_LENGTH,
} from "@/widget/appearance";

import {
  isAccent,
  widgetPositions,
  type WidgetPosition,
} from "./assistant-setup";

/** What the appearance page edits; the same as the `sites` widget columns. */
export interface WidgetAppearanceInput {
  accent: string;
  position: WidgetPosition;
  subtitle: string;
  starters: string[];
  launcherLabel: string;
  offsetX: number;
  offsetY: number;
}

export type AppearanceParse =
  { ok: true; value: WidgetAppearanceInput } | { ok: false; error: string };

const field = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

/** A whole number of pixels within the limit, or null. Empty means 0. */
function offset(raw: string) {
  if (raw === "") return 0;
  if (!/^\d{1,3}$/.test(raw)) return null;
  const value = Number(raw);
  return value <= OFFSET_MAX ? value : null;
}

/**
 * Reads the appearance form. Every limit matches the database checks, so a
 * refusal here names the field instead of a generic database error.
 */
export function parseAppearanceForm(form: FormData): AppearanceParse {
  const accent = field(form, "accent").toLowerCase();
  if (!isAccent(accent)) return { ok: false, error: "Geçerli bir renk seçin." };
  const position = field(form, "position") as WidgetPosition;
  if (!widgetPositions.includes(position))
    return { ok: false, error: "Sol alt veya sağ alt konumu seçin." };

  const subtitle = field(form, "subtitle");
  if (subtitle.length > SUBTITLE_LENGTH)
    return {
      ok: false,
      error: `Alt başlık en fazla ${SUBTITLE_LENGTH} karakter olabilir.`,
    };

  const rawStarters = Array.from({ length: STARTERS_MAX }, (_, index) =>
    field(form, `starter${index + 1}`),
  );
  if (rawStarters.some((starter) => starter.length > STARTER_LENGTH))
    return {
      ok: false,
      error: `Her başlatıcı en fazla ${STARTER_LENGTH} karakter olabilir.`,
    };

  const launcherLabel = field(form, "launcherLabel");
  if (launcherLabel.length > LAUNCHER_LABEL_LENGTH)
    return {
      ok: false,
      error: `Düğme yazısı en fazla ${LAUNCHER_LABEL_LENGTH} karakter olabilir.`,
    };

  const offsetX = offset(field(form, "offsetX"));
  const offsetY = offset(field(form, "offsetY"));
  if (offsetX === null || offsetY === null)
    return {
      ok: false,
      error: `Kenar boşluğu 0 ile ${OFFSET_MAX} piksel arasında bir tam sayı olmalıdır.`,
    };

  return {
    ok: true,
    value: {
      accent,
      position,
      subtitle,
      starters: cleanStarters(rawStarters),
      launcherLabel,
      offsetX,
      offsetY,
    },
  };
}
