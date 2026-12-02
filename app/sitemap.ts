import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://myteck-docs.vercel.app";
  const pages = [
    { path: "/services", priority: 1 },
    { path: "/services/traduction", priority: 0.9 },
    { path: "/services/cv", priority: 0.9 },
    { path: "/services/retouche-image", priority: 0.8 },
    { path: "/services/documents-et-tableurs", priority: 0.8 }
  ];
  return pages.map(({ path, priority }) => ({
    url: base + path,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority
  }));
}
