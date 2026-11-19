import { GUIDES } from "@nutrifree/engine";
import type { MetadataRoute } from "next";
import { previewDeployment, siteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteUrl || previewDeployment) return [];
  const paths = ["/", "/learn", ...Object.keys(GUIDES).map((goal) => `/learn/${goal}`)];
  return paths.map((path) => ({ url: new URL(path, siteUrl).href }));
}
