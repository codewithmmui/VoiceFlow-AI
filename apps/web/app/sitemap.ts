import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/brand";
import { pages } from "@/lib/content";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", ...Object.keys(pages)].map(page => ({ url: new URL(`/${page}`, siteUrl).href }));
}
