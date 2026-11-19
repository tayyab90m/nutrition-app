import { GUIDES, MEDICAL_DISCLAIMER, type Goal } from "@nutrifree/engine";
import { AppLink } from "@/components/AppLink";
import { notFound } from "next/navigation";
import { Card, SectionTitle } from "@/components/ui";
import { publicPageMetadata } from "@/lib/seo";

const GOALS: Goal[] = ["lose", "gain", "shape", "maintain"];

export function generateStaticParams() {
  return GOALS.map((goal) => ({ goal }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ goal: string }>;
}) {
  const { goal } = await params;
  if (!GOALS.includes(goal as Goal)) notFound();
  const guide = GUIDES[goal as Goal];
  return publicPageMetadata(`/learn/${goal}`, guide.title, guide.summary);
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ goal: string }>;
}) {
  const { goal } = await params;
  if (!GOALS.includes(goal as Goal)) notFound();
  const guide = GUIDES[goal as Goal];

  return (
    <article className="mx-auto max-w-3xl space-y-4">
      <header>
        <AppLink
          href="/learn"
          className="text-sm font-semibold text-ink-soft underline-offset-2 hover:underline"
        >
          ← All guides
        </AppLink>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {guide.title}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          {guide.summary}
        </p>
      </header>

      {guide.sections.map((section) => (
        <Card key={section.heading}>
          <SectionTitle>{section.heading}</SectionTitle>
          <ul className="space-y-2">
            {section.points.map((point) => (
              <li key={point} className="flex gap-2 text-sm leading-relaxed">
                <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Card className="border-brand/40 bg-brand-soft">
        <SectionTitle>What to watch</SectionTitle>
        <ul className="space-y-2">
          {guide.markers.map((marker) => (
            <li key={marker} className="text-sm leading-relaxed">
              {marker}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>Common pitfalls</SectionTitle>
        <ul className="space-y-2">
          {guide.mistakes.map((mistake) => (
            <li key={mistake} className="flex gap-2 text-sm leading-relaxed">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              <span>{mistake}</span>
            </li>
          ))}
        </ul>
      </Card>

      <p className="px-1 text-xs leading-relaxed text-ink-faint">
        {MEDICAL_DISCLAIMER}
      </p>
    </article>
  );
}
