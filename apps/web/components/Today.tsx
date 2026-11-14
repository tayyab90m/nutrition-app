"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useDerived } from "@/lib/derive";
import { todayIso, useDraft, useStore } from "@/lib/store";
import { LogFood } from "./LogFood";
import { CalorieRing, MacroBar } from "./Rings";
import { NumbersCard } from "./NumbersCard";
import { SafetyCard, SafetyNotes } from "./SafetyCard";
import { Button, Card, Eyebrow, SectionTitle } from "./ui";

/** The daily loop: where you stand today, and the quickest way to log a meal. */
export function Today() {
  const draft = useDraft();
  const derived = useDerived();
  const date = todayIso();
  // Select the stable array and filter outside the selector: a fresh array from
  // a zustand selector gives useSyncExternalStore a new snapshot every render,
  // which React treats as an endless update loop.
  const allLogs = useStore((s) => s.logs);
  const logs = useMemo(
    () => allLogs.filter((l) => l.date === date),
    [allLogs, date],
  );
  const removeLog = useStore((s) => s.removeLog);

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
      <div className="space-y-5">
        <h1 className="font-display text-3xl font-semibold">{greeting}</h1>
        <SafetyCard safety={derived.safety} />
      </div>
    );
  }

  const { targets, day } = derived;
  if (!targets) {
    return (
      <Card className="text-center">
        <p className="font-display font-semibold">Let&apos;s finish setting you up</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-ink-soft">
          A few more answers and I can work out your numbers.
        </p>
        <div className="mt-5">
          <Link href="/me">
            <Button>Continue</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const nextMeal = day?.meals.find(
    (meal) => !logs.some((log) => log.label === meal.recipe.name),
  );

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold">{greeting}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {logs.length === 0
            ? "Nothing logged yet today."
            : `${logs.length} ${logs.length === 1 ? "item" : "items"} logged today.`}
        </p>
      </header>

      {/* Two columns once there is room: today's state on the left, the log
          and the numbers on the right. One stack on phone and tablet. */}
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
      <div className="space-y-5">
      <Card className="flex flex-col items-center gap-6 sm:flex-row sm:items-center lg:flex-col lg:items-center">
        <CalorieRing eaten={eaten.kcal} target={targets.kcal} />
        <div className="w-full space-y-3.5">
          <MacroBar
            label="Protein"
            eaten={eaten.proteinG}
            target={targets.proteinG}
            colorVar="var(--c-protein)"
          />
          <MacroBar
            label="Carbs"
            eaten={eaten.carbsG}
            target={targets.carbsG}
            colorVar="var(--c-carbs)"
          />
          <MacroBar
            label="Fat"
            eaten={eaten.fatG}
            target={targets.fatG}
            colorVar="var(--c-fat)"
          />
        </div>
      </Card>

      <SafetyNotes
        safety={
          derived.safety ?? { blockPrescription: false, reasons: [], notes: [] }
        }
      />

      {derived.mealProblem ? (
        <Card className="border-accent-border">
          <p className="text-sm leading-relaxed">{derived.mealProblem}</p>
          <div className="mt-4">
            <Link href="/me">
              <Button variant="secondary">Change my food rules</Button>
            </Link>
          </div>
        </Card>
      ) : null}

      {nextMeal ? (
        <Card>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <Eyebrow>Up next · {nextMeal.slot}</Eyebrow>
              <p className="font-display mt-1 truncate text-base font-medium">
                {nextMeal.recipe.name}
              </p>
              <p className="tnum mt-1 text-sm text-ink-soft">
                {nextMeal.kcal} kcal · {nextMeal.proteinG} g protein
              </p>
            </div>
            <Link href="/meals">
              <Button variant="secondary" className="whitespace-nowrap">See all</Button>
            </Link>
          </div>
        </Card>
      ) : null}

      <LogFood />
      </div>

      <div className="space-y-5">
      {logs.length > 0 ? (
        <Card>
          <SectionTitle>Today</SectionTitle>
          <ul className="divide-y divide-border">
            {logs.map((log) => (
              <li key={log.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {log.label}
                  </span>
                  <span className="tnum block text-xs text-ink-faint">
                    {log.grams} g · {log.kcal} kcal · {log.proteinG} g protein
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeLog(log.id)}
                  aria-label={`Remove ${log.label}`}
                  className="rounded-lg px-2 py-1 text-sm text-ink-faint transition hover:text-danger"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <NumbersCard derived={derived} />
      </div>
      </div>
    </div>
  );
}
