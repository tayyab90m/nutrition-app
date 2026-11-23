import { CoachHome } from "@/components/CoachHome";
import { HOME_DESCRIPTION, HOME_TITLE, publicPageMetadata, siteUrl } from "@/lib/seo";

export const metadata = publicPageMetadata("/", HOME_TITLE, HOME_DESCRIPTION);

export default function CoachPage() {
  const homepage = new URL("/", siteUrl).href;
  const organizationId = new URL("#organization", homepage).href;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "NutriFree",
        url: homepage,
        publisher: { "@id": organizationId },
      },
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "NutriFree",
        url: homepage,
        logo: new URL("/icon-512.png", siteUrl).href,
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <CoachHome />
    </>
  );
}
