import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { makeInvoicePdf } from "@/lib/invoice-pdf.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, context: { params: Promise<{ quoteId: string }> }) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return jsonError("Connexion requise.", 401);

  const { quoteId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(quoteId)) {
    return jsonError("Identifiant de devis invalide.", 400);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return jsonError("Configuration de la base de données indisponible.", 503);

  const db = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return jsonError("Session invalide.", 401);

  const { data: quote, error: quoteError } = await db.from("invoices")
    .select("id,invoice_number,issue_date,total,currency,status,company_id,user_id,notes,document_type")
    .eq("id", quoteId).eq("document_type", "quote").single();
  if (quoteError || !quote || !quote.company_id) return jsonError("Devis introuvable ou accès refusé.", 404);

  const [{ data: company }, { data: items, error: itemsError }, { data: creator }] = await Promise.all([
    db.from("companies").select("name").eq("id", quote.company_id).single(),
    db.from("invoice_items").select("description,quantity,unit_price,line_total").eq("invoice_id", quote.id).order("created_at"),
    db.from("profiles").select("full_name").eq("id", quote.user_id).maybeSingle()
  ]);
  if (itemsError || !items) return jsonError("Impossible de lire le détail du devis.", 500);

  const lines = [
    "DEVIS " + quote.invoice_number,
    "Entreprise : " + (company?.name ?? "Entreprise"),
    "Date : " + quote.issue_date,
    "Préparé par : " + (creator?.full_name || "Utilisateur MyTeck Docs"),
    quote.notes || "",
    "----------------------------------------------",
    ...items.map((item, index) => (index + 1) + ". " + item.description + " | " + item.quantity + " x " + item.unit_price + " = " + item.line_total + " FCFA"),
    "----------------------------------------------",
    "TOTAL ESTIMATIF : " + quote.total + " " + quote.currency,
    "Validité et conditions à confirmer avec le client.",
    "Document généré par MyTeck Docs"
  ];
  const pdf = makeInvoicePdf(lines);
  const fileId = randomUUID();
  const fileName = "Devis-" + quote.invoice_number + ".pdf";
  const storagePath = auth.user.id + "/" + fileId + ".pdf";

  const { error: uploadError } = await db.storage.from("user-documents").upload(storagePath, pdf, {
    contentType: "application/pdf", upsert: false
  });
  if (uploadError) return jsonError("Le devis a été généré, mais son archivage sécurisé a échoué. Réessayez.", 503);

  const { data: generatedFile, error: fileError } = await db.from("generated_files").insert({
    user_id: auth.user.id, company_id: quote.company_id, invoice_id: quote.id,
    file_name: fileName, storage_bucket: "user-documents", storage_path: storagePath,
    mime_type: "application/pdf", size_bytes: pdf.byteLength
  }).select("id").single();
  if (fileError || !generatedFile) {
    await db.storage.from("user-documents").remove([storagePath]);
    return jsonError("Le devis a été généré, mais son archivage dans les téléchargements a échoué.", 503);
  }

  const responseBody = new Uint8Array(pdf.byteLength);
  responseBody.set(pdf);
  return new Response(responseBody, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName.replace(/["\\\\]/g, "_")}"`,
      "Content-Length": String(pdf.byteLength),
      "Cache-Control": "private, no-store",
      "X-Generated-File-Id": generatedFile.id,
      "X-Generated-File-Name": fileName
    }
  });
}
