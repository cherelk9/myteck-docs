"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

function isPublicPath(path: string) {
  return path === "/abonnement" ||
    path === "/services" || path.startsWith("/services/") ||
    path.startsWith("/auth/") ||
    path.startsWith("/api/") ||
    path === "/robots.txt" || path === "/sitemap.xml" ||
    path === "/manifest.webmanifest";
}

export default function BillingGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isPublicPath(pathname)) return;
    const db = getSupabase();
    if (!db) return;
    let alive = true;
    let checking = false;

    const check = async () => {
      if (!alive || checking || isPublicPath(pathname)) return;
      checking = true;
      try {
        const { data } = await db.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const response = await fetch("/api/billing/me", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store"
        });
        if (!response.ok) return; // Fail open while server secrets/migration are being configured; database RLS remains authoritative.
        const billing = await response.json() as { access?: boolean };
        if (alive && billing.access === false) router.replace("/abonnement");
      } catch {
        // Temporary billing API outages must not destroy an authenticated session.
      } finally {
        checking = false;
      }
    };

    void check();
    const { data: listener } = db.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void check(); }, 0);
    });
    const onFocus = () => { void check(); };
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [pathname, router]);

  return <>{children}</>;
}
