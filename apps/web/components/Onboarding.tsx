"use client";

import { AppLink } from "@/components/AppLink";
import { useEffect, useRef } from "react";
import { askedSteps, nextStep, STEPS, type AnswerValue } from "@/lib/onboarding";
import { useStore } from "@/lib/store";
import { StepControl } from "./StepControl";
import { Button } from "./ui";

export function Onboarding() {
  const answers = useStore((s) => s.answers);
  const region = useStore((s) => s.region);
  const answer = useStore((s) => s.answer);
  const undoLast = useStore((s) => s.undoLast);

  const asked = askedSteps(answers, region);
  const current = nextStep(answers, region);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [asked.length]);

  if (!current) return null;

  const { step, draft } = current;
  const note = step.note?.(draft);
  const askedCount = asked.length;

  const submit = (value: AnswerValue) => answer(step.id, value);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Set up your meal plan</h1>
      <header className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">
          Question {askedCount + 1} of {STEPS.length}
        </p>
        {askedCount > 0 ? (
          <button
            type="button"
            onClick={undoLast}
            className="text-xs font-semibold text-ink-soft underline-offset-2 hover:underline"
          >
            Back
          </button>
        ) : null}
      </header>

      <div
        className="h-1 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-valuenow={askedCount}
        aria-label="Onboarding progress"
      >
        <div
          className="h-full rounded-full bg-brand transition-all"
          style={{ width: `${(askedCount / STEPS.length) * 100}%` }}
        />
      </div>

      <ol className="space-y-3">
        {asked.map(({ step: pastStep, value, draft: pastDraft }) => (
          <li key={pastStep.id} className="space-y-2">
            <CoachBubble>{pastStep.prompt(pastDraft)}</CoachBubble>
            <UserBubble>{pastStep.answerLabel(value, pastDraft)}</UserBubble>
          </li>
        ))}
      </ol>

      <div className="rise space-y-2">
        <CoachBubble>{step.prompt(draft)}</CoachBubble>
        {note ? (
          <p className="px-1 text-sm leading-relaxed text-ink-soft">{note}</p>
        ) : null}
      </div>

      <div className="pt-1">
        <StepControl
          key={step.id}
          input={step.input(draft)}
          initial={answers[step.id] ?? undefined}
          onSubmit={submit}
        />
        {step.skipLabel ? (
          <div className="mt-2 text-center">
            <Button variant="ghost" onClick={() => submit(null)}>
              {step.skipLabel}
            </Button>
          </div>
        ) : null}
      </div>

      {answers.height == null || answers.weight == null ? (
        <AppLink
          href="/scan"
          className="inline-flex min-h-12 items-center rounded-2xl border border-border bg-surface-2 px-5 text-sm font-semibold text-brand hover:border-border-strong"
        >
          Scan your body
        </AppLink>
      ) : null}

      <div ref={endRef} />
    </div>
  );
}

function CoachBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <div
        aria-hidden
        className="mt-0.5 size-7 shrink-0 rounded-full bg-brand-soft text-center text-sm font-bold leading-7 text-brand"
      >
        N
      </div>
      <p className="min-w-0 max-w-[85%] rounded-2xl rounded-tl-sm bg-surface px-3.5 py-2.5 text-[0.95rem] leading-relaxed [overflow-wrap:anywhere]">
        {children}
      </p>
    </div>
  );
}

function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <p className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-3.5 py-2.5 text-right text-[0.95rem] font-medium text-brand-ink [overflow-wrap:anywhere]">
      {children}
    </p>
  );
}
