import { MEDICAL_DISCLAIMER, type SafetyAssessment } from "@nutrifree/engine";
import Link from "next/link";
import { Button, Card } from "./ui";

/**
 * Shown instead of calorie numbers when a safety rail trips (AGENTS.md).
 * The guides stay open — general advice is fine, prescribed numbers are not.
 */
export function SafetyCard({ safety }: { safety: SafetyAssessment }) {
  return (
    <Card className="border-accent/40 bg-accent-soft">
      <h2 className="text-lg font-semibold">
        I&apos;m not going to set numbers for you
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        Here&apos;s why, honestly:
      </p>
      <ul className="mt-3 space-y-2">
        {safety.reasons.map((reason) => (
          <li
            key={reason.code}
            className="rounded-xl bg-surface p-3 text-sm leading-relaxed"
          >
            {reason.message}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        You can still read the guides — the training, sleep and food-quality
        advice is good for everyone. What I won&apos;t do is hand you a calorie target
        that could do harm.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/learn">
          <Button variant="secondary">Read the guides</Button>
        </Link>
        <Link href="/me">
          <Button variant="ghost">Change my answers</Button>
        </Link>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-ink-faint">
        {MEDICAL_DISCLAIMER}
      </p>
    </Card>
  );
}

export function SafetyNotes({ safety }: { safety: SafetyAssessment }) {
  if (safety.notes.length === 0) return null;
  return (
    <Card className="border-accent/40">
      {safety.notes.map((note) => (
        <p key={note.code} className="text-sm leading-relaxed text-ink-soft">
          {note.message}
        </p>
      ))}
    </Card>
  );
}
