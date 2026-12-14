import { AdminOverview } from "@/components/commercial";
import { MarketingNav } from "@/components/marketing-nav";

export const metadata = { title: "Administration", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <><MarketingNav/><AdminOverview/></>;
}
