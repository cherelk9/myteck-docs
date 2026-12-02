import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Myteck Docs — Vos documents, intelligemment",
  description: "Créez, organisez et convertissez vos documents avec Myteck Docs.",
  applicationName: "Myteck Docs",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Myteck Docs" }
};

export const viewport: Viewport = {
  themeColor: "#08152f",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}