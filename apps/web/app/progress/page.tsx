"use client";

import { adaptKcal } from "@nutrifree/engine";
import { useState } from "react";
import Link from "next/link";
import { useDerived } from "@/lib/derive";
import { useDraft, useHydrated, useStore } from "@/lib/store";
import { Button, Card, EmptyState, Pill, SectionTitle } from "@/components/ui";
import { WeightChart } from "@/components/WeightChart";

export default function ProgressPage() {
  const hydrated = useHydrated();
  const draft = useDraft();
  const derived = useDerived();
  const weighIns = useStore((s) => s.weighIns);
  const addWeighIn = useStore((s) => s.addWeighIn);
  const logs = useStore((s) => s.logs);

  const [weight, setWeight] = useState<number | null>(null);

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  }

  const current = weight ?? draft.weightKg ?? 70;
  const recent = average(weighIns.slice(-7).map((w) => w.weightKg));
  const previous = average(weighIns.slice(-14, -7).map((w) => w.weightKg));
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
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
        <p className="text-sm text-ink-soft">
          Weekly averages, because one morning tells you nothing.
        </p>
      </header>

      <Card>
        <SectionTitle hint="Same morning each week, after the toilet, before eating.">
          Weigh in
        </SectionTitle>
        <div className="flex items-baseline gap-2">
          <output className="text-3xl font-semibold tabular-nums">
            {current}
            <span className="ml-1 text-base font-medium text-ink-soft">kg</span>
          </output>
        </div>
        <input
          type="range"
          min={35}
          max={200}
          step={0.1}
          value={current}
          onChange={(event) => setWeight(Number(event.target.value))}
          aria-label="Today's weight in kilograms"
          className="mt-2"
        />
        <Button onClick={() => addWeighIn(current)} full>
          Save today&apos;s weight
        </Button>
      </Card>

      {weighIns.length === 0 ? (
        <EmptyState
          title="No weigh-ins yet"
          body="Save one today, then again in a week. After two weeks I can tell whether your calories are right."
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
                <span className="text-ink-soft">{entry.date}</span>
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
            Two weeks of weigh-ins and I can judge your pace properly. Keep going.
          </p>
        </Card>
      ) : null}

      <Card>
        <SectionTitle hint="Photos and the silhouette trend arrive with the body scan.">
          Also worth tracking
        </SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">
          Waist measurement once a month, and whether your lifts are going up.
          Both tell you more than the scale.
        </p>
        <div className="mt-3">
          <Link href="/scan">
            <Button variant="secondary">About the body scan</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

function average(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
