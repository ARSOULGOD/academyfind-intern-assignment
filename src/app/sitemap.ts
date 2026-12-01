import type { MetadataRoute } from "next";
import { ALL_INSTITUTES } from "@/lib/institutes";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://academyfind.com";

  return ALL_INSTITUTES.map((inst) => ({
    url: `${baseUrl}/institute/${inst.slug}`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.8,
  }));
}
