import type { MetadataRoute } from "next";
import { brand, tagline } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return { name: brand, short_name: brand, description: tagline, start_url: "/studio", display: "standalone",
    background_color: "#f9f8f4", theme_color: "#7438e8", icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ] };
}
