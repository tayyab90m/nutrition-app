"use client";

import { LoadingScreen, useEmailSettings } from "./AccountSync";
import { Onboarding } from "./Onboarding";
import { PlannerOverview } from "./PlannerOverview";
import { Today } from "./Today";
import { useHydrated, useIsOnboarded } from "@/lib/store";

export function CoachHome() {
  const hydrated = useHydrated();
  const onboarded = useIsOnboarded();
  const { status } = useEmailSettings();

  if (!hydrated || status === "checking") {
    return (
      <section className="space-y-3">
        <h1 className="font-display text-3xl font-semibold">Free meal planner and nutrition coach</h1>
        <PlannerOverview />
        <LoadingScreen />
      </section>
    );
  }

  return onboarded ? <Today /> : <Onboarding />;
}
