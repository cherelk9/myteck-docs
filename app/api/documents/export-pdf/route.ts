import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { makeBrandedDocumentPdf } from "@/lib/branded-document-pdf.mjs";
import { makeInvoicePdf } from "@/lib/invoice-pdf.mjs";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const money=(amount:number,currency="XAF")=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(amount)||0)+" "+currency;

export async function POST(request:Request){
  const authHeader=request.headers.get("authorization")||"";
  const token=authHeader.startsWith("Bearer ")?authHeader.slice(7).trim():"";
  if(!token)return NextResponse.json({error:"Connexion requise."},{status:401});
  let body:{title?:unknown;content?:unknown;documentType?:unknown;invoiceId?:unknown};
  try{body=await request.json();}catch{return NextResponse.json({error:"Contenu du document invalide."},{status:400});}
  const title=typeof body.title==="string"?body.title.trim().slice(0,180):"Document MyTeck";
  const content=typeof body.content==="string"?body.content:"";
  if(!body.invoiceId&&(!content.trim()||content.length>120000))return NextResponse.json({error:"Le document est vide ou trop volumineux."},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Service documentaire indisponible."},{status:503});
  const db=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.auth.getUser(token);
  if(authError||!auth.user)return NextResponse.json({error:"Session invalide."},{status:401});

  let pdf:Buffer,invoiceId:string|null=null,fileTitle=title;
  if(typeof body.invoiceId==="string"){
    const {data:invoice,error:invoiceError}=await db.from("invoices")
      .select("id,invoice_number,document_type,status,issue_date,due_date,currency,total,paid_amount,notes,verification_token,customer_id")
      .eq("id",body.invoiceId).eq("user_id",auth.user.id).single();
    if(invoiceError||!invoice)return NextResponse.json({error:"Facture introuvable ou accès refusé."},{status:404});
    invoiceId=invoice.id;
    const [{data:items},{data:customer},{data:creator}]=await Promise.all([
      db.from("invoice_items").select("description,quantity,unit_price,line_total").eq("invoice_id",invoice.id).order("created_at"),
      invoice.customer_id?db.from("customers").select("name,phone").eq("id",invoice.customer_id).eq("user_id",auth.user.id).maybeSingle():Promise.resolve({data:null}),
      db.from("profiles").select("full_name").eq("id",auth.user.id).maybeSingle()
    ]);
    const kind=invoice.document_type==="quote"?"DEVIS":invoice.document_type==="receipt"?"REÇU":"FACTURE";
    const formatDate=(value:string|null)=>value?new Date(value+"T12:00:00").toLocaleDateString("fr-FR",{timeZone:"Africa/Douala"}):"Non définie";
    const statusLabels:Record<string,string>={paid:"Payée",partially_paid:"Partiellement payée",sent:"À régler",draft:"Brouillon",overdue:"En retard",cancelled:"Annulée"};
    const verifyUrl=new URL("/api/invoices/verify",request.url);
    verifyUrl.searchParams.set("token",invoice.verification_token);
    fileTitle=(kind==="DEVIS"?"Devis":kind==="REÇU"?"Reçu":"Facture")+"-"+invoice.invoice_number;
    const lines=[
      kind+" "+invoice.invoice_number,
      "Entreprise : MyTeck Docs",
      "Client : "+(customer?.name||"Client non renseigné"),
      "Téléphone : "+(customer?.phone||"Non renseigné"),
      "Créé par : "+(creator?.full_name||"Utilisateur MyTeck Docs"),
      "Date d’émission : "+formatDate(invoice.issue_date),
      "Échéance : "+formatDate(invoice.due_date),
      "--------------------------------",
      "DÉSIGNATION  |  QTÉ  |  PRIX UNITAIRE  |  TOTAL",
      ...(items??[]).map((item:{description:string;quantity:number;unit_price:number;line_total:number},index:number)=>(index+1)+". "+item.description+" | "+item.quantity+" x "+new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(item.unit_price)||0)+" = "+new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(item.line_total)||0)+" "+invoice.currency),
      ...(items?.length?[]:["Détail : "+(invoice.notes||"Prestation / produit")]),
      "--------------------------------",
      "TOTAL : "+money(invoice.total,invoice.currency),
      "Montant réglé : "+money(invoice.paid_amount,invoice.currency),
      "Reste à payer : "+money(Number(invoice.total)-Number(invoice.paid_amount),invoice.currency),
      "Statut : "+(statusLabels[invoice.status]||invoice.status),
      "Lien de verification : "+verifyUrl.toString()
    ];
    pdf=makeInvoicePdf(lines);
  }else{
    const exportContent=["Date d’export : "+new Date().toLocaleString("fr-FR",{timeZone:"Africa/Douala"}),"",...content.replace(/\r/g,"").split("\n").slice(0,900)].join("\n");
    pdf=makeBrandedDocumentPdf({title,content:exportContent});
  }

  const fileId=randomUUID(),fileName=(fileTitle.replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-|-$/g,"").slice(0,90)||"Document")+".pdf";
  const storagePath=auth.user.id+"/"+fileId+".pdf";
  const {error:uploadError}=await db.storage.from("user-documents").upload(storagePath,pdf,{contentType:"application/pdf",upsert:false});
  if(uploadError)return NextResponse.json({error:"Impossible d’archiver le PDF de façon sécurisée."},{status:503});
  const {data:file,error:fileError}=await db.from("generated_files").insert({user_id:auth.user.id,invoice_id:invoiceId,file_name:fileName,storage_bucket:"user-documents",storage_path:storagePath,mime_type:"application/pdf",size_bytes:pdf.byteLength}).select("id").single();
  if(fileError||!file){await db.storage.from("user-documents").remove([storagePath]);return NextResponse.json({error:"Le PDF n’a pas pu être ajouté au centre de notifications."},{status:503});}
  const bytes=new Uint8Array(pdf.byteLength);bytes.set(pdf);
  return new Response(bytes,{status:200,headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+fileName.replace(/["\\]/g,"_")+'"',"Content-Length":String(pdf.byteLength),"Cache-Control":"private, no-store","X-Generated-File-Id":file.id,"X-Generated-File-Name":fileName}});
}
