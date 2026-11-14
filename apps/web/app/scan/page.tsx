import Link from "next/link";
import { Button, Card, SectionTitle } from "@/components/ui";

export const metadata = { title: "Body scan — NutriFree" };

/**
 * Honest placeholder. The scan is phase 2 (PLAN.md §13) and shipping a fake
 * camera screen would be worse than saying what is coming.
 */
export default function ScanPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Body scan</h1>
        <p className="text-sm text-ink-soft">Coming in the next phase.</p>
      </header>

      <Card>
        <SectionTitle>What it will do</SectionTitle>
        <ul className="space-y-2 text-sm leading-relaxed text-ink-soft">
          <li>
            Read pose landmarks from one full-body photo to estimate your frame
            size and shape.
          </li>
          <li>
            Give a BMI and body-fat <strong>range</strong> — never a single
            number, and always something you confirm before it counts.
          </li>
          <li>Track your silhouette and waist-to-height over months.</li>
        </ul>
      </Card>

      <Card className="border-brand/40 bg-brand-soft">
        <SectionTitle>Your photo stays on your phone</SectionTitle>
        <p className="text-sm leading-relaxed">
          The pose and BMI models run in your browser. Nothing is uploaded unless
          you explicitly opt in, and you can have it deleted at any time.
        </p>
      </Card>

      <Card>
        <SectionTitle hint="Height is the anchor for every estimate, so it is worth measuring well.">
          Until then
        </SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">
          Stand against a wall without shoes, mark the top of your head, and
          measure to the floor. Weigh yourself in the morning, after the toilet,
          before eating — same conditions every week.
        </p>
        <div className="mt-4">
          <Link href="/me">
            <Button variant="secondary">Update my measurements</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
