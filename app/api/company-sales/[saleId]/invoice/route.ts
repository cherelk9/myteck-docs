import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function pdfSafe(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function makePdf(lines: string[]): Buffer {
  const content = [
    "BT",
    "/F1 18 Tf",
    "50 790 Td",
    "(MYTECK DOCS) Tj",
    "/F1 11 Tf",
    ...lines.map((line, index) => (index === 0 ? "0 -34 Td" : "0 -20 Td") + "\n(" + pdfSafe(line) + ") Tj"),
    "ET"
  ].join("\n");
  const stream = Buffer.from(content, "ascii");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream.toString("ascii") + "\nendstream"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += (index + 1) + " 0 obj\n" + obj + "\nendobj\n";
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return Buffer.from(pdf, "ascii");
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

  const [{ data: company }, { data: invoice, error: invoiceError }, { data: items, error: itemsError }] = await Promise.all([
    db.from("companies").select("name").eq("id", sale.company_id).single(),
    db.from("invoices").select("invoice_number,issue_date,total,currency,verification_token,status").eq("id", sale.invoice_id).single(),
    db.from("company_sale_items").select("description,quantity,unit_price,line_total").eq("sale_id", sale.id).order("created_at")
  ]);
  if (invoiceError || itemsError || !invoice || !items) return jsonError("Impossible de lire le détail de la facture.", 500);

  const verifyUrl = new URL("/api/invoices/verify", request.url);
  verifyUrl.searchParams.set("token", invoice.verification_token);
  const lines = [
    "FACTURE " + invoice.invoice_number,
    "Entreprise : " + (company?.name ?? "Entreprise"),
    "Date : " + invoice.issue_date,
    "Client : " + (sale.customer_name || "Non renseigne"),
    "Telephone : " + (sale.customer_phone || "Non renseigne"),
    "Vendeur : " + sale.seller_id,
    "Mode de paiement : " + sale.payment_method,
    "Reference paiement : " + (sale.payment_reference || "Aucune"),
    "Montant encaisse : " + sale.amount_paid + " FCFA",
    "Reste a payer : " + (Number(invoice.total) - Number(sale.amount_paid)) + " FCFA",
    "----------------------------------------------",
    ...items.map((item, index) => (index + 1) + ". " + item.description + " | " + item.quantity + " x " + item.unit_price + " = " + item.line_total + " FCFA"),
    "----------------------------------------------",
    "TOTAL : " + invoice.total + " " + invoice.currency,
    "Statut : " + invoice.status,
    "Verification : " + verifyUrl.toString(),
    "Code de verification : " + invoice.verification_token,
    "Document genere par MyTeck Docs"
  ];
  const pdf = makePdf(lines);
  const fileId = randomUUID();
  const fileName = "Facture-" + invoice.invoice_number + ".pdf";
  const storagePath = auth.user.id + "/" + fileId + ".pdf";

  const { error: uploadError } = await db.storage.from("user-documents").upload(storagePath, pdf, {
    contentType: "application/pdf",
    upsert: false
  });
  if (uploadError) return jsonError("La facture a été créée, mais son archivage sécurisé a échoué. Réessayez.", 503);

  const { error: fileError } = await db.from("generated_files").insert({
    user_id: auth.user.id,
    company_id: sale.company_id,
    invoice_id: sale.invoice_id,
    file_name: fileName,
    storage_bucket: "user-documents",
    storage_path: storagePath,
    mime_type: "application/pdf",
    size_bytes: pdf.byteLength
  });
  if (fileError) {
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
      "Cache-Control": "private, no-store"
    }
  });
}
