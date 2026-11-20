"use client";

import { EmailSettingsCard } from "@/components/AccountSync";

import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";
import { AppLink } from "@/components/AppLink";
import { useEffect, useState } from "react";
import { StepControl } from "@/components/StepControl";
import { Button, ButtonLink, Card, SectionTitle } from "@/components/ui";
import { useDerived } from "@/lib/derive";
import { askedSteps, BUDGET_SETTING, buildDraft, nextStep, type AnswerValue } from "@/lib/onboarding";
import { useHydrated, useStore } from "@/lib/store";

export default function MePage() {
  const hydrated = useHydrated();
  const answers = useStore((s) => s.answers);
  const region = useStore((s) => s.region);
  const answer = useStore((s) => s.answer);
  const excluded = useStore((s) => s.excludedRecipeIds);
  const clearExclusions = useStore((s) => s.clearExclusions);
  const derived = useDerived();

  const [editing, setEditing] = useState<string | null>(null);
  const onboardingComplete = !nextStep(answers, region);

  useEffect(() => {
    if (hydrated && onboardingComplete && window.location.hash === "#food-budget") {
      document.getElementById("food-budget")?.scrollIntoView({ block: "start" });
    }
  }, [hydrated, onboardingComplete]);

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  }

  const asked = askedSteps(answers, region);
  const profileDraft = buildDraft(answers, region);
  if (onboardingComplete) {
    asked.push({
      step: BUDGET_SETTING,
      value: answers[BUDGET_SETTING.id] ?? null,
      draft: profileDraft,
    });
  }

  const save = (stepId: string, value: AnswerValue) => {
    answer(stepId, value);
    setEditing(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
        <p className="text-sm text-ink-soft">
          Update your measurements, food preferences or budget.
        </p>
      </header>

      <EmailSettingsCard />

      <Card>
        <SectionTitle>Your answers</SectionTitle>
        {!onboardingComplete ? (
          <ButtonLink href="/" variant="secondary" className="mb-3">Continue setup in Coach</ButtonLink>
        ) : null}
        <ul className="divide-y divide-border">
          {asked.map(({ step, value, draft }) => {
            const isEditing = editing === step.id;
            return (
              <li key={step.id} id={step.id === BUDGET_SETTING.id ? "food-budget" : undefined} className="scroll-mt-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">
                      {step.label}
                    </p>
                    <p className="truncate font-medium">
                      {step.answerLabel(value, draft)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(isEditing ? null : step.id)}
                    className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-brand"
                    aria-label={`${isEditing ? "Cancel editing" : "Change"} ${step.label.toLowerCase()}`}
                  >
                    {isEditing ? "Cancel" : "Change"}
                  </button>
                </div>
                {isEditing ? (
                  <div className="mt-3">
                    <p className="mb-2 text-sm text-ink-soft">
                      {step.prompt(profileDraft)}
                    </p>
                    <StepControl
                      input={step.input(profileDraft)}
                      initial={value ?? undefined}
                      submitLabel="Save"
                      onSubmit={(next) => save(step.id, next)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      {derived.targets ? (
        <Card>
          <SectionTitle hint="Recomputed from your answers, on this device.">
            Current targets
          </SectionTitle>
          <p className="text-sm tabular-nums">
            <strong>{derived.targets.kcal} kcal</strong> ·{" "}
            {derived.targets.proteinG} g protein · {derived.targets.fatG} g fat ·{" "}
            {derived.targets.carbsG} g carbs
          </p>
        </Card>
      ) : null}

      {excluded.length > 0 ? (
        <Card>
          <SectionTitle hint="Dishes you said no to. They stay out of every plan.">
            Skipped dishes
          </SectionTitle>
          <Button variant="secondary" onClick={clearExclusions} full>
            Put all {excluded.length} back
          </Button>
        </Card>
      ) : null}

      <Card>
        <SectionTitle>About</SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">
          NutriFree is free, with no ads and no tracking in the coach flow. Food
          data comes from open sources: USDA FoodData Central (public domain) and
          Open Food Facts (ODbL).
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Your profile, meal plans and progress sync to your linked account. Body scan photos stay on this device.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
          {MEDICAL_DISCLAIMER}
        </p>
        <div className="mt-3">
          <AppLink href="/scan" className="inline-flex min-h-12 items-center rounded-2xl px-5 text-sm font-semibold text-ink-soft hover:text-ink">
            Open body scan
          </AppLink>
        </div>
      </Card>
    </div>
  );
}
