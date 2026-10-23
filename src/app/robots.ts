import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/dashboard",
          "/assets",
          "/storage",
          "/projects",
          "/settings",
          "/chat",
          "/thinking",
          "/research",
          "/humanizer",
          "/image-studio",
          "/video-studio",
          "/voiceover",
          "/reset-password",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
