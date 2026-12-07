import { cn } from "@/lib/cn";

/**
 * Half-ring of ticks; the used share is drawn in the brand signal colour.
 * Decorative: the percentage is always printed next to it.
 */
export function QuotaGauge({ ratio }: { ratio: number | null }) {
  const ticks = 34;
  const lit = ratio === null ? 0 : Math.round(Math.min(1, ratio) * ticks);
  const warn = ratio !== null && ratio >= 0.85;
  return (
    <svg
      viewBox="0 0 220 118"
      aria-hidden="true"
      className="w-full max-w-[15rem]"
    >
      {Array.from({ length: ticks }, (_, index) => {
        const angle = Math.PI - (index / (ticks - 1)) * Math.PI;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const inner = 74;
        const outer = 100;
        return (
          <line
            key={index}
            x1={110 + cos * inner}
            y1={110 - sin * inner}
            x2={110 + cos * outer}
            y2={110 - sin * outer}
            strokeWidth={5.5}
            strokeLinecap="round"
            className={cn(
              index < lit
                ? warn
                  ? "stroke-amber"
                  : "stroke-cael"
                : "stroke-fog",
            )}
          />
        );
      })}
    </svg>
  );
}

/** Daily counts as a soft area line. Decorative; totals are printed. */
export function Sparkline({
  values,
  className,
}: {
  values: number[];
  className?: string;
}) {
  const width = 320;
  const height = 64;
  const series = values.length > 1 ? values : [0, ...values, 0].slice(0, 2);
  const max = Math.max(1, ...series);
  const step = width / Math.max(1, series.length - 1);
  const points = series.map((value, index) => [
    index * step,
    height - 6 - (value / max) * (height - 14),
  ]);
  const line = points.map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("h-16 w-full overflow-visible", className)}
    >
      <defs>
        <linearGradient id="cael-spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#093efe" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#093efe" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${line} ${width},${height}`}
        fill="url(#cael-spark)"
      />
      <polyline
        points={line}
        fill="none"
        stroke="#093efe"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
