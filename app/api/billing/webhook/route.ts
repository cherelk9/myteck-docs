import { timingSafeEqual } from "node:crypto";
import { createAdminSupabase, fapshiRequest, getFapshiConfig, jsonNoStore } from "@/lib/billing/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FapshiWebhook = {
  transId?: unknown;
  status?: unknown;
  transType?: unknown;
  amount?: unknown;
  externalId?: unknown;
  userId?: unknown;
};

export async function POST(request: Request) {
  const config = getFapshiConfig();
  if (!config?.webhookSecret) return jsonNoStore({ error: "Secret webhook Fapshi non configuré." }, 503);

  const receivedSecret = request.headers.get("x-wh-secret") || "";
  const receivedBytes = Buffer.from(receivedSecret);
  const expectedBytes = Buffer.from(config.webhookSecret);
  if (receivedBytes.length !== expectedBytes.length || !timingSafeEqual(receivedBytes, expectedBytes)) {
    return jsonNoStore({ error: "Webhook non authentifié." }, 401);
  }

  let body: FapshiWebhook;
  try { body = await request.json(); } catch { return jsonNoStore({ error: "Payload webhook invalide." }, 400); }

  const transId = typeof body.transId === "string" ? body.transId : "";
  const externalId = typeof body.externalId === "string" ? body.externalId : "";
  if (!transId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(externalId)) {
    return jsonNoStore({ error: "Référence de transaction invalide." }, 400);
  }
  if (body.transType && body.transType !== "Collection") return jsonNoStore({ received: true, ignored: true });

  const admin = createAdminSupabase();
  if (!admin) return jsonNoStore({ error: "Configuration Supabase serveur incomplète." }, 503);

  const { data: payment, error } = await admin.from("payments")
    .select("id,user_id,amount,provider,provider_reference,metadata")
    .eq("id", externalId).maybeSingle();
  if (error || !payment || payment.provider !== "fapshi" || payment.metadata?.purpose !== "subscription") {
    return jsonNoStore({ error: "Transaction Myteck introuvable." }, 404);
  }

  try {
    const provider = await fapshiRequest("/payment-status/" + encodeURIComponent(transId));
    const status = String(provider.status || "");
    if (String(provider.externalId || "") !== payment.id ||
        String(provider.userId || "") !== payment.user_id ||
        Number(provider.amount) !== Number(payment.amount) ||
        Number(body.amount) !== Number(payment.amount)) {
      return jsonNoStore({ error: "Les données du fournisseur ne correspondent pas à la transaction Myteck." }, 409);
    }

    const { error: applyError } = await admin.rpc("apply_fapshi_subscription_payment", {
      p_trans_id: transId,
      p_external_id: payment.id,
      p_amount: Number(payment.amount),
      p_status: status,
      p_payload: provider
    });
    if (applyError) return jsonNoStore({ error: "Traitement du paiement à réessayer." }, 503);
    return jsonNoStore({ received: true });
  } catch {
    return jsonNoStore({ error: "Vérification Fapshi momentanément indisponible." }, 502);
  }
}
