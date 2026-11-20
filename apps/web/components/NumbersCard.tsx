"use client";

import { useState } from "react";
import type { Derived } from "@/lib/derive";
import { ExplainSheet, type Explanation } from "./ExplainSheet";
import { useCountUp } from "./Rings";
import { Button, Card, Pill } from "./ui";

const BMI_LABEL: Record<string, string> = {
  underweight: "Under a healthy range",
  healthy: "Healthy range",
  overweight: "Above a healthy range",
  "obese-1": "Well above a healthy range",
  "obese-2": "Well above a healthy range",
  "obese-3": "Well above a healthy range",
};

/** Daily targets and the measurements they are based on. */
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
      <Card id="nutrition-targets" aria-labelledby="nutrition-targets-title" className="space-y-5 sm:p-6">
        <header className="dashboard-hero flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border px-4 py-5 sm:px-5">
          <div className="min-w-0">
            <h2 id="nutrition-targets-title" className="font-display text-lg font-semibold">Your nutrition targets</h2>
            <button
              type="button"
              onClick={() => explain("Your daily calories", "kcal")}
              className="mt-2 block text-left"
            >
              <span className="font-display tnum block text-4xl font-semibold leading-none sm:text-5xl">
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
          <Button variant="secondary" onClick={() =>
            setExplaining({
              title: "Where these come from",
              body: `${targets.explanations.bmr ?? ""} ${targets.explanations.tdee ?? ""} ${targets.explanations.kcal ?? ""}`,
            })
          }>
            Why these numbers?
          </Button>
        </header>

        {targets.flooredToMinimum ? (
          <p className="rounded-2xl border border-accent-border bg-accent-soft p-4 text-sm leading-relaxed">
            I stopped at the calorie floor. Going lower would cost you muscle and
            energy rather than fat.
          </p>
        ) : null}

        <div aria-label="Daily macro targets" role="group" className="grid grid-cols-3 gap-2 sm:gap-3">
          <MacroRow
            label="Protein"
            grams={targets.proteinG}
            color="var(--c-protein)"
            onExplain={() => explain("Protein", "proteinG")}
          />
          <MacroRow
            label="Carbs"
            grams={targets.carbsG}
            color="var(--c-carbs)"
            onExplain={() => explain("Carbs", "carbsG")}
          />
          <MacroRow
            label="Fat"
            grams={targets.fatG}
            color="var(--c-fat)"
            onExplain={() => explain("Fat", "fatG")}
          />
        </div>

        <div aria-label="Nutrition estimates" role="group" className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2">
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
            label="Daily fluids"
            value={`${targets.waterMl / 1000} L`}
            onClick={() => explain("Water", "waterMl")}
          />
        </div>

        <p className="text-xs leading-relaxed text-ink-faint">
          These estimates use your height, weight, age and activity. Check your progress over several weeks to see how the plan fits.
        </p>
      </Card>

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
  color,
  onExplain,
}: {
  label: string;
  grams: number;
  color: string;
  onExplain: () => void;
}) {
  return (
    <button type="button" onClick={onExplain}
      className="min-w-0 rounded-xl border border-border bg-surface-2 px-2.5 py-3 text-left transition hover:border-border-strong sm:px-4">
      <span className="block text-xs font-medium text-ink-soft sm:text-sm">{label}</span>
      <span className="font-display tnum mt-1 block text-sm font-semibold sm:text-xl" style={{ color }}>
        {grams} g
      </span>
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
      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {badge}
        <span className="tnum">{value}</span>
      </span>
    </>
  );

  if (!onClick) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5 bg-surface px-4 py-3.5">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full min-w-0 flex-col items-start gap-1.5 bg-surface px-4 py-3.5 text-left transition hover:bg-surface-2"
    >
      {content}
    </button>
  );
}
