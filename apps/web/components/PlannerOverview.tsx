import { AppLink } from "./AppLink";
import { groceryBudgetGuide } from "@/lib/grocery-budget-guide";

export function PlannerOverview() {
  return (
    <>
      <p className="max-w-lg text-ink-soft">
        Build a daily meal plan around your grocery budget and food preferences. Compare estimated meal costs,
        check portions and macros, and use the grocery checklist before you shop.
      </p>
      <AppLink href={groceryBudgetGuide.path} documentNavigation className="inline-block text-sm font-semibold text-brand hover:underline">
        Learn how to plan meals on a grocery budget
      </AppLink>
    </>
  );
}
