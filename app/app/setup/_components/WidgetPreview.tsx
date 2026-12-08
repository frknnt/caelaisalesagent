import { Send, X } from "lucide-react";
import type { ReactNode } from "react";

/** Readable text on any header color (WCAG relative luminance). */
export function contrastText(hex: string) {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.4 ? "#0b0c0f" : "#ffffff";
}

/**
 * A picture of the widget from the settings being edited. It is not the
 * live widget: it sends nothing, and says so to assistive technology.
 */
export function WidgetPreview({
  name,
  subtitle,
  welcome,
  starters,
  accent,
  children,
  compact = false,
}: {
  name: string;
  /** The line under the title, as the live widget shows it. */
  subtitle?: string | undefined;
  welcome: string;
  starters: string[];
  accent: string;
  /** Replaces the starters: the launch step renders the test chat here. */
  children?: ReactNode;
  compact?: boolean;
}) {
  const ink = contrastText(accent);
  return (
    <figure
      aria-label="Widget önizlemesi"
      className="border-line bg-paper flex w-full max-w-sm flex-col overflow-hidden rounded-[1.25rem] border shadow-[0_20px_50px_-30px_rgba(0,0,0,0.5)]"
    >
      <div
        className="flex items-start justify-between gap-3 px-5 py-4"
        style={{ background: accent, color: ink }}
      >
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{name || "Temsilci"}</p>
          {subtitle ? <p className="text-sm break-words">{subtitle}</p> : null}
          <p className="text-sm">Yapay zeka asistanı</p>
        </div>
        <X aria-hidden="true" className="mt-1 size-5 shrink-0" />
      </div>
      <div
        className={
          compact
            ? "space-y-3 p-4"
            : "max-h-[26rem] min-h-[18rem] space-y-3 overflow-y-auto p-4"
        }
      >
        <p className="bg-mist max-w-[85%] rounded-2xl rounded-tl-md px-4 py-2.5 text-sm whitespace-pre-line">
          {welcome || "Karşılama mesajınız burada görünür."}
        </p>
        {children ??
          (starters.length ? (
            <div className="border-line ml-auto w-[85%] rounded-2xl border p-3">
              <p className="text-body text-xs">Bir seçenek seçin veya yazın</p>
              <ul className="mt-2 space-y-1.5">
                {starters.map((starter) => (
                  <li
                    key={starter}
                    className="truncate rounded-full px-3 py-1.5 text-center text-sm font-semibold"
                    style={{ background: accent, color: ink }}
                  >
                    {starter}
                  </li>
                ))}
              </ul>
            </div>
          ) : null)}
      </div>
      {children ? null : (
        <div className="border-line text-body flex items-center justify-between gap-2 border-t px-4 py-3 text-sm">
          Mesaj yazın…
          <Send aria-hidden="true" className="size-4" />
        </div>
      )}
    </figure>
  );
}
