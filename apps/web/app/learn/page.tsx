import { GUIDES, MEDICAL_DISCLAIMER, type Goal } from "@nutrifree/engine";
import { AppLink } from "@/components/AppLink";
import { Card } from "@/components/ui";
import { publicPageMetadata } from "@/lib/seo";
import { groceryBudgetGuide } from "@/lib/grocery-budget-guide";

export const metadata = publicPageMetadata(
  "/learn",
  "Free Nutrition Guides",
  "Explore NutriFree guides for gaining weight, losing fat, building strength, and eating well. Find practical tips on meals, training, and progress.",
);

const ORDER: Goal[] = ["lose", "gain", "shape", "maintain"];

export default function LearnPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Nutrition guides</h1>
        <p className="text-sm text-ink-soft">
          Practical advice on meal planning, grocery budgets, training, and progress.
        </p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2">
        <li className="sm:col-span-2">
          <AppLink href={groceryBudgetGuide.path} className="block">
            <Card className="border-brand-border bg-brand-soft transition hover:border-brand">
              <h2 className="font-semibold">{groceryBudgetGuide.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{groceryBudgetGuide.description}</p>
            </Card>
          </AppLink>
        </li>
        {ORDER.map((goal) => {
          const guide = GUIDES[goal];
          return (
            <li key={goal}>
              <AppLink href={`/learn/${goal}`} className="block">
                <Card className="transition hover:border-ink-faint">
                  <h2 className="font-semibold">{guide.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    {guide.summary}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-brand">
                    Read the guide →
                  </p>
                </Card>
              </AppLink>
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
