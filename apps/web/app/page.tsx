"use client";

import { Onboarding } from "@/components/Onboarding";
import { Today } from "@/components/Today";
import { useHydrated, useIsOnboarded } from "@/lib/store";

export default function CoachPage() {
  const hydrated = useHydrated();
  const onboarded = useIsOnboarded();

  // Persisted answers arrive after the first paint; render a quiet skeleton
  // rather than flashing the first question at someone already set up.
  if (!hydrated) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading">
        <div className="h-7 w-40 animate-pulse rounded-lg bg-surface-2" />
        <div className="h-44 animate-pulse rounded-2xl bg-surface-2" />
        <div className="h-32 animate-pulse rounded-2xl bg-surface-2" />
      </div>
    );
  }

  return onboarded ? <Today /> : <Onboarding />;
}
