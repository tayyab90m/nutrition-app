"use client";

import { useMemo } from "react";
import { useDerived } from "@/lib/derive";
import { isPlannedMealLogged, todayIso, useTodayIso, useDraft, useStore } from "@/lib/store";
import { moneyOf, TIER_LABEL } from "@/lib/tiers";
import { LogFood } from "./LogFood";
import { CalorieRing, MacroBar } from "./Rings";
import { NumbersCard } from "./NumbersCard";
import { SafetyCard, SafetyNotes } from "./SafetyCard";
import { ButtonLink, Card, SectionTitle } from "./ui";

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The day's protein, oldest first, for the seven days ending today. */
function proteinWeek(
  logs: { date: string; proteinG: number }[],
  target: number,
) {
  const days: { iso: string; label: string; proteinG: number; logged: boolean }[] = [];
  for (let back = 6; back >= 0; back -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - back);
    const iso = todayIso(date);
    const dayLogs = logs.filter((log) => log.date === iso);
    days.push({
      iso,
      label: DAY_INITIALS[date.getDay()] ?? "",
      proteinG: dayLogs.reduce((total, log) => total + log.proteinG, 0),
      logged: dayLogs.length > 0,
    });
  }

  const logged = days.filter((day) => day.logged);
  const onTarget = logged.filter((day) => day.proteinG >= target * 0.9).length;
  const average = logged.length
    ? Math.round(
        logged.reduce((total, day) => total + day.proteinG, 0) / logged.length,
      )
    : 0;
  // The chart scales to whichever is taller, the target or the best day, so a
  // day over target is not silently clipped to look like a day on it.
  const peak = Math.max(target, ...days.map((day) => day.proteinG), 1);

  return { days, logged: logged.length, onTarget, average, peak };
}

/** A thin dark bar with its share filled, as on the dashboard's top strip. */
function StatBar({
  label,
  eaten,
  target,
}: {
  label: string;
  eaten: number;
  target: number;
}) {
  const pct = target > 0 ? Math.round((eaten / target) * 100) : 0;
  return (
    <div className="min-w-0 flex-1 basis-40">
      <p className="text-xs font-medium text-ink-faint">{label}</p>
      <div
        className="relative mt-2 h-8 overflow-hidden rounded-full bg-feature"
        role="img"
        aria-label={`${label}: ${pct}% of today's target`}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-feature-accent transition-[width] duration-500"
          style={{ width: `${Math.min(100, pct)}%` }}
        />
        {/* The figure sits over the fill, which is a sibling behind it — so
            on a short bar it would be dark ink on the dark track. Below a
            quarter full it takes the card's light ink instead. */}
        <span
          className={`tnum relative flex h-full items-center pl-3.5 text-xs font-semibold ${
            pct >= 25 ? "text-feature-accent-ink" : "text-feature-ink"
          }`}
        >
          {pct}%
        </span>
      </div>
    </div>
  );
}

function BigStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-ink-faint">{label}</dt>
      <dd className="tnum font-display mt-0.5 text-2xl font-light leading-none sm:text-4xl">
        {value}
      </dd>
    </div>
  );
}

