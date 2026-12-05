import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

export const FAPSHI_SANDBOX_URL = "https://sandbox.fapshi.com";
export const FAPSHI_LIVE_URL = "https://live.fapshi.com";

export function getSupabaseServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return null;
  return { url, publishableKey, serviceRoleKey };
}

export function getFapshiConfig() {
  const apiUser = process.env.FAPSHI_API_USER;
  const apiKey = process.env.FAPSHI_API_KEY;
  const webhookSecret = process.env.FAPSHI_WEBHOOK_SECRET;
  const environment = process.env.FAPSHI_ENV === "live" ? "live" : "sandbox";
  if (!apiUser || !apiKey) return null;
  return {
    apiUser,
    apiKey,
    webhookSecret,
    environment,
    baseUrl: environment === "live" ? FAPSHI_LIVE_URL : FAPSHI_SANDBOX_URL
  };
}

export function createAdminSupabase(): SupabaseClient<any> | null {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  return createClient<any>(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export async function authenticateBillingRequest(request: Request): Promise<{
  user: User;
  admin: SupabaseClient<any>;
} | null> {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return null;

  const verifier = createClient<any>(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user) return null;

  const admin = createClient<any>(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return { user: data.user, admin };
}

export async function fapshiRequest(path: string, init: RequestInit = {}) {
  const config = getFapshiConfig();
  if (!config) throw new Error("FAPSHI_NOT_CONFIGURED");
  const response = await fetch(config.baseUrl + path, {
    ...init,
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(20000),
    headers: {
      ...(init.headers || {}),
      apiuser: config.apiUser,
      apikey: config.apiKey
    }
  });
  const text = await response.text();
  let body: unknown = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { message: "Réponse Fapshi illisible." }; }
  if (!response.ok) {
    const message = body && typeof body === "object" && "message" in body
      ? String((body as { message: unknown }).message)
      : "Fapshi a refusé la demande.";
    throw new Error("FAPSHI_" + response.status + ": " + message);
  }
  return body as Record<string, unknown>;
}

export function jsonNoStore(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "Pragma": "no-cache" }
  });
}
