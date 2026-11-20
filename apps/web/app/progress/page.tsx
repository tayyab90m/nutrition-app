"use client";

import { adaptKcal } from "@nutrifree/engine";
import { useState } from "react";
import { useDerived } from "@/lib/derive";
import { MEASUREMENT_BOUNDS } from "@/lib/onboarding";
import { todayIso, useDraft, useHydrated, useStore } from "@/lib/store";
import { Button, ButtonLink, Card, EmptyState, Pill, SectionTitle } from "@/components/ui";
import { WeightChart } from "@/components/WeightChart";

export default function ProgressPage() {
  const hydrated = useHydrated();
  const draft = useDraft();
  const derived = useDerived();
  const weighIns = useStore((s) => s.weighIns);
  const addWeighIn = useStore((s) => s.addWeighIn);
  const logs = useStore((s) => s.logs);

  const [weight, setWeight] = useState<string>();
  const [saved, setSaved] = useState(false);

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  }

  const initial = weighIns.find((entry) => entry.date === todayIso())?.weightKg;
  const current = weight ?? (initial === undefined ? "" : String(initial));
  const reading = Number(current);
  const bounds = MEASUREMENT_BOUNDS.weight;
  const valid = current !== "" && Number.isFinite(reading) && reading >= bounds.min && reading <= bounds.max;
  const today = new Date();
  const weekStart = daysAgo(today, 6);
  const previousStart = daysAgo(today, 13);
  const todayDate = todayIso(today);
  const recent = average(weighIns.filter((entry) => entry.date >= weekStart && entry.date <= todayDate).map((entry) => entry.weightKg));
  const previous = average(weighIns.filter((entry) => entry.date >= previousStart && entry.date < weekStart).map((entry) => entry.weightKg));
  const weeklyChange =
    recent !== undefined && previous !== undefined ? recent - previous : undefined;

  const advice =
    weeklyChange !== undefined && derived.targets && draft.goal && draft.sex
      ? adaptKcal({
          currentKcal: derived.targets.kcal,
          goal: draft.goal,
          observedWeeklyChangeKg: weeklyChange,
          paceKgPerWeek: derived.targets.paceKgPerWeek,
          sex: draft.sex,
        })
      : undefined;

  const loggedDays = new Set(logs.map((l) => l.date)).size;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="dashboard-hero surface-enter rounded-[1.75rem] border border-border p-5 shadow-card sm:p-7">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Progress</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Use weekly averages to see how your weight changes over time.
        </p>
      </header>

      <Card>
        <SectionTitle hint="For a consistent reading, weigh yourself under similar conditions each week.">
          Weigh in
        </SectionTitle>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          addWeighIn(reading);
          setSaved(true);
        }}>
          <label className="block text-sm font-medium">
            Today&apos;s weight (kg)
            <input
              className="mt-1 block min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base"
              type="number"
              inputMode="decimal"
              step="any"
              {...bounds}
              value={current}
              onChange={(event) => {
                setWeight(event.target.value);
                setSaved(false);
              }}
              required
            />
          </label>
          <Button type="submit" disabled={!valid} className="disabled:opacity-50" full>
            {initial === undefined ? "Save today's weight" : "Update today's weight"}
          </Button>
          {saved ? <p role="status" className="surface-enter rounded-xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">Saved today&apos;s weight.</p> : null}
        </form>
      </Card>

      {weighIns.length === 0 ? (
        <EmptyState
          title="No weigh-ins yet"
          body="Record your first weigh-in today, then check in again next week."
        />
      ) : (
        <Card>
          <SectionTitle>Trend</SectionTitle>
          <div className="flex flex-wrap gap-2">
            <Pill tone="brand">
              {weighIns.length} {weighIns.length === 1 ? "weigh-in" : "weigh-ins"}
            </Pill>
            {recent !== undefined ? (
              <Pill>7-day average {recent.toFixed(1)} kg</Pill>
            ) : null}
            {weeklyChange !== undefined ? (
              <Pill tone={weeklyChange === 0 ? "neutral" : "accent"}>
                {weeklyChange > 0 ? "+" : ""}
                {weeklyChange.toFixed(2)} kg this week
              </Pill>
            ) : null}
            {loggedDays > 0 ? (
              <Pill>
                {loggedDays} {loggedDays === 1 ? "day" : "days"} logged
              </Pill>
            ) : null}
          </div>

          {weighIns.length >= 2 ? (
            <div className="mt-5">
              <WeightChart weighIns={weighIns} />
            </div>
          ) : null}

          <ul className="mt-4 divide-y divide-border text-sm">
            {[...weighIns].reverse().map((entry) => (
              <li key={entry.date} className="flex justify-between py-2">
                <time dateTime={entry.date} className="text-ink-soft">
                  {new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "medium" })}
                </time>
                <span className="font-medium tabular-nums">
                  {entry.weightKg.toFixed(1)} kg
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {advice ? (
        <Card className="border-brand/40 bg-brand-soft">
          <SectionTitle>Weekly check</SectionTitle>
          <p className="text-sm leading-relaxed">{advice.reason}</p>
          {advice.deltaKcal !== 0 ? (
            <p className="mt-2 text-sm leading-relaxed">
              Next week, aim for <strong>{advice.kcal} kcal</strong> a day.
            </p>
          ) : null}
        </Card>
      ) : weighIns.length > 0 ? (
        <Card>
          <p className="text-sm leading-relaxed text-ink-soft">
            Keep recording your weight weekly to see a clearer trend.
          </p>
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Other ways to track progress</SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">
          Check your waist measurement monthly or track how your strength changes over time.
        </p>
        <div className="mt-3">
          <ButtonLink href="/scan" variant="secondary">Open body scan</ButtonLink>
        </div>
      </Card>
    </div>
  );
}

function daysAgo(today: Date, count: number): string {
  const date = new Date(today);
  date.setDate(date.getDate() - count);
  return todayIso(date);
}

function average(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
