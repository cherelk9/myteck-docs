"use client";
import {useEffect,useMemo,useState} from "react";
import {useParams,useRouter} from "next/navigation";
import {ArrowLeft,Download,Save,LoaderCircle,FileText,FileSpreadsheet,Plus,CheckCircle2} from "lucide-react";
import {getSupabase} from "@/lib/supabase";
type ContentBlock=string|{text?:string};
type DocContent={text?:string;blocks?:ContentBlock[];sheet?:{cells?:Sheet;rows?:number;cols?:number}};
type Doc={id:string;title:string;document_type:string;language:string;status:string;content_json:DocContent};
type Sheet=Record<string,string>;
const letters=(n:number)=>{let s="";while(n>0){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
function cellValue(raw:string,cells:Sheet,depth=0):number|string{if(!raw.startsWith("="))return raw;if(depth>8)return "#CYCLE!";const formula=raw.slice(1).trim().toUpperCase();const range=(v:string)=>{const [a,b]=v.split(":");const m1=a.match(/^([A-Z]+)(\d+)$/),m2=b?.match(/^([A-Z]+)(\d+)$/);if(!m1)return[];const col=(s:string)=>{let n=0;for(const c of s)n=n*26+c.charCodeAt(0)-64;return n;};const c1=col(m1[1]),r1=+m1[2],c2=m2?col(m2[1]):c1,r2=m2?+m2[2]:r1;const out:string[]=[];for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)out.push(cells[letters(c)+r]??"");return out;};const fn=formula.match(/^(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]+\d+(?::[A-Z]+\d+)?)\)$/);if(fn){const nums=range(fn[2]).map(v=>Number(v)).filter(Number.isFinite);if(fn[1]==="COUNT")return nums.length;if(!nums.length)return 0;if(fn[1]==="SUM")return nums.reduce((a,b)=>a+b,0);if(fn[1]==="AVERAGE")return nums.reduce((a,b)=>a+b,0)/nums.length;if(fn[1]==="MIN")return Math.min(...nums);return Math.max(...nums);}const ref=formula.match(/^([A-Z]+\d+)$/);if(ref){const v=cells[ref[1]]??"";return v.startsWith("=")?cellValue(v,cells,depth+1):Number.isFinite(Number(v))?Number(v):v;}const arithmetic=formula.replace(/([A-Z]+\d+)/g,(_,ref)=>String(Number(cells[ref]??0)));if(!/^[\d+\-*/().\s]+$/.test(arithmetic))return "#FORMULA!";try{
let i=0;
const skip=()=>{while(/\s/.test(arithmetic[i]??""))i++;};
const expression=():number=>{let value=term();while(true){skip();const op=arithmetic[i];if(op!=="+"&&op!=="-")return value;i++;const right=term();value=op==="+"?value+right:value-right;}};
const term=():number=>{let value=factor();while(true){skip();const op=arithmetic[i];if(op!=="*"&&op!=="/")return value;i++;const right=factor();if(op==="/"&&right===0)throw new Error("DIV0");value=op==="*"?value*right:value/right;}};
const factor=():number=>{skip();const op=arithmetic[i];if(op==="+"||op==="-"){i++;const value=factor();return op==="-"?-value:value;}if(op==="("){i++;const value=expression();skip();if(arithmetic[i]!==")")throw new Error("PAREN");i++;return value;}const match=arithmetic.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);if(!match)throw new Error("NUMBER");i+=match[0].length;return Number(match[0]);};
const value=expression();skip();if(i!==arithmetic.length||!Number.isFinite(value))return "#FORMULA!";return value;
}catch(error){return error instanceof Error&&error.message==="DIV0"?"#DIV/0!":"#FORMULA!";}}
export default function DocumentEditor(){
 const params=useParams<{id:string}>(),router=useRouter(),supabase=getSupabase();
 const [doc,setDoc]=useState<Doc|null>(null),[title,setTitle]=useState(""),[body,setBody]=useState(""),[cells,setCells]=useState<Sheet>({}),[rows,setRows]=useState(20),[cols,setCols]=useState(8),[busy,setBusy]=useState(true),[saving,setSaving]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase){setMessage("Configuration Supabase manquante.");setBusy(false);return;}
   const {data:auth}=await supabase.auth.getUser();
   if(!auth.user){router.replace("/");return;}
   const {data,error}=await supabase.from("documents").select("id,title,document_type,language,status,content_json").eq("id",params.id).eq("user_id",auth.user.id).single();
   if(!active)return;
   if(error||!data)setMessage("Document introuvable ou accès non autorisé.");
   else{
    setDoc(data as Doc);setTitle(data.title);
    const c=data.content_json??{};
    if(data.document_type==="spreadsheet"){setCells(c.sheet?.cells??{});setRows(c.sheet?.rows??20);setCols(c.sheet?.cols??8);}
    else setBody(typeof c.text==="string"?c.text:Array.isArray(c.blocks)?c.blocks.map((b:ContentBlock)=>typeof b==="string"?b:b.text??"").join("\n\n"):"");
   }
   setBusy(false);
  }
  void load();
  return()=>{active=false;};
 },[params.id,router,supabase]);
 async function persist(status:"draft"|"ready"){if(!supabase||!doc)return;setSaving(true);setMessage("");const content=doc.document_type==="spreadsheet"?{sheet:{rows,cols,cells}}:{text:body};const nextTitle=title.trim()||"Document sans titre";const {error}=await supabase.from("documents").update({title:nextTitle,content_json:content,status,updated_at:new Date().toISOString()}).eq("id",doc.id);setMessage(error?error.message:status==="ready"?"Document enregistré et marqué « Prêt à utiliser ».":"Modifications enregistrées.");if(!error)setDoc({...doc,title:nextTitle,content_json:content,status});setSaving(false);}
 async function save(){await persist("draft");}
 async function markReady(){await persist("ready");}
 const computed=useMemo(()=>Object.fromEntries(Object.entries(cells).map(([k,v])=>[k,cellValue(v,cells)])),[cells]);
 function updateCell(key:string,value:string){setCells(c=>({...c,[key]:value}));}
 async function saveGeneratedBlob(blob:Blob,fileName:string,mimeType:string){
  if(!supabase)throw new Error("Stockage documentaire indisponible.");
  const {data:auth,error:authError}=await supabase.auth.getUser();
  if(authError||!auth.user)throw new Error("Connexion requise.");
  const fileId=crypto.randomUUID(),extension=fileName.split(".").pop()||"bin",storagePath=auth.user.id+"/"+fileId+"."+extension;
  const {error:uploadError}=await supabase.storage.from("user-documents").upload(storagePath,blob,{contentType:mimeType,upsert:false});
  if(uploadError)throw new Error("Impossible d’archiver le fichier : "+uploadError.message);
  const {data:file,error:fileError}=await supabase.from("generated_files").insert({user_id:auth.user.id,file_name:fileName,storage_bucket:"user-documents",storage_path:storagePath,mime_type:mimeType,size_bytes:blob.size}).select("id").single();
  if(fileError||!file){await supabase.storage.from("user-documents").remove([storagePath]);throw new Error("Impossible d’ajouter le fichier au centre de notifications.");}
  window.dispatchEvent(new CustomEvent("myteck:file-ready",{detail:{id:file.id,fileName,title:"Votre fichier est prêt",message:fileName+" a été exporté avec succès."}}));
  const objectUrl=URL.createObjectURL(blob),a=document.createElement("a");a.href=objectUrl;a.download=fileName;a.rel="noopener";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
 }
 async function exportCsv(){
  try{const lines=Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>{const key=letters(c+1)+(r+1);const value=computed[key]??"";return '"'+String(value).replace(/"/g,'""')+'"';}).join(";"));const blob=new Blob(["\uFEFF"+lines.join("\n")],{type:"text/csv;charset=utf-8"});await saveGeneratedBlob(blob,(title||"tableur")+".csv","text/csv;charset=utf-8");setMessage("Tableur exporté et ajouté au centre de notifications.");}catch(error){setMessage(error instanceof Error?error.message:"Export impossible.");}
 }
 async function exportPdf(){
  if(!supabase)return;setSaving(true);setMessage("");
  try{const {data:session}=await supabase.auth.getSession();const token=session.session?.access_token;if(!token)throw new Error("Session expirée. Reconnectez-vous.");const response=await fetch("/api/documents/export-pdf",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({title,content:body,documentType:doc?.document_type})});if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error||"La génération PDF a échoué.");}const blob=await response.blob(),fileId=response.headers.get("x-generated-file-id"),fileName=response.headers.get("x-generated-file-name")||((title||"document")+".pdf");if(!fileId)throw new Error("Le fichier a été généré mais son identifiant de notification est absent.");window.dispatchEvent(new CustomEvent("myteck:file-ready",{detail:{id:fileId,fileName,title:"Votre PDF est prêt",message:fileName+" a été exporté avec succès."}}));const objectUrl=URL.createObjectURL(blob),a=document.createElement("a");a.href=objectUrl;a.download=fileName;a.rel="noopener";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);setMessage("PDF MyTeck Docs exporté et ajouté au centre de notifications.");}catch(error){setMessage(error instanceof Error?error.message:"Export PDF impossible.");}finally{setSaving(false);}
 }
 function unavailableExport(){window.alert("Cette fonctionnalité n’est pas encore disponible.");}

 if(busy)return <div className="auth-form"><LoaderCircle className="spin"/> Chargement du document…</div>;
 if(!doc)return <main className="editor-shell"><button className="back-btn" onClick={()=>router.push("/")}>Retour</button><div className="notice">{message}</div></main>;
 const spreadsheet=doc.document_type==="spreadsheet";
 return <main className="editor-shell"><header className="editor-top"><button className="back-btn" onClick={()=>router.push("/")}><ArrowLeft size={17}/> Tableau de bord</button><div className="editor-actions"><span className="saved-label">{message}</span>{spreadsheet&&<><button className="secondary-btn" onClick={()=>void exportCsv()} disabled={saving}><Download size={16}/> Exporter CSV</button><button className="secondary-btn" onClick={unavailableExport}>Exporter Excel</button></>}{!spreadsheet&&<><button className="secondary-btn" onClick={()=>void exportPdf()} disabled={saving}><Download size={16}/> Exporter PDF</button><button className="secondary-btn" onClick={unavailableExport}>Exporter Word</button><button className="secondary-btn" onClick={unavailableExport}>Exporter PowerPoint</button></>}<button className="secondary-btn" onClick={()=>void markReady()} disabled={saving}>{saving?<LoaderCircle size={16} className="spin"/>:<CheckCircle2 size={16}/>} Prêt à utiliser</button><button className="primary" onClick={()=>void save()} disabled={saving}>{saving?<LoaderCircle size={16} className="spin"/>:<Save size={16}/>} Enregistrer</button></div></header><section className="editor-content"><div className="editor-heading"><div className="eyebrow">Éditeur Myteck Docs</div><h1>{spreadsheet?"Feuille de calcul":"Votre document, votre espace."}</h1><p>{spreadsheet?"Saisissez vos données, utilisez des formules et exportez votre feuille au format CSV.":"Rédigez librement, enregistrez vos changements et exportez en PDF."}</p></div><div className="paper"><div className="paper-brand"><div className="brand-mark">M</div><span>MYTECK DOCS</span><span className="paper-type">{spreadsheet?<FileSpreadsheet size={13}/>:<FileText size={13}/>} {doc.document_type}</span></div><input className="document-title" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titre du document" aria-label="Titre du document"/>{spreadsheet?<><div className="sheet-toolbar"><span>Formules : <code>=SUM(A1:A5)</code> · <code>=AVERAGE(B1:B5)</code> · <code>=MIN</code> · <code>=MAX</code></span><button className="secondary-btn" onClick={()=>{setRows(r=>Math.min(100,r+5));setCols(c=>Math.min(20,c+1));}}><Plus size={14}/> Ajouter lignes/colonnes</button></div><div className="sheet-scroll"><table className="spreadsheet-grid"><thead><tr><th></th>{Array.from({length:cols},(_,c)=><th key={c}>{letters(c+1)}</th>)}</tr></thead><tbody>{Array.from({length:rows},(_,r)=><tr key={r}><th>{r+1}</th>{Array.from({length:cols},(_,c)=>{const key=letters(c+1)+(r+1);return <td key={key}><input aria-label={"Cellule "+key} value={cells[key]??""} onChange={e=>updateCell(key,e.target.value)} title={typeof computed[key]==="string"&&String(computed[key]).startsWith("#")?String(computed[key]):String(computed[key]??"")}/>{String(cells[key]??"").startsWith("=")&&<small>{String(computed[key]??"")}</small>}</td>;})}</tr>)}</tbody></table></div><p className="sheet-help">Entrez une valeur ou une formule commençant par =. Fonctions prises en charge : SUM, AVERAGE, MIN, MAX, COUNT et opérations arithmétiques avec références de cellules.</p></>:<textarea className="document-body" value={body} onChange={e=>setBody(e.target.value)} placeholder="Commencez à écrire votre document ici…" aria-label="Contenu du document"/>}<div className="paper-footer">Créé avec Myteck Docs · {new Date().getFullYear()}</div></div>{message&&<div className="editor-message" role="status">{message}</div>}</section></main>;
}
