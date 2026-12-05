import { authenticateBillingRequest, fapshiRequest, getFapshiConfig, jsonNoStore } from "@/lib/billing/server";
import { getDurationDays, getPlanPrice, isAdminEmail, isBillingInterval, isPlanCode } from "@/lib/billing/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const context = await authenticateBillingRequest(request);
  if (!context) return jsonNoStore({ error: "Connexion requise ou configuration serveur incomplète." }, 401);

  const { user, admin } = context;
  if (user.app_metadata?.account_type === "company_seller") {
    return jsonNoStore({ error: "Le propriétaire de l’entreprise doit choisir ou renouveler l’abonnement." }, 403);
  }
  if (isAdminEmail(user.email)) {
    return jsonNoStore({ free: true, access: true, message: "Ce compte bénéficie d’un accès administrateur permanent." });
  }

  let body: { planCode?: unknown; billingInterval?: unknown };
  try { body = await request.json(); } catch { return jsonNoStore({ error: "Requête invalide." }, 400); }
  if (!isPlanCode(body.planCode) || !isBillingInterval(body.billingInterval)) {
    return jsonNoStore({ error: "Choisissez une formule et une durée valides." }, 400);
  }

  if (!getFapshiConfig()) {
    return jsonNoStore({ error: "Les identifiants Fapshi Sandbox ne sont pas encore configurés dans les secrets Cloudflare." }, 503);
  }

  const planCode = body.planCode;
  const billingInterval = body.billingInterval;
  const amount = getPlanPrice(planCode, billingInterval);
  const durationDays = getDurationDays(billingInterval);
  if (!Number.isInteger(amount) || amount < 100) {
    return jsonNoStore({ error: "Le montant de cet abonnement ne respecte pas le minimum Fapshi." }, 400);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://myteck-docs.cherel-ongouda.workers.dev";
  const origin = new URL(appUrl).origin;
  const { data: payment, error: insertError } = await admin.from("payments").insert({
    user_id: user.id,
    provider: "fapshi",
    amount,
    currency: "XAF",
    status: "pending",
    metadata: {
      purpose: "subscription",
      plan_code: planCode,
      billing_interval: billingInterval,
      duration_days: durationDays,
      customer_email: user.email ?? null
    }
  }).select("id").single();

  if (insertError || !payment) {
    return jsonNoStore({ error: "Impossible de créer la transaction. Vérifiez que la migration de facturation est appliquée." }, 503);
  }

  try {
    const providerResponse = await fapshiRequest("/initiate-pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount,
        email: user.email,
        redirectUrl: origin + "/abonnement?payment=return&paymentId=" + payment.id,
        userId: user.id,
        externalId: payment.id,
        message: "Abonnement " + planCode.replace("_", " ") + " - " + billingInterval + " Myteck Docs"
      })
    });

    const checkoutUrl = typeof providerResponse.link === "string" ? providerResponse.link : "";
    const transId = typeof providerResponse.transId === "string" ? providerResponse.transId : "";
    if (!checkoutUrl || !transId || !/^https:\/\//i.test(checkoutUrl)) {
      await admin.from("payments").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", payment.id);
      return jsonNoStore({ error: "Fapshi n’a pas retourné de lien de paiement valide." }, 502);
    }

    const { error: updateError } = await admin.from("payments").update({
      provider_reference: transId,
      checkout_url: checkoutUrl,
      updated_at: new Date().toISOString()
    }).eq("id", payment.id).eq("user_id", user.id);

    if (updateError) {
      await admin.from("payments").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", payment.id);
      return jsonNoStore({ error: "Le lien a été créé mais son enregistrement sécurisé a échoué. Contactez le support avant de relancer le paiement." }, 503);
    }

    return jsonNoStore({ paymentId: payment.id, checkoutUrl, amount, currency: "XAF" }, 201);
  } catch (error) {
    await admin.from("payments").update({
      status: "failed",
      metadata: { purpose: "subscription", plan_code: planCode, billing_interval: billingInterval, duration_days: durationDays, provider_error: error instanceof Error ? error.message.slice(0, 300) : "unknown" },
      updated_at: new Date().toISOString()
    }).eq("id", payment.id);
    const message = error instanceof Error && error.message === "FAPSHI_NOT_CONFIGURED"
      ? "Les identifiants Fapshi Sandbox ne sont pas encore configurés dans les secrets Cloudflare."
      : "Fapshi n’a pas pu créer le paiement. Réessayez dans quelques instants.";
    return jsonNoStore({ error: message }, 502);
  }
}
