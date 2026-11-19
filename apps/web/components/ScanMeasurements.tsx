"use client";

import { assessSafety, bmi, formatFeetInches } from "@nutrifree/engine";
import { AppLink } from "@/components/AppLink";
import { useState, type FormEvent } from "react";
import type { scanFramingReport } from "@/lib/body-scan";
import { GOAL_OPTIONS, MEASUREMENT_BOUNDS, nextStep, profileOf } from "@/lib/onboarding";
import { useDraft, useStore } from "@/lib/store";
import { ScanHeightEstimate } from "./ScanHeightEstimate";
import { Button, Card, SectionTitle } from "./ui";

export function ScanMeasurements({ report, photo }: {
  report: ReturnType<typeof scanFramingReport>;
  photo?: string;
}) {
  const answers = useStore((state) => state.answers);
  const region = useStore((state) => state.region);
  const confirmMeasurements = useStore((state) => state.confirmMeasurements);
  const draft = useDraft();
  const [confirmed, setConfirmed] = useState<{ height: number; weight: number }>();
  const [heightValue, setHeightValue] = useState(typeof answers.height === "number" ? String(answers.height) : "");
  const [error, setError] = useState<string>();
  const [goal, setGoal] = useState(typeof answers.goal === "string" ? answers.goal : "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const height = Number(form.get("height"));
    const weight = Number(form.get("weight"));
    if (
      !Number.isFinite(height) || height < MEASUREMENT_BOUNDS.height.min || height > MEASUREMENT_BOUNDS.height.max ||
      !Number.isFinite(weight) || weight < MEASUREMENT_BOUNDS.weight.min || weight > MEASUREMENT_BOUNDS.weight.max
    ) {
      setError("Check that your height is in centimetres and your weight is in kilograms.");
      return;
    }

    confirmMeasurements(height, weight, GOAL_OPTIONS.find((option) => option.value === goal)?.value);
    setConfirmed({ height, weight });
    setError(undefined);
  }

  const profile = confirmed && !nextStep(answers, region) ? profileOf(draft) : undefined;
  const safety = profile && assessSafety(profile);
  const showBmi = profile && safety && !safety.blockPrescription;
  const inputClass = "mt-1 block min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-ink";

  return (
    <Card>
      {report ? (
        <div className="mb-5 space-y-2 rounded-xl bg-surface-2 p-4 text-sm text-ink-soft">
          <h2 className="text-base font-semibold text-ink">Your scan report</h2>
          <p>Your head and both feet were detected. Your outline fills about {report.min}–{report.max}% of the photo’s height.</p>
          <p>{report.centered ? "Your outline is centered in the photo." : "Your whole outline is visible. For a more centered photo, move toward the middle and retake it."}</p>
          <p>Does the outline look right? Use a measured reference in the same photo to estimate height. Enter weight from a scale.</p>
        </div>
      ) : null}
      {report && photo ? (
        <ScanHeightEstimate
          photo={photo}
          bodyFraction={report.bodyFraction}
          onUseEstimate={(height) => {
            setHeightValue(String(height));
            setConfirmed(undefined);
            setError(undefined);
          }}
        />
      ) : null}
      <SectionTitle hint="Confirm your height and enter your weight from a scale.">
        Confirm your measurements
      </SectionTitle>
      {typeof answers.height === "number" || typeof answers.weight === "number" ? (
        <p className="mb-3 text-sm text-ink-soft">Check the measurements already saved in your profile.</p>
      ) : null}
      <form onSubmit={submit} onChange={() => {
        setConfirmed(undefined);
        setError(undefined);
      }} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">
            Height (cm)
            <input
              className={inputClass}
              name="height"
              type="number"
              inputMode="decimal"
              step="any"
              {...MEASUREMENT_BOUNDS.height}
              value={heightValue}
              onChange={(event) => setHeightValue(event.target.value)}
              required
            />
          </label>
          <label className="text-sm font-medium text-ink">
            Weight (kg)
            <input
              className={inputClass}
              name="weight"
              type="number"
              inputMode="decimal"
              step="any"
              {...MEASUREMENT_BOUNDS.weight}
              defaultValue={typeof answers.weight === "number" ? answers.weight : undefined}
              required
            />
          </label>
        </div>
        {report ? (
          <div>
            <label className="text-sm font-medium text-ink">
              What are you here to do?
              <select className={inputClass} value={goal} onChange={(event) => setGoal(event.target.value)}>
                <option value="">Decide later</option>
                {GOAL_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <p className="mt-1 text-sm text-ink-soft">
              {GOAL_OPTIONS.find((option) => option.value === goal)?.hint ?? "If you’re unsure, start with Just eat healthier."}
            </p>
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit">Confirm and save</Button>
      </form>

      {confirmed ? (
        <div className="mt-4 space-y-2 rounded-xl bg-surface-2 p-4 text-sm text-ink-soft" role="status">
          <p className="font-semibold text-ink">Measurements saved on this device</p>
          <p>{confirmed.height} cm ({formatFeetInches(confirmed.height)}) · {confirmed.weight} kg</p>
          {showBmi ? (
            <p>
              <strong className="text-ink">BMI {bmi(profile.weightKg, profile.heightCm).toFixed(1)}.</strong>{" "}
              BMI describes weight relative to height. Muscle, fat and bone all contribute to it.
            </p>
          ) : null}
          {safety?.blockPrescription ? (
            <ul className="list-disc space-y-1 pl-4">
              {safety.reasons.map(({ code, message }) => <li key={code}>{message}</li>)}
            </ul>
          ) : null}
          <AppLink href="/" className="inline-block font-semibold text-brand">
            {profile ? "Back to Coach" : "Continue setup in Coach"}
          </AppLink>
        </div>
      ) : null}
    </Card>
  );
}
