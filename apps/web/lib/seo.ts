import type { Metadata } from "next";

export const HOME_TITLE = "Free Meal Planner and Nutrition Coach";
export const HOME_DESCRIPTION =
  "Build a free meal plan around your goals and grocery budget. Compare meal costs, see portions and macros, and track your meals and progress.";

const configuredUrl = process.env.NUTRIFREE_SITE_URL ?? "https://www.nutrifreecoach.online";
export const siteUrl = new URL(configuredUrl);
export const previewDeployment = process.env.VERCEL_ENV === "preview";

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const url = new URL(path, siteUrl);
  const image = new URL("/icon-512.png", siteUrl);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "NutriFree",
      title: `${title} | NutriFree`,
      description,
      url,
      images: [{ url: image, alt: "NutriFree" }],
    },
    twitter: {
      card: "summary",
      title: `${title} | NutriFree`,
      description,
      images: [image],
    },
  };
}
