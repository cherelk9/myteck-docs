"use client";

import { useEffect, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import Link from "next/link";

const validOtpTypes: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export default function ConfirmAccountPage() {
  const [message, setMessage] = useState("Vérification de votre adresse e-mail…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setMessage("Le service d’authentification est momentanément indisponible.");
      setFailed(true);
      return;
    }

    let active = true;
    let navigating = false;
    const goToApp = () => {
      if (!active || navigating) return;
      navigating = true;
      setMessage("Adresse confirmée. Ouverture de Myteck Docs…");
      window.location.replace("/");
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && ["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED"].includes(event)) goToApp();
    });

    const verify = async () => {
      try {
        const url = new URL(window.location.href);
        const query = url.searchParams;
        const description = query.get("error_description") || query.get("error");
        if (description) throw new Error(description.replace(/\+/g, " "));

        const tokenHash = query.get("token_hash");
        const type = query.get("type");
        if (tokenHash && type && validOtpTypes.includes(type as EmailOtpType)) {
          const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
          if (error) throw error;
          goToApp();
          return;
        }

        const code = query.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          goToApp();
          return;
        }

        // Supabase's client-side implicit flow processes access tokens from the URL hash.
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (data.session) {
          goToApp();
          return;
        }

        const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
        const hashError = hash.get("error_description") || hash.get("error");
        if (hashError) throw new Error(hashError.replace(/\+/g, " "));
        throw new Error("Le lien de confirmation est invalide ou a expiré. Retournez à la connexion et demandez un nouveau lien.");
      } catch (error) {
        if (!active) return;
        setMessage(error instanceof Error ? error.message : "Impossible de confirmer cette adresse e-mail.");
        setFailed(true);
      }
    };

    void verify();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <main className="auth-wrap">
      <section className="auth-form">
        <div className="form-card">
          <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
          <div className="eyebrow">Sécurité du compte</div>
          <h2>Confirmation de votre compte</h2>
          <p>{message}</p>
          {failed && <Link className="primary" href="/" style={{ textDecoration: "none", justifyContent: "center" }}>Retour à la connexion <ArrowRight size={16} /></Link>}
          {!failed && <div className="switch-auth"><LoaderCircle className="spin" size={18} /> <ShieldCheck size={18} /> Connexion sécurisée à Myteck Docs</div>}
        </div>
      </section>
    </main>
  );
}
