import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./pwa-register";
import AccessGuard from "./access-guard";
import GeneratedFileToast from "./generated-file-toast";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://myteck-docs.cherel-ongouda.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  verification: { google: "YybJJg4O6jj7aYexp286vDbpDTTw24QSFK_X6KPDYRs" },
  title: "Myteck Docs — Vos documents, intelligemment",
  description: "Créez des documents, CV et traductions en ligne avec Myteck Docs.",
  keywords: ["Myteck Docs", "documents en ligne", "traduction", "CV professionnel", "PDF", "Cameroun", "Yaoundé"],
  manifest: "/manifest.webmanifest",
  // Les espaces privés restent exclus de l'indexation dans robots.ts.
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  openGraph: {
    title: "Myteck Docs — Vos documents, intelligemment",
    description: "Créez et organisez vos documents avec Myteck Docs.",
    url: "/services",
    type: "website",
    locale: "fr_FR",
    siteName: "Myteck Docs",
    images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }]
  },
  twitter: {
    card: "summary",
    title: "Myteck Docs — Vos documents, intelligemment",
    description: "Créez des documents, CV et traductions en ligne avec Myteck Docs.",
    images: ["/icon.svg"]
  },
  applicationName: "Myteck Docs",
  icons: { icon: "/icon.svg?v=20261207", shortcut: "/icon.svg?v=20261207", apple: "/icon.svg?v=20261207" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Myteck Docs" }
};

export const viewport: Viewport = {
  themeColor: "#08152f",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body><AccessGuard>{children}</AccessGuard><GeneratedFileToast /><PwaRegister /></body></html>;
}
