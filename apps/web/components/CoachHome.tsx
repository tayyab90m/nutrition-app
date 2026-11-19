"use client";

import { AppLink } from "@/components/AppLink";
import { Onboarding } from "./Onboarding";
import { Today } from "./Today";
import { useHydrated, useIsOnboarded } from "@/lib/store";

export function CoachHome() {
  const hydrated = useHydrated();
  const onboarded = useIsOnboarded();

  if (!hydrated) {
    return (
      <section className="space-y-3" aria-busy="true">
        <h1 className="font-display text-3xl font-semibold">Free meal planner and nutrition coach</h1>
        <p className="max-w-lg text-ink-soft">
          Plan meals around your goals and budget. Compare prices, check what to eat, and track meals on this device.
        </p>
        <AppLink href="/learn" className="inline-block font-semibold text-brand">Browse nutrition guides</AppLink>
        <div className="h-32 animate-pulse rounded-2xl bg-surface-2" aria-hidden="true" />
      </section>
    );
  }

  return onboarded ? <Today /> : <Onboarding />;
}
