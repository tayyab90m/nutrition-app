"use client";

import { useState } from "react";
import type { Derived } from "@/lib/derive";
import { ExplainSheet, type Explanation } from "./ExplainSheet";
import { useCountUp } from "./Rings";
import { Button, Card, Eyebrow, Pill } from "./ui";

const BMI_LABEL: Record<string, string> = {
  underweight: "Under a healthy range",
  healthy: "Healthy range",
  overweight: "Above a healthy range",
  "obese-1": "Well above a healthy range",
  "obese-2": "Well above a healthy range",
  "obese-3": "Well above a healthy range",
};

/** The reveal: the moment the product proves it knows what it's doing. */
export function NumbersCard({ derived }: { derived: Derived }) {
  const [explaining, setExplaining] = useState<Explanation | null>(null);
  const { targets, bmi, bmiClass, bodyFat, healthyWeight } = derived;
  const kcal = useCountUp(targets?.kcal ?? 0);

  if (!targets) return null;

  const explain = (title: string, key: string) =>
    setExplaining({ title, body: targets.explanations[key] ?? "" });

  const deficit = Math.round(
    Math.abs(1 - targets.kcal / Math.max(1, targets.tdee)) * 100,
  );

  return (
    <>
      <div className="space-y-5">
        <div>
          <Eyebrow>Your numbers</Eyebrow>
          <button
            type="button"
            onClick={() => explain("Your daily calories", "kcal")}
            className="mt-2 block text-left"
          >
            <span className="font-display tnum block text-[4.5rem] font-semibold leading-[0.92]">
              {kcal.toLocaleString()}
            </span>
            <span className="mt-2 block text-[0.9375rem] text-ink-soft">
              kcal a day
              {deficit > 0
                ? ` · ${deficit}% ${targets.kcal < targets.tdee ? "under" : "over"} maintenance`
                : " · at maintenance"}
            </span>
          </button>
        </div>

        {targets.flooredToMinimum ? (
          <p className="rounded-2xl border border-accent-border bg-accent-soft p-4 text-sm leading-relaxed">
            I stopped at the calorie floor. Going lower would cost you muscle and
            energy rather than fat.
          </p>
        ) : null}

        <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        <Card className="space-y-4">
          <MacroRow
            label="Protein"
            grams={targets.proteinG}
            share={0.78}
            color="var(--c-protein)"
            onExplain={() => explain("Protein", "proteinG")}
          />
          <MacroRow
            label="Carbs"
            grams={targets.carbsG}
            share={0.62}
            color="var(--c-carbs)"
            onExplain={() => explain("Carbs", "carbsG")}
          />
          <MacroRow
            label="Fat"
            grams={targets.fatG}
            share={0.34}
            color="var(--c-fat)"
            onExplain={() => explain("Fat", "fatG")}
          />
        </Card>

        <Card className="divide-y divide-border p-0">
          <Row
            label="Maintenance"
            value={`${targets.tdee.toLocaleString()} kcal`}
            onClick={() => explain("Maintenance", "tdee")}
          />
          <Row
            label="Resting burn"
            value={`${targets.bmr.toLocaleString()} kcal`}
            onClick={() => explain("Resting burn", "bmr")}
          />
          <Row
            label="Expected pace"
            value={
              targets.paceKgPerWeek.max === 0
                ? "steady"
                : `${targets.paceKgPerWeek.min}–${targets.paceKgPerWeek.max} kg / wk`
            }
          />
          {bmi !== undefined && bmiClass ? (
            <Row
              label="BMI"
              value={bmi.toFixed(1)}
              badge={
                <Pill tone={bmiClass === "healthy" ? "brand" : "accent"}>
                  {BMI_LABEL[bmiClass] ?? bmiClass}
                </Pill>
              }
            />
          ) : null}
          {bodyFat ? (
            <Row
              label="Body fat, estimated"
              value={`${bodyFat.min}–${bodyFat.max}%`}
            />
          ) : null}
          {healthyWeight ? (
            <Row
              label="Healthy weight"
              value={`${healthyWeight.min}–${healthyWeight.max} kg`}
            />
          ) : null}
          <Row
            label="Water"
            value={`${(targets.waterMl / 1000).toFixed(1)} L`}
            onClick={() => explain("Water", "waterMl")}
          />
        </Card>
        </div>

        <Button
          full
          onClick={() =>
            setExplaining({
              title: "Where these come from",
              body: `${targets.explanations.bmr ?? ""} ${targets.explanations.tdee ?? ""} ${targets.explanations.kcal ?? ""}`,
            })
          }
        >
          Why these numbers?
        </Button>

        <p className="text-xs leading-relaxed text-ink-faint">
          An estimate from your height, weight, age and activity — not a
          measurement. What actually happens over the next few weeks beats any
          formula, and I&apos;ll adjust to it.
        </p>
      </div>

      <ExplainSheet
        explanation={explaining}
        onClose={() => setExplaining(null)}
      />
    </>
  );
}

function MacroRow({
  label,
  grams,
  share,
  color,
  onExplain,
}: {
  label: string;
  grams: number;
  share: number;
  color: string;
  onExplain: () => void;
}) {
  return (
    <button type="button" onClick={onExplain} className="block w-full text-left">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold">{label}</span>
        <span className="tnum text-sm font-semibold" style={{ color }}>
          {grams} g
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full"
          style={{ width: `${share * 100}%`, background: color }}
        />
      </div>
    </button>
  );
}

function Row({
  label,
  value,
  badge,
  onClick,
}: {
  label: string;
  value: string;
  badge?: React.ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="text-sm text-ink-soft">{label}</span>
      <span className="flex items-center gap-2 text-sm font-semibold">
        {badge}
        <span className="tnum">{value}</span>
      </span>
    </>
  );

  if (!onClick) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-left transition hover:bg-surface-2"
    >
      {content}
    </button>
  );
}
