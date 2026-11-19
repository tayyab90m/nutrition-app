import { AppLink } from "@/components/AppLink";
import { Card } from "@/components/ui";

export const metadata = { title: "Offline", robots: { index: false, follow: true } };

export default function OfflinePage() {
  return (
    <Card>
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        This page hasn&apos;t been saved for offline use. Return to the coach to see the meals and logs available on this device.
      </p>
      <AppLink href="/" className="mt-3 inline-block font-semibold text-brand">Back to Coach</AppLink>
    </Card>
  );
}
