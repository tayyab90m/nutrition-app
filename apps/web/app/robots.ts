import type { MetadataRoute } from "next";
import { previewDeployment, siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: siteUrl && !previewDeployment ? new URL("/sitemap.xml", siteUrl).href : undefined,
  };
}
