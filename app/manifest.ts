import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Myteck Docs",
    short_name: "Myteck Docs",
    description: "Créez, organisez, traduisez et améliorez vos documents.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8fc",
    theme_color: "#08152f",
    lang: "fr",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }]
  };
}
