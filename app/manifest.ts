import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Myteck Docs",
    short_name: "Myteck Docs",
    description: "Créez, organisez, traduisez et améliorez vos documents.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f6f8fc",
    theme_color: "#08152f",
    lang: "fr",
    icons: [
      { src: "/icon.svg?v=20261207", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg?v=20261207", sizes: "512x512", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg?v=20261207", sizes: "512x512", type: "image/svg+xml", purpose: "maskable" }
    ]
  };
}
