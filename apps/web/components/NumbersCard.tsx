import type { Derived } from "@/lib/derive";
import { Card, Pill, SectionTitle, Stat } from "./ui";

const BMI_LABEL: Record<string, string> = {
  underweight: "Under a healthy range",
  healthy: "Healthy range",
  overweight: "Above a healthy range",
  "obese-1": "Well above a healthy range",
  "obese-2": "Well above a healthy range",
  "obese-3": "Well above a healthy range",
};

/** The "your numbers" card: every figure explains itself on tap (PLAN.md §7). */
export function NumbersCard({ derived }: { derived: Derived }) {
  const { targets, bmi, bmiClass, bodyFat, healthyWeight } = derived;
  if (!targets) return null;

  return (
    <Card>
      <SectionTitle hint="Tap any number and I'll tell you where it comes from.">
        Your numbers
      </SectionTitle>

      <div className="grid grid-cols-2 gap-2">
        <Stat
          label="Daily calories"
          value={targets.kcal}
          unit="kcal"
          explanation={targets.explanations.kcal}
        />
        <Stat
          label="Maintenance"
          value={targets.tdee}
          unit="kcal"
          explanation={targets.explanations.tdee}
        />
        <Stat
          label="Protein"
          value={targets.proteinG}
          unit="g"
          explanation={targets.explanations.proteinG}
        />
        <Stat
          label="Fat"
          value={targets.fatG}
          unit="g"
          explanation={targets.explanations.fatG}
        />
        <Stat
          label="Carbs"
          value={targets.carbsG}
          unit="g"
          explanation={targets.explanations.carbsG}
        />
        <Stat
          label="Fibre"
          value={targets.fibreG}
          unit="g"
          explanation={targets.explanations.fibreG}
        />
      </div>

      {targets.flooredToMinimum ? (
        <p className="mt-3 rounded-xl bg-accent-soft p-3 text-sm leading-relaxed">
          I stopped at the calorie floor. Going lower would cost you muscle and
          energy rather than fat.
        </p>
      ) : null}

      <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
        {bmi !== undefined && bmiClass ? (
          <Row label="BMI">
            <span className="tabular-nums">{bmi.toFixed(1)}</span>
            <Pill tone={bmiClass === "healthy" ? "brand" : "accent"}>
              {BMI_LABEL[bmiClass] ?? bmiClass}
            </Pill>
          </Row>
        ) : null}
        {bodyFat ? (
          <Row label="Body fat, estimated">
            <span className="tabular-nums">
              {bodyFat.min}–{bodyFat.max}%
            </span>
            <Pill>a range, not a measurement</Pill>
          </Row>
        ) : null}
        {healthyWeight ? (
          <Row label="Healthy weight for your height">
            <span className="tabular-nums">
              {healthyWeight.min}–{healthyWeight.max} kg
            </span>
          </Row>
        ) : null}
        <Row label="Water">
          <span className="tabular-nums">
            {(targets.waterMl / 1000).toFixed(1)} L
          </span>
        </Row>
        <Row label="Expected pace">
          <span className="tabular-nums">
            {targets.paceKgPerWeek.max === 0
              ? "steady"
              : `${targets.paceKgPerWeek.min}–${targets.paceKgPerWeek.max} kg / week`}
          </span>
        </Row>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-ink-faint">
        Estimates from your height, weight, age and activity — not a measurement.
        Your own results over the next few weeks beat any formula, and I'll adjust
        to them.
      </p>
    </Card>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-ink-soft">{label}</span>
      <span className="flex items-center gap-2 font-medium">{children}</span>
    </div>
  );
}
