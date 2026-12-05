import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = {
  generate: "Tu es un assistant de rédaction professionnel. Rédige un texte clair, structuré et directement exploitable à partir du brief. N’invente pas de faits personnels, de chiffres ou de références absentes du brief.",
  correct: "Corrige l’orthographe, la grammaire, la conjugaison, la ponctuation et la syntaxe. Préserve strictement le sens, les faits, les noms et le ton du texte. Retourne uniquement le texte corrigé.",
  summarize: "Résume fidèlement le texte en français. Conserve les informations essentielles, les chiffres, les dates et les conclusions. N’ajoute aucune information.",
  reformulate: "Reformule le texte dans un français naturel, professionnel et fluide. Préserve le sens, les faits et les noms propres. Retourne uniquement la reformulation."
} as const;

type Action = keyof typeof ACTIONS;
const MAX_BODY_BYTES = 48_000;
const MAX_TEXT_LENGTH = 12_000;

async function readLimitedBody(request: Request, limit: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      return jsonError("Format de requête non accepté.", 415);
    }

    let rawBody: string;
    try {
      rawBody = await readLimitedBody(request, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
        return jsonError("La requête est trop volumineuse.", 413);
      }
      throw error;
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonError("Le format JSON de la requête est invalide.", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Le contenu de la requête est invalide.", 400);
    }

    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
    if (!token) return jsonError("Connexion requise.", 401);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      return jsonError("Configuration de l’authentification indisponible.", 503);
    }

    const supabase = createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) {
      return jsonError("Session invalide. Reconnectez-vous.", 401);
    }

    const { data: billingAccess, error: billingError } = await supabase.rpc("billing_plan_at_least", { p_min_plan: "classique" });
    if (billingError) return jsonError("La vérification de votre abonnement est momentanément indisponible.", 503);
    if (billingAccess !== true) return jsonError("Votre essai gratuit est terminé. Choisissez un abonnement pour continuer.", 402);

    const payload = body as Record<string, unknown>;
    const action = payload.action;
    const text = typeof payload.text === "string" ? payload.text.trim() : "";

    if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(ACTIONS, action)) {
      return jsonError("Action IA non reconnue.", 400);
    }
    if (!text) {
      return jsonError("Ajoutez un texte ou un brief avant de lancer l’assistant.", 400);
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return jsonError("Le texte est trop long. Limite actuelle : 12 000 caractères par demande.", 413);
    }

    const { data: withinLimit, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) {
      return jsonError("La protection de quota IA est momentanément indisponible. Réessayez plus tard.", 503);
    }
    if (withinLimit !== true) {
      return jsonError("Limite atteinte : 10 demandes IA par période de 10 minutes. Réessayez plus tard.", 429);
    }

    const response = await fetch("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: "mistral@latest",
        messages: [
          { role: "system", content: ACTIONS[action as Action] + " Réponds dans la langue du texte, sauf demande explicite contraire." },
          { role: "user", content: text }
        ],
        temperature: action === "correct" || action === "summarize" ? 0.2 : 0.55,
        max_tokens: 1800
      })
    });

    if (response.status === 429) {
      return jsonError("Le quota gratuit de l’IA est momentanément atteint. Attendez environ une minute puis réessayez.", 429);
    }
    if (!response.ok) {
      return jsonError("Le service IA est temporairement indisponible. Réessayez dans quelques instants.", 502);
    }

    let result: unknown;
    try {
      result = await response.json();
    } catch {
      return jsonError("Le service IA a retourné une réponse illisible.", 502);
    }
    const output = (result as { choices?: Array<{ message?: { content?: unknown } }> })
      ?.choices?.[0]?.message?.content;

    if (typeof output !== "string" || !output.trim()) {
      return jsonError("Le service IA n’a retourné aucun texte exploitable.", 502);
    }
    if (output.length > 30_000) {
      return jsonError("La réponse IA est trop volumineuse pour être affichée.", 502);
    }

    return NextResponse.json(
      { result: output.trim() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Le service IA met trop de temps à répondre. Réessayez."
      : "Une erreur est survenue pendant le traitement IA.";
    return jsonError(message, 500);
  }
}
