"use client";

import { useMemo } from "react";
import { useDerived } from "@/lib/derive";
import { isPlannedMealLogged, todayIso, useTodayIso, useDraft, useStore } from "@/lib/store";
import { moneyOf, TIER_LABEL } from "@/lib/tiers";
import { MealLogger } from "./MealLogger";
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

function BigStat({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div className={`min-w-0 rounded-xl px-2.5 py-3 sm:px-4 ${className}`}>
      <dt className="text-xs font-medium text-ink-faint">{label}</dt>
      <dd className="tnum font-display mt-0.5 text-[1.1rem] font-semibold leading-none sm:text-3xl">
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

  const { targets, day, profile } = derived;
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
    <div className="space-y-5 sm:space-y-6">
      <header className="dashboard-hero surface-enter rounded-[1.75rem] border border-border px-5 py-6 shadow-card sm:px-8 sm:py-8">
        <p className="text-sm font-medium text-brand">
          <time dateTime={date}>{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: "long", month: "long", day: "numeric",
          })}</time>
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold leading-tight [overflow-wrap:anywhere] sm:text-5xl">
          {greeting}
        </h1>
        <dl aria-label="Today at a glance" className="mt-5 grid max-w-xl grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
          <BigStat label="Calories left" value={kcalLeft.toLocaleString()} className="bg-brand-soft" />
          <BigStat label="Protein left" value={`${proteinLeft} g`} className="bg-[#e6eef6]" />
          <BigStat label={daysLogged === 1 ? "Day logged" : "Days logged"} value={String(daysLogged)} className="bg-accent-soft" />
        </dl>
      </header>

      <div className="dashboard-grid grid gap-4 md:grid-cols-2 sm:gap-5">
        {/* Today's ring and macro split. */}
        <Card className="dashboard-nutrition flex min-w-0 flex-col gap-4">
          <h2 className="font-display text-lg font-semibold">Nutrition today</h2>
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

        {/* The one dark card: what you are eating today, and the next action. */}
        <section className="meal-feature flex min-w-0 flex-col gap-4 rounded-[1.375rem] p-5 text-feature-ink shadow-card sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">Today&apos;s meals</h2>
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
                        className={`block text-sm font-medium [overflow-wrap:anywhere] ${
                          done ? "text-feature-soft" : ""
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
        {/* The week's protein, from what was actually logged. */}
        <Card className="dashboard-trend flex min-w-0 flex-col gap-4 md:col-span-2">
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

              <ul className="mt-auto flex h-28 max-w-xl items-end gap-2.5">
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

      <div className={`grid items-start gap-5 ${logs.length > 0 ? "lg:grid-cols-2" : ""}`}>
        <MealLogger region={draft.region} day={day} dietary={profile?.dietary} dailyCalories={targets.kcal} date={date} />

        {logs.length > 0 ? (
          <Card>
            <SectionTitle>Logged today</SectionTitle>
            <ul className="divide-y divide-border">
              {logs.map((log) => (
                <li key={log.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium [overflow-wrap:anywhere]">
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
      </div>

      <NumbersCard derived={derived} />
    </div>
  );
}
