"use client";

import type { WeighIn } from "@/lib/store";

/**
 * Weight over time with a 7-day rolling average on top.
 *
 * The daily line is noisy on purpose — seeing it wobble is the point, because
 * it is what stops someone reading one heavy morning as failure. The average
 * is the line that actually means something.
 */
export function WeightChart({
  weighIns,
  height = 160,
}: {
  weighIns: WeighIn[];
  height?: number;
}) {
  if (weighIns.length < 2) return null;

  const width = 600; // viewBox units; the SVG scales to its container
  const padY = 16;
  const points = weighIns.map((w) => w.weightKg);
  const min = Math.min(...points);
  const max = Math.max(...points);
  // Never let a 0.2 kg wobble fill the whole chart.
  const span = Math.max(max - min, 1.5);
  const mid = (max + min) / 2;
  const lo = mid - span / 2;

  const x = (i: number) =>
    weighIns.length === 1 ? width / 2 : (i / (weighIns.length - 1)) * width;
  const y = (kg: number) =>
    height - padY - ((kg - lo) / span) * (height - padY * 2);

  const rolling = points.map((_, i) => {
    const window = points.slice(Math.max(0, i - 6), i + 1);
    return window.reduce((a, b) => a + b, 0) / window.length;
  });

  const line = (values: number[]) =>
    values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join(" ");

  const first = weighIns[0];
  const last = weighIns[weighIns.length - 1];
  const change = last && first ? last.weightKg - first.weightKg : 0;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Weight from ${first?.weightKg.toFixed(1)} kg to ${last?.weightKg.toFixed(1)} kg over ${weighIns.length} weigh-ins`}
      >
        <path
          d={line(points)}
          fill="none"
          stroke="var(--c-surface-3)"
          strokeWidth="6"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={line(rolling)}
          fill="none"
          stroke="var(--c-brand)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {points.map((kg, i) => (
          <circle
            key={weighIns[i]?.date ?? i}
            cx={x(i)}
            cy={y(kg)}
            r="2.5"
            fill="var(--c-ink-faint)"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>

      <figcaption className="mt-2 flex justify-between text-xs text-ink-faint">
        <span className="tnum">{first?.date}</span>
        <span className="tnum">
          {change === 0
            ? "no change"
            : `${change > 0 ? "+" : ""}${change.toFixed(1)} kg overall`}
        </span>
        <span className="tnum">{last?.date}</span>
      </figcaption>
    </figure>
  );
}
