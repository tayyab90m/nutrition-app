import { AppLink } from "@/components/AppLink";
import { ButtonLink, Card } from "@/components/ui";
import { groceryBudgetGuide as guide } from "@/lib/grocery-budget-guide";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata(guide.path, guide.title, guide.description);

export default function GroceryBudgetGuidePage() {
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-3">
        <AppLink href="/learn" documentNavigation className="text-sm font-semibold text-brand hover:underline">
          ← All guides
        </AppLink>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{guide.title}</h1>
        <p className="leading-relaxed text-ink-soft">
          Start with what you can spend, check what you already have, and pick meals that share ingredients.
          Plan a few days at a time if a full week feels hard to predict.
        </p>
        <ButtonLink href="/">Open the free meal planner</ButtonLink>
      </header>

      <Card className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">Turn your weekly spend into a daily budget</h2>
        <p>Set aside money for household supplies or meals out if those share the same budget. Divide the amount left for groceries by the number of days it needs to cover.</p>
        <p>For example, if your grocery budget is 70 for seven days, your starting point is 10 per day in your currency. A shopping trip can cost more than 10 if the ingredients stretch over several days.</p>
      </Card>

      <Card className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">Build meals around ingredients you can reuse</h2>
        <p>Check the fridge, freezer, and cupboards before writing your list. Pick one or two staples, a few protein options you enjoy, and produce you’ll use more than once. Compare the price per 100 g or per kilogram when packages have different sizes.</p>
        <p>Here’s a sample day using oats, rice, lentils, and vegetables. Swap in foods you already have or that cost less where you shop.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Breakfast</strong> · Oats with banana and yogurt</li>
          <li><strong>Lunch</strong> · Lentils and rice with carrots</li>
          <li><strong>Dinner</strong> · Vegetable and egg fried rice</li>
          <li><strong>Snack</strong> · Fruit or yogurt</li>
        </ul>
      </Card>

      <Card className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">Make a weekly grocery list on a budget</h2>
        <p>List the meals you’ll actually cook, including days when you’ll eat leftovers. Add up the ingredients across those meals and cross off what’s already at home. Group the rest by produce, pantry, fridge, and freezer so you can check them off at the store.</p>
        <p>If your list costs more than you planned, swap the priciest ingredient for something that works in the same dish. For example, use frozen vegetables in fried rice if they cost less where you shop and you can use the rest later.</p>
      </Card>

      <Card className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">Compare meal costs in NutriFree</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Open the planner and finish setup, or open your saved plan.</li>
          <li>Go to <strong>Meals → Set a daily food budget</strong> and enter your daily amount. Start with the <strong>Economic</strong> tier to see lower-cost options.</li>
          <li>Check the estimated cost for the whole day, swap dishes if needed, then use the grocery checklist to see what to buy.</li>
        </ol>
        <p>Recipe costs estimate the portions used. Your checkout total may differ if you buy whole packages or your local prices are higher.</p>
      </Card>
    </article>
  );
}
