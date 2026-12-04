import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { makeManagementReportPdf } from "@/lib/management-report-pdf.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return fail("Connexion requise.", 401);

  let body: { startDate?: unknown; endDate?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Parametres du rapport invalides.", 400);
  }
  if (!validDate(body.startDate) || !validDate(body.endDate) || body.startDate > body.endDate) {
    return fail("Selectionnez une periode valide.", 400);
  }
  const duration = (Date.parse(body.endDate + "T00:00:00Z") - Date.parse(body.startDate + "T00:00:00Z")) / 86400000;
  if (duration > 366) return fail("La periode du rapport ne peut pas depasser 12 mois.", 400);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return fail("Configuration de la base de donnees indisponible.", 503);

  const db = createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return fail("Session invalide.", 401);

  const startAt = body.startDate + "T00:00:00.000Z";
  const endAt = body.endDate + "T23:59:59.999Z";
  const [cashResult, invoiceResult, productResult, debtResult, movementResult] = await Promise.all([
    db.from("cash_transactions").select("transaction_type,category,description,amount,transaction_date")
      .eq("user_id", auth.user.id).gte("transaction_date", body.startDate).lte("transaction_date", body.endDate)
      .order("transaction_date", { ascending: false }).limit(1000),
    db.from("invoices").select("document_type,status,total,paid_amount,issue_date")
      .eq("user_id", auth.user.id).gte("issue_date", body.startDate).lte("issue_date", body.endDate).limit(1000),
    db.from("products").select("name,quantity,min_quantity,active")
      .eq("user_id", auth.user.id).eq("active", true).limit(1000),
    db.from("customer_debts").select("total_amount,paid_amount,status")
      .eq("user_id", auth.user.id).neq("status", "cancelled").neq("status", "paid").limit(1000),
    db.from("stock_movements").select("id,created_at")
      .eq("user_id", auth.user.id).gte("created_at", startAt).lte("created_at", endAt).limit(1000)
  ]);
  const queryError = cashResult.error || invoiceResult.error || productResult.error || debtResult.error || movementResult.error;
  if (queryError) return fail("Impossible de compiler le rapport. Verifiez les autorisations et reessayez.", 503);

  const cash = cashResult.data ?? [];
  const invoices = (invoiceResult.data ?? []).filter((item) => item.document_type === "invoice");
  const products = productResult.data ?? [];
  const debts = debtResult.data ?? [];
  const income = cash.filter((item) => item.transaction_type === "income").reduce((sum, item) => sum + Number(item.amount), 0);
  const expense = cash.filter((item) => item.transaction_type === "expense").reduce((sum, item) => sum + Number(item.amount), 0);
  const invoiceTotal = invoices.reduce((sum, item) => sum + Number(item.total), 0);
  const invoicePaid = invoices.reduce((sum, item) => sum + Number(item.paid_amount), 0);
  const report = {
    startDate: body.startDate,
    endDate: body.endDate,
    generatedAt: new Date().toLocaleString("fr-FR", { timeZone: "Africa/Douala" }),
    metrics: {
      income, expense, net: income - expense,
      receivables: debts.reduce((sum, item) => sum + Math.max(0, Number(item.total_amount) - Number(item.paid_amount)), 0),
      invoiceCount: invoices.length, invoiceTotal, invoicePaid, invoiceBalance: Math.max(0, invoiceTotal - invoicePaid),
      productCount: products.length,
      stockUnits: products.reduce((sum, item) => sum + Number(item.quantity), 0),
      lowStockCount: products.filter((item) => Number(item.quantity) <= Number(item.min_quantity)).length,
      debtCount: debts.length,
      stockMovements: (movementResult.data ?? []).length
    },
    transactions: cash.slice(0, 10).map((item) => ({
      transaction_date: item.transaction_date,
      description: item.description,
      transaction_type: item.transaction_type,
      amount: Number(item.amount)
    }))
  };

  const pdf = makeManagementReportPdf(report);
  const fileId = randomUUID();
  const fileName = "Rapport-activite-" + body.startDate + "-au-" + body.endDate + ".pdf";
  const storagePath = auth.user.id + "/" + fileId + ".pdf";
  const { error: uploadError } = await db.storage.from("user-documents").upload(storagePath, pdf, {
    contentType: "application/pdf", upsert: false
  });
  if (uploadError) return fail("Le rapport a ete genere, mais son archivage securise a echoue. Reessayez.", 503);

  const { data: generatedFile, error: fileError } = await db.from("generated_files").insert({
    user_id: auth.user.id,
    file_name: fileName,
    storage_bucket: "user-documents",
    storage_path: storagePath,
    mime_type: "application/pdf",
    size_bytes: pdf.byteLength
  }).select("id").single();
  if (fileError || !generatedFile) {
    await db.storage.from("user-documents").remove([storagePath]);
    return fail("Le rapport a ete genere, mais son ajout au centre de telechargement a echoue.", 503);
  }

  return NextResponse.json({
    success: true,
    fileId: generatedFile.id,
    fileName,
    message: "Votre rapport PDF est pret. Une notification a ete ajoutee au centre de telechargement."
  }, { headers: { "Cache-Control": "no-store" } });
}
