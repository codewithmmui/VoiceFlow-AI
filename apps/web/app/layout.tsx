import type { Metadata, Viewport } from "next";
import { brand, siteUrl, tagline } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${brand} — Dictation that sounds like you`, template: `%s · ${brand}` },
  description: "Turn natural speech into clear, polished writing with an AI dictation workspace.",
  applicationName: brand,
  openGraph: { title: brand, description: tagline, type: "website" },
  icons: { icon: "/icon.svg" },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#f9f8f4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>;
}
