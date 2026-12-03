import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return NextResponse.json({ valid: false, error: "Code de vérification invalide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ valid: false, error: "Service de vérification indisponible." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("verify_company_invoice", { p_token: token });
  if (error) return NextResponse.json({ valid: false, error: "Vérification momentanément indisponible." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!data) return NextResponse.json({ valid: false, error: "Facture introuvable ou code invalide." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
