import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://myteck-docs.cherel-ongouda.workers.dev";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/services", "/services/"],
        disallow: [
          "/documents",
          "/documents/",
          "/gestion",
          "/gestion/",
          "/ventes",
          "/telechargements",
          "/telechargements/",
          "/auth",
          "/auth/",
          "/api",
          "/api/",
          "/studio",
          "/studio/"
        ]
      }
    ],
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
    host: siteUrl
  };
}
