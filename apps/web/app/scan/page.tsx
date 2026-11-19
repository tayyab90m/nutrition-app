import { AppLink } from "@/components/AppLink";
import { BodyScan } from "@/components/BodyScan";

export const metadata = {
  title: "Body Scan",
  description: "Check your full-body photo and confirm your measurements on your device.",
  robots: { index: false, follow: true },
};

export default function ScanPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <AppLink href="/" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand">
          Back to Coach
        </AppLink>
        <h1 className="text-2xl font-semibold tracking-tight">Body scan</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Use a recent, well-lit photo with your head and both feet visible. Leave space around your body.
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          For a height estimate, include a measured upright reference beside you at the same distance from the camera.
        </p>
      </header>
      <BodyScan />
    </div>
  );
}
