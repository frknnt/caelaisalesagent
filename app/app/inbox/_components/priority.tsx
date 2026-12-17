import { cn } from "@/lib/cn";

import type { ConversationPriorityLevel } from "../actions";

export type PriorityOption = {
  value: ConversationPriorityLevel;
  label: string;
  description: string;
  activeBars: 1 | 2 | 3;
  tone: "rose" | "ink" | "muted";
};

export const PRIORITY_OPTIONS: readonly PriorityOption[] = [
  {
    value: "urgent",
    label: "Acil öncelik",
    description: "Bugün yanıtlanması gerekiyor",
    activeBars: 3,
    tone: "rose",
  },
  {
    value: "high",
    label: "Yüksek öncelik",
    description: "Bir müşteri yanıt bekliyor",
    activeBars: 3,
    tone: "ink",
  },
  {
    value: "normal",
    label: "Normal öncelik",
    description: "Acele etmeden okuyup yanıtlayın",
    activeBars: 2,
    tone: "muted",
  },
  {
    value: "low",
    label: "Düşük öncelik",
    description: "Kimsenin yanıtlaması gerekmiyor",
    activeBars: 1,
    tone: "muted",
  },
];

export function normalizePriority(
  value: string | null | undefined,
): ConversationPriorityLevel {
  if (value === "urgent" || value === "high" || value === "low") return value;
  return "normal";
}

export function PriorityBars({
  activeBars,
  tone,
}: {
  activeBars: 1 | 2 | 3;
  tone: "rose" | "ink" | "muted";
}) {
  const activeColor =
    tone === "rose"
      ? "bg-rose-ink"
      : tone === "ink"
        ? "bg-ink"
        : "bg-ink/75";

  return (
    <span aria-hidden="true" className="inline-flex h-3 items-end gap-[2px]">
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-[2.5px] rounded-[1px]",
            bar === 1 ? "h-1.5" : bar === 2 ? "h-2.5" : "h-3.5",
            bar <= activeBars ? activeColor : "bg-ink/20",
          )}
        />
      ))}
    </span>
  );
}
