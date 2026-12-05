import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const productionOrigin = "https://myteck-docs.cherel-ongouda.workers.dev";
const corsHeaders = {
  "Access-Control-Allow-Origin": productionOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function randomPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return "Mt!" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("") + "9a";
}

function slug(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 24) || "vendeur";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || productionOrigin;
  const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (origin !== productionOrigin && !localOrigin) return response({ error: "Origine non autorisée." }, 403);
  corsHeaders["Access-Control-Allow-Origin"] = origin;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Méthode non autorisée." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return response({ error: "Connexion requise." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return response({ error: "Configuration serveur incomplète." }, 503);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Session invalide." }, 401);

  let payload: { action?: string; company_id?: string; name?: string; phone?: string; user_id?: string };
  try { payload = await req.json(); } catch { return response({ error: "Requête invalide." }, 400); }
  const companyId = payload.company_id || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) {
    return response({ error: "Entreprise invalide." }, 400);
  }

  const { data: membership, error: membershipError } = await admin.from("company_memberships")
    .select("role,active").eq("company_id", companyId).eq("user_id", authData.user.id).maybeSingle();
  if (membershipError || !membership || !membership.active || membership.role !== "owner") {
    return response({ error: "Seul le propriétaire actif peut gérer les vendeurs." }, 403);
  }

  const { data: subscription, error: subscriptionError } = await admin.from("user_subscriptions")
    .select("plan_code,status,trial_ends_at,current_period_end,is_comped")
    .eq("user_id", authData.user.id).maybeSingle();
  const now = Date.now();
  const hasPremiumPlus = Boolean(subscription?.is_comped) ||
    (subscription?.plan_code === "premium_plus" &&
      ((subscription.status === "trialing" && subscription.trial_ends_at && new Date(subscription.trial_ends_at).getTime() > now) ||
       (subscription.status === "active" && subscription.current_period_end && new Date(subscription.current_period_end).getTime() > now)));
  if (subscriptionError || !hasPremiumPlus) {
    return response({ error: "La gestion des comptes vendeurs et des rôles est réservée à l’offre Premium Plus active." }, 403);
  }

  if (payload.action === "list") {
    const { data, error } = await admin.from("company_memberships")
      .select("id,role,active,display_name,phone,login_email,created_at,deleted_at")
      .eq("company_id", companyId).order("created_at", { ascending: true });
    if (error) return response({ error: "Impossible de charger la liste des membres." }, 500);
    return response({ members: (data || []).map((m) => ({
      id: m.id, name: m.display_name || (m.role === "owner" ? "Propriétaire" : m.role === "director" ? "Directeur" : "Vendeur"),
      role: m.role, active: m.active, phone: m.phone, login_email: m.login_email,
      created_at: m.created_at, deleted_at: m.deleted_at,
    })) });
  }

  if (payload.action === "create") {
    const name = (payload.name || "").trim();
    const phone = (payload.phone || "").trim();
    if (name.length < 2 || name.length > 80) return response({ error: "Le nom doit contenir entre 2 et 80 caractères." }, 400);
    if (!/^[+0-9() .-]{6,24}$/.test(phone)) return response({ error: "Numéro de téléphone invalide." }, 400);

    const email = `${slug(name)}.${crypto.randomUUID().slice(0, 8)}@myteck.invalid`;
    const password = randomPassword();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name: name, phone, account_type: "company_seller" },
    });
    if (createError || !created.user) return response({ error: createError?.message || "Création du compte impossible." }, 400);

    const { error: metadataError } = await admin.auth.admin.updateUserById(created.user.id, {
      app_metadata: { account_type: "company_seller", company_id: companyId },
    });
    if (metadataError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return response({ error: "Le compte a été créé mais sa configuration de sécurité a échoué." }, 500);
    }

    const { error: insertError } = await admin.from("company_memberships").insert({
      company_id: companyId, user_id: created.user.id, role: "seller", active: true,
      display_name: name, phone, login_email: email,
    });
    if (insertError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return response({ error: "Le compte a été créé mais son rattachement à la boutique a échoué. Réessayez." }, 500);
    }
    return response({ member: { name, role: "seller", active: true, phone, login_email: email }, credentials: { email, password } }, 201);
  }

  if (payload.action === "remove") {
    const membershipId = payload.user_id || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(membershipId)) {
      return response({ error: "Vendeur invalide." }, 400);
    }
    const { data: seller, error: sellerError } = await admin.from("company_memberships")
      .select("user_id,role,active").eq("company_id", companyId).eq("id", membershipId).maybeSingle();
    const userId = seller?.user_id || "";
    if (sellerError || !seller || seller.role !== "seller" || !seller.active) return response({ error: "Vendeur actif introuvable." }, 404);

    const { error: deactivateError } = await admin.from("company_memberships")
      .update({ active: false, deleted_at: new Date().toISOString() })
      .eq("company_id", companyId).eq("user_id", userId).eq("active", true);
    if (deactivateError) return response({ error: "La révocation de l’accès a échoué. Réessayez." }, 500);

    // La RLS bloque déjà toute requête dès que l’adhésion est inactive.
    // Le bannissement complète la révocation sans supprimer l’auteur des ventes historiques.
    const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
    return response({
      success: true,
      message: "Accès vendeur révoqué. Les ventes et factures historiques sont conservées.",
      warning: banError ? "L’accès à la boutique est bloqué; le verrouillage global du compte n’a pas pu être appliqué." : undefined
    });
  }

  if (payload.action === "reset") {
    const membershipId = payload.user_id || "";
    const { data: seller, error: sellerError } = await admin.from("company_memberships")
      .select("user_id,role,active,login_email").eq("company_id", companyId).eq("id", membershipId).maybeSingle();
    const userId = seller?.user_id || "";
    if (sellerError || !seller || seller.role !== "seller" || !seller.active || !seller.login_email) {
      return response({ error: "Vendeur actif introuvable." }, 404);
    }
    const password = randomPassword();
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) return response({ error: "Impossible de renouveler le mot de passe." }, 500);
    return response({ credentials: { email: seller.login_email, password } });
  }

  return response({ error: "Action inconnue." }, 400);
});
