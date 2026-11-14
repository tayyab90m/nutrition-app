import { GUIDES, MEDICAL_DISCLAIMER, type Goal } from "@nutrifree/engine";
import Link from "next/link";
import { Card } from "@/components/ui";

export const metadata = {
  title: "Guides — NutriFree",
  description:
    "Full guides for gaining, losing, changing shape and eating better — the same advice a good coach would give you, free.",
};

const ORDER: Goal[] = ["lose", "gain", "shape", "maintain"];

export default function LearnPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Guides</h1>
        <p className="text-sm text-ink-soft">
          Everything the paid apps put behind a subscription.
        </p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2">
        {ORDER.map((goal) => {
          const guide = GUIDES[goal];
          return (
            <li key={goal}>
              <Link href={`/learn/${goal}`} className="block">
                <Card className="transition hover:border-ink-faint">
                  <h2 className="font-semibold">{guide.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    {guide.summary}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-brand">
                    Read the guide →
                  </p>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="px-1 text-xs leading-relaxed text-ink-faint">
        {MEDICAL_DISCLAIMER}
      </p>
    </div>
  );
}
