"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts up to a number once, then tracks it exactly. The animation is the
 * reward for finishing onboarding — but it must never leave a wrong number on
 * screen, so it always lands on the real value, and skips entirely for anyone
 * who asked for reduced motion.
 */
export function useCountUp(value: number, durationMs = 450): number {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const firstRun = useRef(true);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced || firstRun.current === false) {
      fromRef.current = value;
      setShown(value);
      return;
    }

    firstRun.current = false;
    const from = 0;
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else fromRef.current = value;
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return shown;
}

/** Calorie ring: what is left, against what was eaten. */
export function CalorieRing({
  eaten,
  target,
  size = 196,
}: {
  eaten: number;
  target: number;
  size?: number;
}) {
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = target > 0 ? Math.min(eaten / target, 1) : 0;
  const over = eaten > target;
  const remaining = Math.abs(Math.round(target - eaten));
  const shown = useCountUp(remaining, 450);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        role="img"
        aria-label={`${Math.round(eaten)} of ${target} kilocalories eaten`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--c-surface-3)"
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
          style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display tnum text-5xl font-semibold leading-none">
          {shown}
        </span>
        <span className="mt-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-ink-faint">
          kcal {target - eaten >= 0 ? "left" : "over"}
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
        <span className="font-semibold">{label}</span>
        <span className="tnum text-ink-soft">
          {Math.round(eaten)} / {Math.round(target)} g
        </span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.min(Math.round(eaten), Math.round(target))}
        aria-valuetext={`${Math.round(eaten)} of ${Math.round(target)} grams`}
        aria-label={label}
      >
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${ratio * 100}%`, background: colorVar }}
        />
      </div>
    </div>
  );
}
