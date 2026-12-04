"use client";
import {useEffect,useState} from "react";
import {Download,FileCheck2,X} from "lucide-react";
import {getSupabase} from "@/lib/supabase";

type ToastData={id:string;fileName:string;title?:string;message?:string};
export default function GeneratedFileToast(){
 const [item,setItem]=useState<ToastData|null>(null),[leaving,setLeaving]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined,fade:ReturnType<typeof setTimeout>|undefined;
  const receive=(event:Event)=>{const detail=(event as CustomEvent<ToastData>).detail;if(!detail?.id)return;if(timer)clearTimeout(timer);if(fade)clearTimeout(fade);setItem(detail);setLeaving(false);fade=setTimeout(()=>setLeaving(true),4500);timer=setTimeout(()=>setItem(null),5200);};
  window.addEventListener("myteck:file-ready",receive);
  return()=>{window.removeEventListener("myteck:file-ready",receive);if(timer)clearTimeout(timer);if(fade)clearTimeout(fade);};
 },[]);
 async function download(){if(!item)return;const db=getSupabase();if(!db)return;setBusy(true);try{const {data:auth}=await db.auth.getUser();if(!auth.user)throw new Error("Connexion requise.");const {data:file,error}=await db.from("generated_files").select("file_name,storage_bucket,storage_path,expires_at").eq("id",item.id).eq("user_id",auth.user.id).single();if(error||!file)throw new Error("Fichier introuvable ou accès refusé.");if(new Date(file.expires_at).getTime()<Date.now())throw new Error("Ce fichier a expiré.");const {data:signed,error:signedError}=await db.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,60,{download:file.file_name});if(signedError||!signed?.signedUrl)throw new Error("Téléchargement momentanément indisponible.");const a=document.createElement("a");a.href=signed.signedUrl;a.download=file.file_name;a.rel="noopener";document.body.appendChild(a);a.click();a.remove();}catch(error){window.alert(error instanceof Error?error.message:"Impossible de télécharger le fichier.");}finally{setBusy(false);}}
 if(!item)return null;
 return <aside className={"myteck-file-toast"+(leaving?" is-leaving":"")} role="status" aria-live="polite">
  <span className="myteck-file-toast-icon"><FileCheck2 size={21}/></span>
  <span className="myteck-file-toast-copy"><strong>{item.title||"Document prêt"}</strong><small>{item.message||item.fileName}</small></span>
  <button type="button" className="myteck-file-toast-download" onClick={()=>void download()} disabled={busy}><Download size={15}/>{busy?"…":"Télécharger"}</button>
  <button type="button" className="myteck-file-toast-close" aria-label="Fermer" onClick={()=>{setLeaving(true);setTimeout(()=>setItem(null),250);}}><X size={15}/></button>
 </aside>;
}