/** The daily loop: where you stand today, and the quickest way to log a meal. */
export function Today() {
  const draft = useDraft();
  const derived = useDerived();
  const date = useTodayIso();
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

  const name = draft.name ? `, ${draft.name}` : "";
  const greeting = `${greetingFor(new Date().getHours())}${name}`;

  const targetProtein = derived.targets?.proteinG ?? 0;
  const week = useMemo(
    () => proteinWeek(allLogs, targetProtein),
    [allLogs, targetProtein],
  );

  if (derived.safety?.blockPrescription) {
    return (
      <div className="space-y-5">
        <h1 className="font-display text-3xl font-semibold [overflow-wrap:anywhere]">{greeting}</h1>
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
          <ButtonLink href="/me">Review my profile</ButtonLink>
        </div>
      </Card>
    );
  }

  const nextMeal = day?.meals.find((meal) => !isPlannedMealLogged(logs, meal));
  const doneCount = day?.meals.filter((meal) => isPlannedMealLogged(logs, meal)).length ?? 0;

  const kcalLeft = Math.max(0, targets.kcal - eaten.kcal);
  const proteinLeft = Math.max(0, Math.round(targets.proteinG - eaten.proteinG));
  const daysLogged = new Set(allLogs.map((log) => log.date)).size;

  return (
    <div className="space-y-7">
      <h1 className="font-display text-[2.5rem] font-normal leading-[1.1] tracking-tight [overflow-wrap:anywhere] sm:text-5xl">
        {greeting}
      </h1>

      {/* Where the day stands, in one line: the shares on the left, the
          figures that answer "what's left?" on the right. */}
      <section
        aria-label="Today at a glance"
        className="flex flex-wrap items-end gap-x-9 gap-y-7"
      >
        <div className="flex min-w-0 flex-[999_1_34rem] flex-wrap gap-6">
          <StatBar label="Calories" eaten={eaten.kcal} target={targets.kcal} />
          <StatBar label="Protein" eaten={eaten.proteinG} target={targets.proteinG} />
          <StatBar label="Carbs" eaten={eaten.carbsG} target={targets.carbsG} />
        </div>
        <dl className="grid grid-cols-3 gap-x-4 gap-y-2 sm:gap-x-8">
          <BigStat label="Calories left" value={String(kcalLeft)} />
          <BigStat label="Protein left" value={`${proteinLeft} g`} />
          <BigStat
            label={daysLogged === 1 ? "Day logged" : "Days logged"}
            value={String(daysLogged)}
          />
        </dl>
      </section>

      <div className="flex flex-wrap items-stretch gap-5">
        {/* Today's ring and macro split. */}
        <Card className="flex min-w-0 flex-[1_1_19rem] flex-col gap-5">
          <div className="flex items-baseline justify-between gap-3">
            <SectionTitle>Today</SectionTitle>
            <span className="text-xs text-ink-faint">
              {new Date().toLocaleDateString(undefined, { weekday: "long" })}
            </span>
          </div>
          <div className="flex justify-center">
            <CalorieRing eaten={eaten.kcal} target={targets.kcal} />
          </div>
          <div className="space-y-3.5">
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

        {/* The week's protein, from what was actually logged. */}
        <Card className="flex min-w-0 flex-[1_1_20rem] flex-col gap-5">
          <div className="flex items-baseline justify-between gap-3">
            <SectionTitle>Protein</SectionTitle>
            <span className="text-xs text-ink-faint">last 7 days</span>
          </div>

          {week.logged === 0 ? (
            <p className="text-sm leading-relaxed text-ink-soft">
              Nothing logged in the last week yet. Log a meal and this fills in.
            </p>
          ) : (
            <>
              <p className="font-display text-4xl font-light leading-none">
                <span className="tnum">{week.average} g</span>{" "}
                <span className="text-sm font-normal tracking-normal text-ink-faint">
                  average
                </span>
              </p>

              <ul className="mt-auto flex h-36 items-end gap-2.5">
                {week.days.map((entry) => (
                  <li
                    key={entry.iso}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                  >
                    <div
                      className="w-full rounded-t-full rounded-b-md transition-[height] duration-500"
                      style={{
                        height: `${Math.round((entry.proteinG / week.peak) * 100)}%`,
                        background:
                          entry.proteinG >= targets.proteinG * 0.9
                            ? "var(--c-feature-accent)"
                            : "var(--c-surface-3)",
                      }}
                      role="img"
                      aria-label={`${entry.iso}: ${Math.round(entry.proteinG)} g protein`}
                    />
                    <span className="text-[0.6875rem] text-ink-faint">
                      {entry.label}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="border-t border-border pt-3.5 text-sm leading-relaxed text-ink-soft">
                {week.onTarget} of {week.logged}{" "}
                {week.logged === 1 ? "logged day" : "logged days"} on target.
              </p>
            </>
          )}
        </Card>

        {/* The one dark card: what you are eating today, and the next action. */}
        <section className="flex min-w-0 flex-[1_1_19rem] flex-col gap-5 rounded-[1.375rem] bg-feature p-5 text-feature-ink">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-medium">Today&apos;s meals</h2>
            <span className="tnum text-sm font-medium text-feature-accent">
              {day?.tier ? TIER_LABEL[day.tier] : null}
              {day?.tier ? " · " : null}
              {doneCount}/{day?.meals.length ?? 0}
            </span>
          </div>

          {day ? (
            <ul className="space-y-0">
              {day.meals.map((meal) => {
                const done = isPlannedMealLogged(logs, meal);
                return (
                  <li
                    key={meal.slot}
                    className="flex items-center gap-3.5 border-b border-feature-border py-3.5"
                  >
                    <span
                      aria-hidden
                      className={`flex size-5.5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                        done
                          ? "border-feature-accent bg-feature-accent"
                          : "border-feature-border"
                      }`}
                    >
                      {done ? (
                        <svg
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--c-feature-accent-ink)"
                          strokeWidth="3.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M5 13l4.5 4.5L19 7" />
                        </svg>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-sm font-medium ${
                          done ? "text-feature-soft line-through" : ""
                        }`}
                      >
                        {meal.recipe.name}
                      </span>
                      <span className="tnum block text-xs text-feature-soft">
                        <span className="capitalize">{meal.slot}</span> ·{" "}
                        {moneyOf(meal.cost, meal.recipe.region)}
                      </span>
                    </span>
                    <span className="tnum whitespace-nowrap text-xs font-medium text-feature-accent">
                      {meal.kcal} kcal
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed text-feature-soft">
              No plan for today yet.
            </p>
          )}

          <ButtonLink href={nextMeal ? `/meals#${nextMeal.slot}` : "/meals"} full className="mt-auto bg-feature-accent text-feature-accent-ink">
            {nextMeal ? `See ${nextMeal.slot}` : "See the plan"}
          </ButtonLink>
        </section>
      </div>

      {/* The coach's read on the day, in a sentence. */}
      {nextMeal ? (
        <Card className="flex flex-wrap items-center gap-4">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.1 9.1 0 0 1-3.9-.9L3 20.5l1.6-4.7A8.2 8.2 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z" />
            </svg>
          </span>
          <p className="min-w-0 flex-[999_1_26rem] text-[0.9375rem] leading-relaxed">
            You&apos;re {kcalLeft} kcal and {proteinLeft} g of protein short of
            today&apos;s target. {nextMeal.recipe.name} is already planned for{" "}
            {nextMeal.kcal} kcal and {nextMeal.proteinG} g.
          </p>
          <ButtonLink href="/meals" className="whitespace-nowrap">See the plan</ButtonLink>
        </Card>
      ) : null}

      <SafetyNotes
        safety={
          derived.safety ?? { blockPrescription: false, reasons: [], notes: [] }
        }
      />

      {derived.mealProblem ? (
        <Card className="border-accent-border">
          <p className="text-sm leading-relaxed">{derived.mealProblem}</p>
          <div className="mt-4">
            <ButtonLink href="/me" variant="secondary">Change my food rules</ButtonLink>
          </div>
        </Card>
      ) : null}

      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        <LogFood />

        <div className="space-y-5">
          {logs.length > 0 ? (
            <Card>
              <SectionTitle>Logged today</SectionTitle>
              <ul className="divide-y divide-border">
                {logs.map((log) => (
                  <li key={log.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {log.label}
                      </span>
                      <span className="tnum block text-xs text-ink-faint">
                        {log.source === "plan" ? "Planned meal" : `${log.grams} g`} · {log.kcal} kcal · {log.proteinG} g protein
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
