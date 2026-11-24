import { GUIDES } from "@nutrifree/engine";
import type { MetadataRoute } from "next";
import { previewDeployment, siteUrl } from "@/lib/seo";
import { groceryBudgetGuide } from "@/lib/grocery-budget-guide";

export default function sitemap(): MetadataRoute.Sitemap {
  if (previewDeployment) return [];
  const paths = ["/", "/learn", groceryBudgetGuide.path, ...Object.keys(GUIDES).map((goal) => `/learn/${goal}`)];
  return paths.map((path) => ({ url: new URL(path, siteUrl).href }));
}
