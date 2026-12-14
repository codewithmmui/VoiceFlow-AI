import { Suspense } from "react";
import { Workspace } from "@/components/workspace";
export const metadata = { title: "Dictation Studio", robots: { index: false, follow: false } };
export default function StudioPage() {
  return <Suspense fallback={<main id="main" className="workspace-loading">Loading workspace…</main>}><Workspace/></Suspense>;
}
