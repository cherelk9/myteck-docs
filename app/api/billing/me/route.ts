import { authenticateBillingRequest, jsonNoStore } from "@/lib/billing/server";
import { isAdminEmail } from "@/lib/billing/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await authenticateBillingRequest(request);
  if (!context) return jsonNoStore({ error: "Connexion ou configuration de facturation indisponible." }, 401);

  const { user, admin } = context;
  const email = user.email?.toLowerCase() ?? "";
  if (isAdminEmail(email)) {
    return jsonNoStore({
      access: true, isComped: true, status: "active", planCode: "premium_plus",
      trialEndsAt: null, currentPeriodEnd: null, email
    });
  }

  const { data: subscription, error } = await admin
    .from("user_subscriptions")
    .select("plan_code,status,billing_interval,trial_started_at,trial_ends_at,current_period_start,current_period_end,is_comped")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return jsonNoStore({ error: "Impossible de lire votre abonnement. La migration de facturation doit être appliquée." }, 503);

  let effective = subscription;
  // Company seller accounts inherit access from the company owner.
  if (!effective) {
    const { data: memberships } = await admin.from("company_memberships")
      .select("company_id").eq("user_id", user.id).eq("active", true).is("deleted_at", null);
    const companyIds = (memberships ?? []).map((item) => item.company_id);
    if (companyIds.length) {
      const { data: companies } = await admin.from("companies").select("owner_id").in("id", companyIds);
      const ownerIds = [...new Set((companies ?? []).map((item) => item.owner_id))];
      if (ownerIds.length) {
        const { data: ownerSubscriptions } = await admin.from("user_subscriptions")
          .select("plan_code,status,billing_interval,trial_started_at,trial_ends_at,current_period_start,current_period_end,is_comped")
          .in("user_id", ownerIds)
          .order("updated_at", { ascending: false }).limit(1);
        effective = ownerSubscriptions?.[0] ?? null;
      }
    }
  }

  if (!effective) return jsonNoStore({ error: "Abonnement introuvable. Déconnectez-vous puis reconnectez-vous." }, 503);

  const now = Date.now();
  const trialActive = effective.status === "trialing" && !!effective.trial_ends_at && new Date(effective.trial_ends_at).getTime() > now;
  const periodActive = effective.status === "active" && !!effective.current_period_end && new Date(effective.current_period_end).getTime() > now;
  const access = Boolean(effective.is_comped || trialActive || periodActive);

  return jsonNoStore({
    access,
    isComped: Boolean(effective.is_comped),
    status: effective.status,
    planCode: effective.plan_code,
    billingInterval: effective.billing_interval,
    trialStartedAt: effective.trial_started_at,
    trialEndsAt: effective.trial_ends_at,
    currentPeriodStart: effective.current_period_start,
    currentPeriodEnd: effective.current_period_end,
    email
  });
}
