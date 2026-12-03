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

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return NextResponse.json({ error: "Configuration de l’authentification indisponible." }, { status: 503 });

    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Session invalide. Reconnectez-vous." }, { status: 401 });

    const body = await request.json();
    const action = body?.action as Action;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (typeof action !== "string" || !(action in ACTIONS)) return NextResponse.json({ error: "Action IA non reconnue." }, { status: 400 });
    if (!text) return NextResponse.json({ error: "Ajoutez un texte ou un brief avant de lancer l’assistant." }, { status: 400 });
    if (text.length > 12000) return NextResponse.json({ error: "Le texte est trop long. Limite actuelle : 12 000 caractères par demande." }, { status: 413 });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    let response: Response;
    try {
      response = await fetch("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        signal: controller.signal,
        body: JSON.stringify({
          model: "mistral@latest",
          messages: [
            { role: "system", content: ACTIONS[action] + " Réponds dans la langue du texte, sauf demande explicite contraire." },
            { role: "user", content: text }
          ],
          temperature: action === "correct" || action === "summarize" ? 0.2 : 0.55,
          max_tokens: 1800
        })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (response.status === 429) {
      return NextResponse.json({ error: "Le quota gratuit de l’IA est momentanément atteint. Attendez environ une minute puis réessayez." }, { status: 429 });
    }
    if (!response.ok) {
      return NextResponse.json({ error: "Le service IA est temporairement indisponible. Réessayez dans quelques instants." }, { status: 502 });
    }
    const result = await response.json();
    const output = result?.choices?.[0]?.message?.content;
    if (typeof output !== "string" || !output.trim()) {
      return NextResponse.json({ error: "Le service IA n’a retourné aucun texte exploitable." }, { status: 502 });
    }
    return NextResponse.json({ result: output.trim() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError"
      ? "Le service IA met trop de temps à répondre. Réessayez."
      : "Une erreur est survenue pendant le traitement IA.";
    return NextResponse.json({ error: message }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
