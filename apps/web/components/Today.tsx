"use client";

import { formatMoney } from "@nutrifree/data";
import Link from "next/link";
import { useMemo } from "react";
import { useDerived } from "@/lib/derive";
import { useDraft, useStore, todayIso } from "@/lib/store";
import { LogFood } from "./LogFood";
import { CalorieRing, MacroBar } from "./Rings";
import { NumbersCard } from "./NumbersCard";
import { SafetyCard, SafetyNotes } from "./SafetyCard";
import { Button, Card, EmptyState, Pill, SectionTitle } from "./ui";

/** The daily loop: where you stand today, and the quickest way to log a meal. */
export function Today() {
  const draft = useDraft();
  const derived = useDerived();
  const date = todayIso();
  // Select the stable array and filter outside the selector: returning a fresh
  // array from a zustand selector gives useSyncExternalStore a new snapshot on
  // every render, which React treats as an endless update loop.
  const allLogs = useStore((s) => s.logs);
  const logs = useMemo(
    () => allLogs.filter((l) => l.date === date),
    [allLogs, date],
  );
  const removeLog = useStore((s) => s.removeLog);
  const tier = useStore((s) => s.tier);

  const eaten = logs.reduce(
    (acc, log) => ({
      kcal: acc.kcal + log.kcal,
      proteinG: acc.proteinG + log.proteinG,
      fatG: acc.fatG + log.fatG,
      carbsG: acc.carbsG + log.carbsG,
    }),
    { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 },
  );

  const greeting = draft.name ? `Hello, ${draft.name}` : "Hello";

  if (derived.safety?.blockPrescription) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
        <SafetyCard safety={derived.safety} />
      </div>
    );
  }

  const { targets, plans } = derived;
  if (!targets) {
    return (
      <EmptyState
        title="Let's finish setting you up"
        body="A few more answers and I can work out your numbers."
        action={
          <Link href="/me">
            <Button>Continue</Button>
          </Link>
        }
      />
    );
  }

  const plan = plans?.[tier];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
        <p className="text-sm text-ink-soft">
          {logs.length === 0
            ? "Nothing logged yet today."
            : `${logs.length} ${logs.length === 1 ? "item" : "items"} logged today.`}
        </p>
      </header>

      <Card className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <CalorieRing eaten={eaten.kcal} target={targets.kcal} />
        <div className="w-full flex-1 space-y-3">
          <MacroBar
            label="Protein"
            eaten={eaten.proteinG}
            target={targets.proteinG}
            colorVar="var(--c-protein)"
          />
          <MacroBar
            label="Fat"
            eaten={eaten.fatG}
            target={targets.fatG}
            colorVar="var(--c-fat)"
          />
          <MacroBar
            label="Carbs"
            eaten={eaten.carbsG}
            target={targets.carbsG}
            colorVar="var(--c-carbs)"
          />
        </div>
      </Card>

      <SafetyNotes safety={derived.safety ?? { blockPrescription: false, reasons: [], notes: [] }} />

      <LogFood />

      {logs.length > 0 ? (
        <Card>
          <SectionTitle>Today</SectionTitle>
          <ul className="divide-y divide-border">
            {logs.map((log) => (
              <li key={log.id} className="flex items-center gap-3 py-2.5">
                <span className="flex-1">
                  <span className="block text-sm font-medium">{log.label}</span>
                  <span className="block text-xs text-ink-faint tabular-nums">
                    {log.grams} g · {log.kcal} kcal · {log.proteinG} g protein
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeLog(log.id)}
                  aria-label={`Remove ${log.label}`}
                  className="rounded-lg px-2 py-1 text-sm text-ink-faint hover:text-danger"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <NumbersCard derived={derived} />

      {plan ? (
        <Card>
          <SectionTitle hint={`${plan.totals.kcal} kcal · ${plan.totals.proteinG} g protein`}>
            Today's {tier} plan
          </SectionTitle>
          <ul className="space-y-1.5 text-sm">
            {plan.meals.map((meal) => (
              <li key={meal.slot} className="flex justify-between gap-3">
                <span className="text-ink-soft capitalize">{meal.slot}</span>
                <span className="text-right font-medium">{meal.recipe.name}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between">
            <Pill tone="brand">
              {formatMoney(plan.dailyCost, derived.region)} a day
            </Pill>
            <Link
              href="/plan"
              className="text-sm font-semibold text-brand underline-offset-2 hover:underline"
            >
              See all three plans
            </Link>
          </div>
        </Card>
      ) : derived.planProblem ? (
        <Card className="border-accent/40">
          <p className="text-sm leading-relaxed">{derived.planProblem}</p>
        </Card>
      ) : null}
    </div>
  );
}
