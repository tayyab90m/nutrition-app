"use client";

import { AppLink } from "@/components/AppLink";
import { useEmailSettings } from "./AccountSync";
import { Onboarding } from "./Onboarding";
import { Today } from "./Today";
import { useHydrated, useIsOnboarded } from "@/lib/store";

export function CoachHome() {
  const hydrated = useHydrated();
  const onboarded = useIsOnboarded();
  const { status } = useEmailSettings();

  if (!hydrated || status === "checking") {
    return (
      <section className="space-y-3" aria-busy="true">
        <h1 className="font-display text-3xl font-semibold">Free meal planner and nutrition coach</h1>
        <p className="max-w-lg text-ink-soft">
          Build a meal plan for your goals and grocery budget, with portions, meal costs, and a daily macro breakdown.
        </p>
        <AppLink href="/learn" className="inline-block font-semibold text-brand">Browse nutrition guides</AppLink>
        <div className="h-32 animate-pulse rounded-2xl bg-surface-2" aria-hidden="true" />
      </section>
    );
  }

  return onboarded ? <Today /> : <Onboarding />;
}
