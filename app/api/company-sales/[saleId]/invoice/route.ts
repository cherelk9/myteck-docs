import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { makeInvoicePdf } from "@/lib/invoice-pdf.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, context: { params: Promise<{ saleId: string }> }) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return jsonError("Connexion requise.", 401);

  const { saleId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)) {
    return jsonError("Identifiant de vente invalide.", 400);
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

  const { data: sale, error: saleError } = await db.from("company_sales")
    .select("id,sale_number,total,created_at,seller_id,company_id,invoice_id,status,customer_name,customer_phone,payment_method,payment_reference,amount_paid")
    .eq("id", saleId).single();
  if (saleError || !sale) return jsonError("Vente introuvable ou accès refusé.", 404);
  if (sale.status !== "completed") return jsonError("Une vente annulée ne peut pas produire de facture téléchargeable.", 409);
  if (!sale.invoice_id) return jsonError("La facture de cette vente n'est pas encore disponible. Vérifiez que la migration de facturation est appliquée.", 409);

  const [{ data: company }, { data: invoice, error: invoiceError }, { data: items, error: itemsError }, { data: creator }] = await Promise.all([
    db.from("companies").select("name").eq("id", sale.company_id).single(),
    db.from("invoices").select("invoice_number,issue_date,total,currency,verification_token,status").eq("id", sale.invoice_id).single(),
    db.from("company_sale_items").select("description,quantity,unit_price,line_total").eq("sale_id", sale.id).order("created_at"),
    db.from("profiles").select("full_name").eq("id", sale.seller_id).maybeSingle()
  ]);
  if (invoiceError || itemsError || !invoice || !items) return jsonError("Impossible de lire le détail de la facture.", 500);

  const verifyUrl = new URL("/api/invoices/verify", request.url);
  verifyUrl.searchParams.set("token", invoice.verification_token);
  const paymentLabels: Record<string, string> = {
    cash: "Espèces",
    mobile_money: "Mobile Money",
    bank_transfer: "Virement bancaire",
    card: "Carte bancaire",
    other: "Autre"
  };
  const formatNumber = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const formatFcfa = (value: number) => formatNumber(value) + " FCFA";
  const lines = [
    "FACTURE " + invoice.invoice_number,
    "Entreprise : " + (company?.name ?? "Entreprise"),
    "Date : " + new Date(invoice.issue_date + "T12:00:00").toLocaleDateString("fr-FR", { timeZone: "Africa/Douala" }),
    "Heure de vente : " + new Date(sale.created_at).toLocaleString("fr-FR", { timeZone: "Africa/Douala" }),
    "Client : " + (sale.customer_name || "Client non renseigné"),
    "Téléphone : " + (sale.customer_phone || "Non renseigné"),
    "Créé par : " + (creator?.full_name || "Équipe MyTeck"),
    "Mode de paiement : " + (paymentLabels[sale.payment_method] || "Autre"),
    "Référence paiement : " + (sale.payment_reference || "Non renseignée"),
    "Montant encaissé : " + formatFcfa(Number(sale.amount_paid)),
    "Reste à payer : " + formatFcfa(Number(invoice.total) - Number(sale.amount_paid)),
    "----------------------------------------------",
    ...items.map((item, index) => (index + 1) + ". " + item.description + " | " + item.quantity + " x " + formatNumber(Number(item.unit_price)) + " = " + formatFcfa(Number(item.line_total))),
    "----------------------------------------------",
    "TOTAL : " + formatFcfa(Number(invoice.total)),
    "Statut : " + (invoice.status === "paid" ? "Payée" : invoice.status === "partially_paid" ? "Partiellement payée" : "À régler"),
    "Lien de verification : " + verifyUrl.toString(),
    "Document généré par MyTeck Docs"
  ];
  const pdf = makeInvoicePdf(lines);
  const fileId = randomUUID();
  const fileName = "Facture-" + invoice.invoice_number + ".pdf";
  const storagePath = auth.user.id + "/" + fileId + ".pdf";

  const { error: uploadError } = await db.storage.from("user-documents").upload(storagePath, pdf, {
    contentType: "application/pdf",
    upsert: false
  });
  if (uploadError) return jsonError("La facture a été créée, mais son archivage sécurisé a échoué. Réessayez.", 503);

  const { data: generatedFile, error: fileError } = await db.from("generated_files").insert({
    user_id: auth.user.id,
    company_id: sale.company_id,
    invoice_id: sale.invoice_id,
    file_name: fileName,
    storage_bucket: "user-documents",
    storage_path: storagePath,
    mime_type: "application/pdf",
    size_bytes: pdf.byteLength
  }).select("id").single();
  if (fileError || !generatedFile) {
    await db.storage.from("user-documents").remove([storagePath]);
    return jsonError("La facture a été générée, mais l'enregistrement dans le centre de téléchargement a échoué.", 503);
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
