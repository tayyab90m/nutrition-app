import type { Metadata } from "next";

export const HOME_TITLE = "Free Meal Planner and Nutrition Coach";
export const HOME_DESCRIPTION =
  "Build a free meal plan with NutriFree. Compare three budgets, see portions and prices, and track meals and progress without an account.";

const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const configuredUrl = process.env.NUTRIFREE_SITE_URL ?? (productionHost && `https://${productionHost}`);
export const siteUrl = configuredUrl ? new URL(configuredUrl) : undefined;
export const previewDeployment = process.env.VERCEL_ENV === "preview";

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const url = siteUrl && new URL(path, siteUrl);
  const image = siteUrl && new URL("/icon-512.png", siteUrl);

  return {
    title,
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website",
      siteName: "NutriFree",
      title: `${title} | NutriFree`,
      description,
      url,
      images: image ? [{ url: image, alt: "NutriFree" }] : undefined,
    },
    twitter: {
      card: "summary",
      title: `${title} | NutriFree`,
      description,
      images: image ? [image] : undefined,
    },
  };
}
