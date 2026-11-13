"use client";

/** Calorie ring: eaten against target, with what is left in the middle. */
export function CalorieRing({
  eaten,
  target,
  size = 148,
}: {
  eaten: number;
  target: number;
  size?: number;
}) {
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = target > 0 ? Math.min(eaten / target, 1) : 0;
  const over = eaten > target;
  const remaining = target - eaten;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        role="img"
        aria-label={`${eaten} of ${target} kilocalories eaten`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--c-surface-2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={over ? "var(--c-accent)" : "var(--c-brand)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.4s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tabular-nums leading-none">
          {Math.abs(Math.round(remaining))}
        </span>
        <span className="mt-1 text-xs font-medium text-ink-soft">
          kcal {remaining >= 0 ? "left" : "over"}
        </span>
      </div>
    </div>
  );
}

export function MacroBar({
  label,
  eaten,
  target,
  colorVar,
}: {
  label: string;
  eaten: number;
  target: number;
  colorVar: string;
}) {
  const ratio = target > 0 ? Math.min(eaten / target, 1) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-ink-soft">
          {Math.round(eaten)} / {Math.round(target)} g
        </span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.round(eaten)}
        aria-label={label}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${ratio * 100}%`, background: colorVar }}
        />
      </div>
    </div>
  );
}
