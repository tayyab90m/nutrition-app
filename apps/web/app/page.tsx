import { CoachHome } from "@/components/CoachHome";
import { HOME_DESCRIPTION, HOME_TITLE, publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata("/", HOME_TITLE, HOME_DESCRIPTION);

export default function CoachPage() {
  return <CoachHome />;
}
