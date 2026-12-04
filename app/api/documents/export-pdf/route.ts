import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { makeBrandedDocumentPdf } from "@/lib/branded-document-pdf.mjs";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function POST(request:Request){
  const authHeader=request.headers.get("authorization")||"";
  const token=authHeader.startsWith("Bearer ")?authHeader.slice(7).trim():"";
  if(!token)return NextResponse.json({error:"Connexion requise."},{status:401});
  let body:{title?:unknown;content?:unknown;documentType?:unknown};
  try{body=await request.json();}catch{return NextResponse.json({error:"Contenu du document invalide."},{status:400});}
  const title=typeof body.title==="string"?body.title.trim().slice(0,180):"Document MyTeck";
  const content=typeof body.content==="string"?body.content:"";
  if(!content.trim()||content.length>120000)return NextResponse.json({error:"Le document est vide ou trop volumineux."},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Service documentaire indisponible."},{status:503});
  const db=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.auth.getUser(token);
  if(authError||!auth.user)return NextResponse.json({error:"Session invalide."},{status:401});
  const exportContent=["Date d’export : "+new Date().toLocaleString("fr-FR",{timeZone:"Africa/Douala"}),"",...content.replace(/\r/g,"").split("\n").slice(0,900)].join("\n");
  const pdf=makeBrandedDocumentPdf({title,content:exportContent});
  const fileId=randomUUID(),fileName=(title.replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-|-$/g,"").slice(0,90)||"Document")+".pdf";
  const storagePath=auth.user.id+"/"+fileId+".pdf";
  const {error:uploadError}=await db.storage.from("user-documents").upload(storagePath,pdf,{contentType:"application/pdf",upsert:false});
  if(uploadError)return NextResponse.json({error:"Impossible d’archiver le PDF de façon sécurisée."},{status:503});
  const {data:file,error:fileError}=await db.from("generated_files").insert({user_id:auth.user.id,file_name:fileName,storage_bucket:"user-documents",storage_path:storagePath,mime_type:"application/pdf",size_bytes:pdf.byteLength}).select("id").single();
  if(fileError||!file){await db.storage.from("user-documents").remove([storagePath]);return NextResponse.json({error:"Le PDF n’a pas pu être ajouté au centre de notifications."},{status:503});}
  const bytes=new Uint8Array(pdf.byteLength);bytes.set(pdf);
  return new Response(bytes,{status:200,headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+fileName.replace(/["\\]/g,"_")+'"',"Content-Length":String(pdf.byteLength),"Cache-Control":"private, no-store","X-Generated-File-Id":file.id,"X-Generated-File-Name":fileName}});
}
