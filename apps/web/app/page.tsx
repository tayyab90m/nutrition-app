import { CoachHome } from "@/components/CoachHome";
import { HOME_DESCRIPTION, HOME_TITLE, publicPageMetadata, siteUrl } from "@/lib/seo";

export const metadata = publicPageMetadata("/", HOME_TITLE, HOME_DESCRIPTION);

export default function CoachPage() {
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "NutriFree",
    url: new URL("/", siteUrl).href,
  };

  return (
    <>
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, "\\u003c") }} />
      <CoachHome />
    </>
  );
}
