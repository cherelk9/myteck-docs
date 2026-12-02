import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://myteck-docs.vercel.app";
  return [ "", "/studio" ].map(path => ({ url: base + path, lastModified: new Date(), changeFrequency: "weekly", priority: path ? 0.7 : 1 }));
}
