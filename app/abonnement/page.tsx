"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock3, Crown, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { BILLING_CATALOG, type BillingInterval, type PlanCode } from "@/lib/billing/plans";

type BillingState = {
  access: boolean;
  isComped: boolean;
  status: string;
  planCode: PlanCode;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  email: string;
};

const money = (amount: number) => new Intl.NumberFormat("fr-FR").format(amount) + " FCFA";
const date = (value: string | null) => value ? new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—";

export default function AbonnementPage() {
  const db = getSupabase();
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [interval, setInterval] = useState<BillingInterval>("month");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<PlanCode | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingPaymentId, setPendingPaymentId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [lastCheckAt, setLastCheckAt] = useState(0);

  const refresh = useCallback(async () => {
    if (!db) { setLoading(false); return; }
    const { data } = await db.auth.getSession();
    const token = data.session?.access_token;
    if (!token) { setLoading(false); return; }
    const response = await fetch("/api/billing/me", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store"
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Impossible de lire votre abonnement.");
    setBilling(payload as BillingState);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    let alive = true;
    async function init() {
      try {
        if (!db) { setError("Connexion à la base de données indisponible."); return; }
        const { data } = await db.auth.getSession();
        const token = data.session?.access_token;
        if (!token) { setError("Connectez-vous pour gérer votre abonnement."); return; }

        const params = new URLSearchParams(window.location.search);
        const paymentId = params.get("paymentId");
        if (params.get("payment") === "return" && paymentId) {
          setMessage("Vérification du paiement en cours…");
          const status = await fetch("/api/billing/status?paymentId=" + encodeURIComponent(paymentId), {
            headers: { Authorization: "Bearer " + token },
            cache: "no-store"
          });
          const result = await status.json();
          setLastCheckAt(Date.now());
          if (status.ok && result.status === "SUCCESSFUL") {
            setMessage("Paiement confirmé. Votre abonnement est activé.");
            window.history.replaceState({}, "", "/abonnement");
          } else if (status.ok && (result.status === "FAILED" || result.status === "EXPIRED")) {
            setMessage(result.status === "EXPIRED" ? "Le lien de paiement a expiré. Lancez un nouveau paiement." : "Le paiement a échoué. Vous pouvez relancer une nouvelle tentative.");
            window.history.replaceState({}, "", "/abonnement");
          } else {
            setPendingPaymentId(paymentId);
            setMessage(status.ok
              ? "Paiement en attente de confirmation. Vous pourrez vérifier à nouveau dans quelques instants."
              : (result.error || "La vérification du paiement a échoué. Vous pourrez réessayer."));
          }
        }

        const response = await fetch("/api/billing/me", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store"
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Impossible de charger votre abonnement.");
        if (alive) setBilling(payload as BillingState);
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void init();
    return () => { alive = false; };
  }, [db]);

  const selectedInterval = BILLING_CATALOG.intervals[interval];
  const plans = useMemo(() => BILLING_CATALOG.plans, []);

  async function checkout(planCode: PlanCode) {
    if (!db) return;
    setBusy(planCode); setError(""); setMessage("");
    try {
      const { data } = await db.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Votre session a expiré. Reconnectez-vous.");
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ planCode, billingInterval: interval })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de créer le paiement.");
      if (result.free) { setMessage(result.message); await refresh(); return; }
      if (typeof result.checkoutUrl !== "string" || !result.checkoutUrl.startsWith("https://")) {
        throw new Error("Lien de paiement invalide.");
      }
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Le paiement n’a pas pu être lancé.");
    } finally {
      setBusy(null);
    }
  }

  const currentPlan = plans.find((plan) => plan.code === billing?.planCode);

  async function verifyPendingPayment() {
    if (!db || !pendingPaymentId) return;
    if (Date.now() - lastCheckAt < 15000) {
      setError("Patientez quelques secondes avant une nouvelle vérification.");
      return;
    }
    setVerifying(true); setError("");
    setLastCheckAt(Date.now());
    try {
      const { data } = await db.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Votre session a expiré. Reconnectez-vous.");
      const response = await fetch("/api/billing/status?paymentId=" + encodeURIComponent(pendingPaymentId), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "La vérification du paiement a échoué.");
      if (result.status === "SUCCESSFUL") {
        setMessage("Paiement confirmé. Votre abonnement est activé.");
        setPendingPaymentId(null);
        window.history.replaceState({}, "", "/abonnement");
        await refresh();
      } else if (result.status === "FAILED" || result.status === "EXPIRED") {
        setMessage(result.status === "EXPIRED" ? "Le lien de paiement a expiré. Lancez un nouveau paiement." : "Le paiement a échoué. Vous pouvez relancer une nouvelle tentative.");
        setPendingPaymentId(null);
        window.history.replaceState({}, "", "/abonnement");
      } else {
        setMessage("Le fournisseur n’a pas encore confirmé le paiement. Réessayez dans quelques instants.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de vérifier le paiement.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#f4f7fb", color: "#17233b", padding: "28px 16px 60px" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#52627a", textDecoration: "none", fontWeight: 700, fontSize: 13 }}>
          <ArrowLeft size={16}/> Retour à Myteck Docs
        </Link>

        <header style={{ margin: "26px 0 22px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9, color: "#3978ff", fontSize: 11, fontWeight: 800, letterSpacing: 1.4 }}>
            <Sparkles size={16}/> ABONNEMENTS MYTECK DOCS
          </div>
          <h1 style={{ margin: "10px 0 8px", fontSize: "clamp(28px,4vw,42px)", lineHeight: 1.12, color: "#12213d" }}>Choisissez votre accès</h1>
          <p style={{ margin: 0, color: "#77859a", fontSize: 14 }}>Trois jours d’essai Premium Plus sont offerts à chaque nouveau compte. Aucun prélèvement automatique n’est effectué.</p>
        </header>

        {message && <div role="status" style={{ padding: 14, borderRadius: 13, background: "#eaf8f1", color: "#176b48", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><span>{message}</span>{pendingPaymentId && <button disabled={verifying} onClick={() => void verifyPendingPayment()} style={{ border: 0, borderRadius: 9, padding: "9px 12px", background: "#176b48", color: "#fff", fontWeight: 750 }}>{verifying ? "Vérification…" : "Vérifier le paiement"}</button>}</div>}
        {error && <div role="alert" style={{ padding: 14, borderRadius: 13, background: "#fff0f0", color: "#a52e3a", marginBottom: 16 }}>{error}</div>}

        {loading ? <div style={{ padding: 40, textAlign: "center", color: "#738198" }}><LoaderCircle className="animate-spin" style={{ display: "inline-block" }}/> Chargement de votre abonnement…</div> : (
          <>
            {billing?.isComped ? (
              <section style={{ background: "#fff", border: "1px solid #dce7f5", borderRadius: 20, padding: 22, marginBottom: 22 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#1b8b61", fontWeight: 800 }}><ShieldCheck/> Accès administrateur permanent</div>
                <p style={{ margin: "10px 0 0", color: "#66758c" }}>Ce compte dispose gratuitement de toutes les fonctionnalités Premium Plus, sans paiement ni expiration.</p>
              </section>
            ) : billing && (
              <section style={{ background: "#fff", border: "1px solid #e4eaf2", borderRadius: 20, padding: 20, marginBottom: 22 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 800, color: "#152846" }}>
                  <Clock3 size={18}/> Votre situation actuelle
                </div>
                <p style={{ color: "#65748a", margin: "9px 0 0", fontSize: 13 }}>
                  {billing.status === "trialing" && billing.access
                    ? "Essai Premium Plus actif jusqu’au " + date(billing.trialEndsAt)
                    : billing.status === "active" && billing.access
                      ? (currentPlan?.name || "Abonnement actif") + " · accès jusqu’au " + date(billing.currentPeriodEnd)
                      : "Votre accès est arrivé à expiration. Choisissez une formule pour continuer."}
                </p>
              </section>
            )}

            <section style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, color: "#172743" }}>Durée de l’abonnement</h2>
                <p style={{ margin: "5px 0 0", color: "#8190a4", fontSize: 12 }}>Le tarif est calculé selon la formule et la durée choisies.</p>
              </div>
              <select value={interval} onChange={(event) => setInterval(event.target.value as BillingInterval)} style={{ minHeight: 44, border: "1px solid #dbe3ef", borderRadius: 12, background: "#fff", padding: "0 13px", color: "#1b2d4b", fontWeight: 700 }}>
                {Object.entries(BILLING_CATALOG.intervals).map(([key, value]) => <option key={key} value={key}>{value.label}{key === "quarter" ? " (90 jours)" : key === "year" ? " (365 jours)" : ""}</option>)}
              </select>
            </section>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(235px,1fr))", gap: 14 }}>
              {plans.map((plan) => {
                const price = plan.prices[interval];
                const featured = plan.code === "premium_plus";
                return (
                  <article key={plan.code} style={{ background: "#fff", border: featured ? "2px solid #3978ff" : "1px solid #e4eaf2", borderRadius: 20, padding: 20, boxShadow: featured ? "0 12px 30px #3978ff16" : "0 8px 24px #18345a08", display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <h3 style={{ margin: 0, fontSize: 18, color: "#162744" }}>{plan.name}</h3>
                      {featured && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#3978ff", fontSize: 10, fontWeight: 800 }}><Crown size={13}/> COMPLET</span>}
                    </div>
                    <p style={{ color: "#8491a4", fontSize: 12, minHeight: 34 }}>{plan.tagline}</p>
                    <div style={{ fontSize: 27, fontWeight: 850, color: "#14294d" }}>{money(price)}<small style={{ fontSize: 11, fontWeight: 600, color: "#8592a6" }}> / {selectedInterval.label.toLowerCase()}</small></div>
                    <div style={{ height: 1, background: "#edf1f6", margin: "17px 0" }}/>
                    <ul style={{ listStyle: "none", padding: 0, margin: "0 0 20px", display: "grid", gap: 11, flex: 1 }}>
                      {plan.features.map((feature) => <li key={feature} style={{ display: "flex", alignItems: "flex-start", gap: 8, color: "#5d6d83", fontSize: 12, lineHeight: 1.5 }}><CheckCircle2 size={15} style={{ color: "#21966a", flex: "0 0 auto", marginTop: 1 }}/>{feature}</li>)}
                    </ul>
                    {!billing?.isComped && <button disabled={busy !== null} onClick={() => void checkout(plan.code as PlanCode)} style={{ width: "100%", minHeight: 46, border: 0, borderRadius: 12, background: featured ? "#2868e8" : "#edf3fc", color: featured ? "#fff" : "#2455a1", fontWeight: 800, cursor: busy ? "wait" : "pointer" }}>
                      {busy === plan.code ? "Préparation…" : billing?.access && billing.planCode === plan.code ? "Renouveler cette formule" : "Choisir " + plan.name}
                    </button>}
                  </article>
                );
              })}
            </div>
            <p style={{ marginTop: 18, color: "#8491a4", fontSize: 11, lineHeight: 1.7 }}>Paiement sécurisé par Fapshi via MTN Mobile Money et Orange Money. La formule est activée uniquement après confirmation du paiement par le fournisseur. Les renouvellements sont manuels.</p>
          </>
        )}
      </div>
    </main>
  );
}
