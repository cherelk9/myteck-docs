import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: true, follow: true },
  alternates: { types: { "application/rss+xml": undefined } }
};

export default function ServicesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
