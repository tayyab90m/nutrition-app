import { Card } from "@/components/ui";

export const metadata = { title: "Offline — NutriFree" };

export default function OfflinePage() {
  return (
    <Card>
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        This page isn&apos;t cached yet. Your numbers, your plans and your log all work
        without a connection — head back to the coach and carry on.
      </p>
    </Card>
  );
}
