"use client";

import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";
import Link from "next/link";
import { useState } from "react";
import { StepControl } from "@/components/StepControl";
import { Button, Card, SectionTitle } from "@/components/ui";
import { useDerived } from "@/lib/derive";
import { askedSteps, buildDraft, type AnswerValue } from "@/lib/onboarding";
import { useHydrated, useStore } from "@/lib/store";

export default function MePage() {
  const hydrated = useHydrated();
  const answers = useStore((s) => s.answers);
  const region = useStore((s) => s.region);
  const answer = useStore((s) => s.answer);
  const resetOnboarding = useStore((s) => s.resetOnboarding);
  const excluded = useStore((s) => s.excludedRecipeIds);
  const clearExclusions = useStore((s) => s.clearExclusions);
  const logs = useStore((s) => s.logs);
  const weighIns = useStore((s) => s.weighIns);
  const derived = useDerived();

  const [editing, setEditing] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  }

  const asked = askedSteps(answers, region);

  const save = (stepId: string, value: AnswerValue) => {
    answer(stepId, value);
    setEditing(null);
  };

  const exportData = () => {
    const payload = JSON.stringify(
      { answers, region, logs, weighIns, excludedRecipeIds: excluded },
      null,
      2,
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nutrifree-export-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">You</h1>
        <p className="text-sm text-ink-soft">
          Change an answer and every number updates.
        </p>
      </header>

      <Card>
        <SectionTitle>Your answers</SectionTitle>
        <ul className="divide-y divide-border">
          {asked.map(({ step, value, draft }) => {
            const isEditing = editing === step.id;
            return (
              <li key={step.id} className="py-3">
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
                    className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-brand"
                  >
                    {isEditing ? "Cancel" : "Change"}
                  </button>
                </div>
                {isEditing ? (
                  <div className="mt-3">
                    <p className="mb-2 text-sm text-ink-soft">
                      {step.prompt(buildDraft(answers, region))}
                    </p>
                    <StepControl
                      input={step.input(buildDraft(answers, region))}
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
        <SectionTitle hint="Everything lives in this browser. Nothing is uploaded.">
          Your data
        </SectionTitle>
        <div className="space-y-2">
          <Button variant="secondary" onClick={exportData} full>
            Export as JSON
          </Button>
          {confirmingReset ? (
            <div className="rounded-xl border border-danger/40 bg-danger-soft p-3">
              <p className="text-sm leading-relaxed">
                This deletes your answers, {logs.length} logged{" "}
                {logs.length === 1 ? "item" : "items"} and {weighIns.length}{" "}
                {weighIns.length === 1 ? "weigh-in" : "weigh-ins"} from this
                device. It cannot be undone.
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  onClick={() => {
                    resetOnboarding();
                    setConfirmingReset(false);
                  }}
                  className="bg-danger"
                >
                  Delete everything
                </Button>
                <Button variant="ghost" onClick={() => setConfirmingReset(false)}>
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmingReset(true)} full>
              Delete everything
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle>About</SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">
          NutriFree is free, with no ads and no tracking in the coach flow. Food
          data comes from open sources: USDA FoodData Central (public domain) and
          Open Food Facts (ODbL).
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
          {MEDICAL_DISCLAIMER}
        </p>
        <div className="mt-3">
          <Link href="/scan">
            <Button variant="ghost">Body scan — what&apos;s coming</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
