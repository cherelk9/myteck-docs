import { authenticateBillingRequest, fapshiRequest, jsonNoStore } from "@/lib/billing/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: Request) {
  const context = await authenticateBillingRequest(request);
  if (!context) return jsonNoStore({ error: "Connexion requise ou configuration serveur incomplète." }, 401);

  const { user, admin } = context;
  const paymentId = new URL(request.url).searchParams.get("paymentId") || "";
  if (!isUuid(paymentId)) return jsonNoStore({ error: "Identifiant de paiement invalide." }, 400);

  const { data: payment, error } = await admin.from("payments")
    .select("id,user_id,provider,amount,status,provider_reference,metadata,updated_at")
    .eq("id", paymentId).eq("user_id", user.id).maybeSingle();
  if (error || !payment || payment.provider !== "fapshi" || payment.metadata?.purpose !== "subscription") {
    return jsonNoStore({ error: "Paiement introuvable ou accès refusé." }, 404);
  }
  if (payment.status === "successful") return jsonNoStore({ status: "SUCCESSFUL", activated: true });
  if (payment.status === "failed") return jsonNoStore({ status: "FAILED", activated: false });
  if (payment.status === "cancelled") return jsonNoStore({ status: "EXPIRED", activated: false });
  if (payment.status === "processing" && Date.now() - new Date(payment.updated_at).getTime() < 15000) {
    return jsonNoStore({ status: "PENDING", activated: false, retryAfterSeconds: 15 });
  }
  if (!payment.provider_reference) return jsonNoStore({ status: "PENDING", activated: false });

  try {
    const provider = await fapshiRequest("/payment-status/" + encodeURIComponent(payment.provider_reference));
    const providerStatus = String(provider.status || "");
    const amount = Number(provider.amount);
    const externalId = String(provider.externalId || "");
    const providerUserId = String(provider.userId || "");

    if (externalId !== payment.id || providerUserId !== user.id || amount !== Number(payment.amount)) {
      return jsonNoStore({ error: "Les informations retournées par Fapshi ne correspondent pas à cette transaction." }, 409);
    }

    const { data: applied, error: applyError } = await admin.rpc("apply_fapshi_subscription_payment", {
      p_trans_id: payment.provider_reference,
      p_external_id: payment.id,
      p_amount: Number(payment.amount),
      p_status: providerStatus,
      p_payload: provider
    });
    if (applyError) return jsonNoStore({ error: "Le statut a été vérifié, mais l’activation de l’abonnement doit être réessayée." }, 503);

    return jsonNoStore({
      status: providerStatus,
      activated: providerStatus === "SUCCESSFUL",
      result: applied
    });
  } catch {
    return jsonNoStore({ error: "Impossible de vérifier le paiement auprès de Fapshi pour le moment." }, 502);
  }
}
