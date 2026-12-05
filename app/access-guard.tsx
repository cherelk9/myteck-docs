"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function AccessGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [restricted, setRestricted] = useState(false);

  useEffect(() => {
    const db = getSupabase();
    if (!db) return;
    let alive = true;
    let checking = false;

    const checkAccess = async () => {
      if (checking || !alive) return;
      checking = true;
      try {
        const { data: sessionData } = await db.auth.getSession();
        const user = sessionData.session?.user;
        if (!user || user.app_metadata?.account_type !== "company_seller") {
          if (alive) setRestricted(false);
          return;
        }

        const { data: membership, error } = await db.from("company_memberships")
          .select("role,active").eq("user_id", user.id).eq("active", true).limit(1).maybeSingle();
        if (!alive) return;

        // Fail closed: a seller must not fall through to an owner route if the
        // membership lookup fails or the shop access has been revoked.
        if (error || !membership || membership.role !== "seller") {
          setRestricted(true);
          await db.auth.signOut();
          if (alive) router.replace("/");
          return;
        }
        if (pathname !== "/ventes" && pathname !== "/abonnement") { setRestricted(true); router.replace("/ventes"); }
        else setRestricted(false);
      } finally {
        checking = false;
      }
    };

    void checkAccess();
    const { data: authListener } = db.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void checkAccess(); }, 0);
    });
    const interval = window.setInterval(() => { void checkAccess(); }, 20000);
    return () => {
      alive = false;
      window.clearInterval(interval);
      authListener.subscription.unsubscribe();
    };
  }, [pathname, router]);

  return restricted ? <main className="auth-form" aria-live="polite">Ouverture de votre espace vendeur…</main> : <>{children}</>;
}
