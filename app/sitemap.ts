import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://myteck-docs.cherel-ongouda.workers.dev";

// Pages de présentation publiques uniquement. Les espaces privés et les données
// des utilisateurs ne doivent jamais être exposés dans le sitemap.
const publicPages = [
  { path: "/services", priority: 1 },
  { path: "/services/gestion-commerciale", priority: 0.95 },
  { path: "/services/traduction", priority: 0.9 },
  { path: "/services/cv", priority: 0.9 },
  { path: "/services/retouche-image", priority: 0.85 },
  { path: "/services/documents-et-tableurs", priority: 0.85 }
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-05T00:00:00.000Z");

  return publicPages.map(({ path, priority }) => ({
    url: new URL(path, siteUrl).toString(),
    lastModified,
    changeFrequency: "monthly",
    priority
  }));
}
