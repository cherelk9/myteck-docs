import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://myteck-docs.cherel-ongouda.workers.dev";

// Seules les pages de présentation publiques sont proposées à l’indexation.
// Aucun document utilisateur, espace vendeur ou écran d’authentification.
const publicPages = [
  { path: "/services", priority: 1 },
  { path: "/services/traduction", priority: 0.9 },
  { path: "/services/cv", priority: 0.9 },
  { path: "/services/retouche-image", priority: 0.8 },
  { path: "/services/documents-et-tableurs", priority: 0.8 }
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return publicPages.map(({ path, priority }) => ({
    url: new URL(path, siteUrl).toString(),
    lastModified,
    changeFrequency: "monthly",
    priority
  }));
}
