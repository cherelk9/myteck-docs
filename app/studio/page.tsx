"use client";

import { useMemo, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";
import Link from "next/link";
import NextImage from "next/image";
import { ArrowLeft, Languages, FileText, Image as ImageIcon, Download, WandSparkles, LoaderCircle, Printer, Upload, RotateCcw, ScanText } from "lucide-react";
type PdfTextItem={str?:string;hasEOL?:boolean};
type PdfPage={getTextContent():Promise<{items:PdfTextItem[]}>;getViewport(options:{scale:number}):{width:number;height:number};render(options:{canvasContext:CanvasRenderingContext2D;viewport:unknown}):{promise:Promise<void>}};
type PdfDocument={numPages:number;getPage(pageNumber:number):Promise<PdfPage>};
type PdfJsApi={GlobalWorkerOptions:{workerSrc:string};getDocument(options:{data:ArrayBuffer}):{promise:Promise<PdfDocument>}};
type OcrWorker={recognize(input:File|HTMLCanvasElement):Promise<{data:{text:string}}>;terminate():Promise<void>};
type TesseractApi={createWorker(languages:string):Promise<OcrWorker>};
declare global { interface Window { pdfjsLib?: PdfJsApi; Tesseract?: TesseractApi; } }

type Tab = "ai" | "translate" | "ocr" | "cv" | "image";
const LANGS = [{v:"fr",n:"Français"},{v:"en",n:"Anglais"},{v:"es",n:"Espagnol"},{v:"de",n:"Allemand"},{v:"pt",n:"Portugais"},{v:"zh",n:"Chinois"}];

export default function StudioPage() {
  const [tab,setTab] = useState<Tab>("translate");
  const [source,setSource] = useState("fr");
  const [target,setTarget] = useState("en");
  const [input,setInput] = useState("");
  const [translated,setTranslated] = useState("");
  const [ocrText,setOcrText] = useState("");
  const [ocrBusy,setOcrBusy] = useState(false);
  const [ocrFileName,setOcrFileName] = useState("");
  const [aiAction,setAiAction] = useState<"generate"|"correct"|"summarize"|"reformulate">("generate");
  const [aiInput,setAiInput] = useState("");
  const [aiOutput,setAiOutput] = useState("");
  const [aiConsent,setAiConsent] = useState(false);
  const [aiBusy,setAiBusy] = useState(false);
  const [translating,setTranslating] = useState(false);
  const [translationConsent,setTranslationConsent] = useState(false);
  const setMessage = (message: string) => notifyUser(message);
  const [pdfBusy,setPdfBusy] = useState(false);
  const [pdfProgress,setPdfProgress] = useState("");
  const [translationPdfName,setTranslationPdfName] = useState("");
  const [cvPdfName,setCvPdfName] = useState("");
  const [name,setName] = useState("");
  const [role,setRole] = useState("");
  const [email,setEmail] = useState("");
  const [phone,setPhone] = useState("");
  const [city,setCity] = useState("Yaoundé, Cameroun");
  const [summary,setSummary] = useState("");
  const [skills,setSkills] = useState("");
  const [experience,setExperience] = useState("");
  const [education,setEducation] = useState("");
  const [imageUrl,setImageUrl] = useState("");
  const [imageFile,setImageFile] = useState<File | null>(null);
  const [imagePrompt,setImagePrompt] = useState("");
  const [imageAiConsent,setImageAiConsent] = useState(false);
  const [imageAiBusy,setImageAiBusy] = useState(false);
  const [brightness,setBrightness] = useState(100);
  const [contrast,setContrast] = useState(100);
  const [saturation,setSaturation] = useState(100);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const translatePdfRef = useRef<HTMLInputElement>(null);
  const cvPdfRef = useRef<HTMLInputElement>(null);
  const ocrImageRef = useRef<HTMLInputElement>(null);

  async function translateContent(content:string) {
    if (!content.trim()) throw new Error("Le document ne contient aucun texte exploitable.");
    if(source===target)return content;
    const chunks=content.match(/[\s\S]{1,4200}/g)??[];
    const outputs:string[]=[];
    for(let i=0;i<chunks.length;i++){
      setPdfProgress("Traduction du segment "+(i+1)+" sur "+chunks.length+"…");
      const url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(chunks[i])+"&langpair="+source+"|"+target;
      const response=await fetch(url);
      if(!response.ok)throw new Error("Le service de traduction a interrompu le traitement au segment "+(i+1)+". Réessayez plus tard.");
      const data=await response.json();
      if(data.responseStatus!==200)throw new Error(data.responseDetails||"Traduction indisponible au segment "+(i+1)+".");
      outputs.push(data.responseData.translatedText);
      if(i<chunks.length-1)await new Promise(resolve=>setTimeout(resolve,180));
    }
    return outputs.join("\n");
  }
  async function translateText() {
    if(!translationConsent){setMessage("Confirmez d’abord l’envoi du texte au service de traduction externe.");return;}
    if(!input.trim()){setMessage("Ajoutez d’abord un texte à traduire.");return;}
    setTranslating(true);setMessage("");
    try{const result=await translateContent(input);setTranslated(result);setMessage(source===target?"Les langues sont identiques : le texte original est conservé.":"Traduction terminée. Relisez le résultat avant toute utilisation officielle.");}
    catch(e){setMessage(e instanceof Error?e.message:"Impossible de traduire ce texte.");}
    finally{setTranslating(false);setPdfProgress("");}
  }
  function loadScript(src:string):Promise<void>{
    return new Promise((resolve,reject)=>{
      const existing=document.querySelector('script[data-myteck-src="'+src+'"]') as HTMLScriptElement|null;
      if(existing){if(existing.dataset.loaded==="1")resolve();else{existing.addEventListener("load",()=>resolve(),{once:true});existing.addEventListener("error",()=>reject(new Error("Impossible de charger le module PDF.")),{once:true});}return;}
      const script=document.createElement("script");script.src=src;script.async=true;script.dataset.myteckSrc=src;
      script.onload=()=>{script.dataset.loaded="1";resolve();};script.onerror=()=>reject(new Error("Impossible de charger le module PDF."));document.head.appendChild(script);
    });
  }
  async function extractPdf(file:File,onProgress:(value:string)=>void):Promise<string>{
    if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf"))throw new Error("Veuillez sélectionner un fichier PDF.");
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    const pdfjs=window.pdfjsLib;if(!pdfjs)throw new Error("Le lecteur PDF n’a pas pu démarrer.");
    pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
    const pages:string[]=[];let ocrWorker:OcrWorker|null=null;let ocrLoaded=false;
    try{
      for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
        onProgress("Lecture de la page "+pageNo+" sur "+pdf.numPages+"…");
        const page=await pdf.getPage(pageNo);
        const textContent=await page.getTextContent();
        const text=textContent.items.map((item:PdfTextItem)=>(item.str||"")+(item.hasEOL?"\n":" ")).join("").replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n").trim();
        if(text.length>20){pages.push("[Page "+pageNo+"]\n"+text);continue;}
        if(!ocrLoaded){
          onProgress("Préparation de la reconnaissance OCR…");
          await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
          if(!window.Tesseract)throw new Error("Le module OCR n’a pas pu démarrer.");
          ocrWorker=await window.Tesseract.createWorker("fra+eng");ocrLoaded=true;
        }
        const viewport=page.getViewport({scale:1.6});const canvas=document.createElement("canvas");
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        const context=canvas.getContext("2d");if(!context)throw new Error("Impossible de préparer une page pour l’OCR.");
        await page.render({canvasContext:context,viewport}).promise;
        if(!ocrWorker)throw new Error("Le module OCR n’a pas pu démarrer.");
        const result=await ocrWorker.recognize(canvas);
        pages.push("[Page "+pageNo+"]\n"+(result.data.text||""));
        canvas.width=0;canvas.height=0;
      }
    }finally{if(ocrWorker)await ocrWorker.terminate();}
    return pages.join("\n\n");
  }
  async function handleTranslationPdf(file?:File){
    if(!file)return;
    if(!translationConsent){setMessage("Confirmez d’abord l’envoi du texte extrait au service de traduction externe.");if(translatePdfRef.current)translatePdfRef.current.value="";return;}
    setPdfBusy(true);setTranslating(true);setMessage("");setTranslationPdfName(file.name);
    try{const extracted=await extractPdf(file,setPdfProgress);if(!extracted.trim())throw new Error("Aucun texte n’a pu être extrait de ce PDF.");setInput(extracted);setPdfProgress("Traduction du document complet…");const result=await translateContent(extracted);setTranslated(result);setMessage("Document PDF traité : "+file.name+". "+(extracted.match(/\[Page \d+\]/g)||[]).length+" pages détectées. Vérifiez le résultat avant utilisation.");}
    catch(e){setMessage(e instanceof Error?e.message:"Le traitement du PDF a échoué.");}
    finally{setPdfBusy(false);setTranslating(false);setPdfProgress("");}
  }
  function sectionFromText(text:string,labels:string[]):string{
    const lines=text.split(/\r?\n/);let active=false;const out:string[]=[];
    for(const line of lines){const clean=line.trim();if(!clean)continue;const heading=labels.some(label=>new RegExp("^\\s*"+label+"\\s*:?\\s*$","i").test(clean));
      if(heading){active=true;continue;}
      const anyHeading=/^(profil|résumé|objectif|compétences|skills|expérience|experience|formation|education|éducation|langues|certifications|centres d’intérêt|contact)\s*:?$/i.test(clean);
      if(active&&anyHeading)break;if(active)out.push(clean);
    }return out.join("\n");
  }
  async function handleCvPdf(file?:File){
    if(!file)return;setPdfBusy(true);setMessage("");setCvPdfName(file.name);
    try{
      const text=await extractPdf(file,setPdfProgress);const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const emailMatch=text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      const phoneMatch=text.match(/(?:\+?\d[\d\s().-]{7,}\d)/);
      const first=lines.find(x=>x.length>3&&!/^\[Page \d+\]$/.test(x)&&!/@/.test(x)&&!/^https?:/i.test(x));
      if(first)setName(first.replace(/^(nom|name)\s*:?\s*/i,"").slice(0,100));
      if(emailMatch)setEmail(emailMatch[0]);if(phoneMatch)setPhone(phoneMatch[0].trim());
      const profile=sectionFromText(text,["profil professionnel","profil","résumé","objectif professionnel","professional summary"]);
      const skill=sectionFromText(text,["compétences","compétences techniques","skills","expertise"]);
      const exp=sectionFromText(text,["expériences professionnelles","expérience professionnelle","expériences","experience","professional experience"]);
      const edu=sectionFromText(text,["formation","formations","éducation","education","diplômes"]);
      setSummary(profile||text.slice(0,650));if(skill)setSkills(skill);if(exp)setExperience(exp);if(edu)setEducation(edu);
      const roleLine=lines.find(x=>/développeur|ingénieur|assistant|manager|technicien|comptable|enseignant|designer|analyste|étudiant/i.test(x));
      if(roleLine&&roleLine!==first)setRole(roleLine.slice(0,100));
      setMessage("Informations extraites de "+file.name+". Vérifiez et corrigez chaque champ : l’extraction automatique peut se tromper.");
    }catch(e){setMessage(e instanceof Error?e.message:"Impossible de lire ce CV PDF.");}
    finally{setPdfBusy(false);setPdfProgress("");}
  }

  async function runAi(){
    if(!aiInput.trim()){setMessage("Ajoutez un texte ou un brief pour l’assistant IA.");return;}
    if(!aiConsent){setMessage("Confirmez d’abord l’envoi de votre texte au service IA externe.");return;}
    const supabase=getSupabase();
    if(!supabase){setMessage("Connexion à Myteck Docs indisponible.");return;}
    setAiBusy(true);setMessage("");
    try{
      const {data}=await supabase.auth.getSession();
      const token=data.session?.access_token;
      if(!token)throw new Error("Votre session a expiré. Reconnectez-vous.");
      const response=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({action:aiAction,text:aiInput})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Le service IA est indisponible.");
      setAiOutput(result.result||"");
      setMessage("Traitement IA terminé. Relisez le résultat avant de l’utiliser.");
    }catch(error){setMessage(error instanceof Error?error.message:"Le traitement IA a échoué.");}
    finally{setAiBusy(false);}
  }
  async function handleImageOcr(file?:File) {
    if(!file)return;
    if(!file.type.startsWith("image/")){setMessage("Choisissez une image JPG, PNG ou WebP.");return;}
    setOcrBusy(true);setMessage("");setOcrFileName(file.name);
    let worker:OcrWorker|null=null;
    try{
      await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
      if(!window.Tesseract)throw new Error("Le module OCR n’a pas pu démarrer.");
      worker=await window.Tesseract.createWorker("fra+eng");
      const result=await worker.recognize(file);
      setOcrText(result.data.text||"");
      setMessage(result.data.text?.trim()?"Texte extrait. Relisez-le et corrigez les éventuelles erreurs de reconnaissance.":"Aucun texte lisible n’a été détecté.");
    }catch(error){setMessage(error instanceof Error?error.message:"La reconnaissance OCR a échoué.");}
    finally{if(worker)await worker.terminate();setOcrBusy(false);}
  }
  function downloadOcrText(){
    const blob=new Blob([ocrText],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="myteck-ocr-"+(ocrFileName.replace(/\.[^.]+$/,"")||"document")+".txt";a.click();URL.revokeObjectURL(url);
  }
  async function exportPdfFile(title:string,content:string){
    const db=getSupabase();if(!db){setMessage("Service documentaire indisponible.");return;}
    setPdfBusy(true);setMessage("");
    try{
      const {data:session}=await db.auth.getSession(),token=session.session?.access_token;
      if(!token)throw new Error("Session expirée. Reconnectez-vous.");
      const response=await fetch("/api/documents/export-pdf",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({title,content})});
      if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error||"L’export PDF a échoué.");}
      const blob=await response.blob(),fileId=response.headers.get("x-generated-file-id"),fileName=response.headers.get("x-generated-file-name")||(title+".pdf");
      if(!fileId)throw new Error("Référence de notification absente.");
      window.dispatchEvent(new CustomEvent("myteck:file-ready",{detail:{id:fileId,fileName,title:"Votre PDF est prêt",message:fileName+" a été exporté avec succès."}}));
      const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=fileName;a.rel="noopener";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
      // La notification globale de fichier a déjà été déclenchée.
    }catch(error){setMessage(error instanceof Error?error.message:"Impossible d’exporter ce PDF.");}
    finally{setPdfBusy(false);}
  }
  function printTranslation(){void exportPdfFile("Traduction-MyTeck-Docs",translated);}
  function unavailableExport(){notifyUser("Cette fonctionnalité n’est pas encore disponible.", "info");}

  function downloadText() {
    const blob = new Blob([translated],{type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href=url; a.download="myteck-docs-traduction.txt"; a.click(); URL.revokeObjectURL(url);
  }

  function downloadCv(){
    const content=[
      "CURRICULUM VITAE",
      "Nom : "+(name||"Nom Prénom"),
      "Poste recherché : "+role,
      "E-mail : "+email,
      "Téléphone : "+phone,
      "Ville : "+city,
      "",
      "PROFIL",
      summary,
      "",
      "COMPÉTENCES",
      skills,
      "",
      "EXPÉRIENCES PROFESSIONNELLES",
      experience,
      "",
      "FORMATION",
      education
    ].join("\n");
    void exportPdfFile("CV-"+(name.trim().replace(/\s+/g,"-")||"MyTeck"),content);
  }

  function loadImage(file?:File) {
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setMessage("Choisissez une image JPG, PNG ou WebP."); return; }
    if (file.size > 12 * 1024 * 1024) { setMessage("L’image ne doit pas dépasser 12 Mo."); return; }
    if (imageUrl.startsWith("blob:")) URL.revokeObjectURL(imageUrl);
    const url=URL.createObjectURL(file); setImageFile(file); setImageUrl(url); if(fileRef.current)fileRef.current.value=""; setMessage("Image chargée. Vous pouvez la retoucher localement ou demander une modification par IA.");
  }
  async function prepareImageForAi(file:File):Promise<File> {
    const sourceUrl=URL.createObjectURL(file);
    try {
      const img=new Image();
      await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error("Impossible de lire cette image."));img.src=sourceUrl;});
      const ratio=Math.min(1,480/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      const context=canvas.getContext("2d");
      if(!context)throw new Error("Impossible de préparer l’image pour le modèle IA.");
      context.drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("La préparation de l’image a échoué.")),"image/jpeg",0.88));
      return new File([blob],"myteck-reference.jpg",{type:"image/jpeg"});
    } finally { URL.revokeObjectURL(sourceUrl); }
  }
  async function runImageAi(action:"generate"|"edit") {
    if(!imagePrompt.trim()){setMessage("Décrivez l’image souhaitée ou les modifications à apporter.");return;}
    if(!imageAiConsent){setMessage("Confirmez l’envoi de votre description et, en mode retouche, de l’image à Cloudflare Workers AI.");return;}
    if(action==="edit"&&!imageFile){setMessage("Importez d’abord une image à retoucher avec l’IA.");return;}
    const db=getSupabase();
    if(!db){setMessage("Connexion à MyTeck Docs indisponible.");return;}
    setImageAiBusy(true);setMessage("");
    try {
      const {data:session}=await db.auth.getSession();
      const token=session.session?.access_token;
      if(!token)throw new Error("Votre session a expiré. Reconnectez-vous.");
      const body=new FormData();
      body.append("action",action);body.append("prompt",imagePrompt.trim());
      if(action==="edit"&&imageFile)body.append("image",await prepareImageForAi(imageFile));
      const response=await fetch("https://myteck-image-ai.cherel-ongouda.workers.dev",{method:"POST",headers:{Authorization:"Bearer "+token},body});
      const result=await response.json().catch(()=>({})) as {image?:string;mimeType?:string;error?:string};
      if(!response.ok||!result.image)throw new Error(result.error||"La génération d’image n’a pas abouti.");
      const binary=atob(result.image);
      const bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const blob=new Blob([bytes],{type:result.mimeType||"image/png"});
      if(imageUrl.startsWith("blob:"))URL.revokeObjectURL(imageUrl);
      const nextUrl=URL.createObjectURL(blob);
      setImageUrl(nextUrl);setImageFile(new File([blob],"myteck-image-ia.png",{type:blob.type}));
      setBrightness(100);setContrast(100);setSaturation(100);
      setMessage(action==="generate"?"Image générée avec FLUX.2 Klein 4B. Vous pouvez maintenant l’ajuster ou la télécharger.":"Image retouchée par IA. Vous pouvez comparer, ajuster ou télécharger le résultat.");
    } catch(error) { setMessage(error instanceof Error?error.message:"Le traitement de l’image a échoué."); }
    finally { setImageAiBusy(false); }
  }
  function clearImageEditor() {
    if(imageUrl.startsWith("blob:"))URL.revokeObjectURL(imageUrl);
    setImageUrl("");setImageFile(null);setImagePrompt("");setBrightness(100);setContrast(100);setSaturation(100);
    if(fileRef.current)fileRef.current.value="";
  }
  const imageFilter = useMemo(()=>`brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,[brightness,contrast,saturation]);
  function exportImage() {
    const img = new Image(); img.onload=()=>{
      const canvas=canvasRef.current; if(!canvas) return;
      canvas.width=img.naturalWidth; canvas.height=img.naturalHeight;
      const ctx=canvas.getContext("2d"); if(!ctx) return;
      ctx.filter=imageFilter; ctx.drawImage(img,0,0);
      canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="myteck-image-retouchee.png";a.click();URL.revokeObjectURL(url);},"image/png");
    }; img.src=imageUrl;
  }

  return <main className="studio-page">
    <header className="studio-header"><Link href="/" className="studio-back"><ArrowLeft size={17}/> Tableau de bord</Link><div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div><span className="studio-pill">Studio de création</span></header>
    <section className="studio-wrap">
      <h1>Votre espace de création</h1><p className="studio-lead">Traduisez vos textes, préparez un CV professionnel et améliorez vos images depuis un seul espace.</p>
      <nav className="studio-tabs studio-tools-nav" aria-label="Outils intelligents">
        <button className={tab==="ai"?"selected":""} onClick={()=>setTab("ai")}><WandSparkles size={17}/> Assistant IA</button>
        <button className={tab==="translate"?"selected":""} onClick={()=>setTab("translate")}><Languages size={17}/> Traduction</button>
        <button className={tab==="ocr"?"selected":""} onClick={()=>setTab("ocr")}><ScanText size={17}/> OCR</button>
        <button className={tab==="cv"?"selected":""} onClick={()=>setTab("cv")}><FileText size={17}/> Créateur de CV</button>
        <button className={tab==="image"?"selected":""} onClick={()=>setTab("image")}><ImageIcon size={17}/> Retouche d’image</button>
      </nav>
      {tab==="ai" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Assistant de rédaction IA</h2><p>Créez, corrigez, résumez ou reformulez vos textes.</p></div><WandSparkles size={22}/></div>
        <div className="language-row"><label>Action<select value={aiAction} onChange={e=>setAiAction(e.target.value as "generate"|"correct"|"summarize"|"reformulate")}><option value="generate">Générer un texte à partir d’un brief</option><option value="correct">Corriger un texte</option><option value="summarize">Résumer un texte</option><option value="reformulate">Reformuler un texte</option></select></label></div>
        <div className="studio-columns"><label>{aiAction==="generate"?"Votre brief / les idées à développer":"Texte à traiter"}<textarea rows={12} value={aiInput} onChange={e=>setAiInput(e.target.value)} placeholder={aiAction==="generate"?"Ex. Rédige une lettre de demande de stage en informatique…":"Collez ou saisissez votre texte ici…"} /></label><label>Résultat de l’assistant<textarea rows={12} value={aiOutput} onChange={e=>setAiOutput(e.target.value)} placeholder="Le résultat apparaîtra ici. Vous pourrez le modifier."/></label></div>
        <label className="ai-consent"><input type="checkbox" checked={aiConsent} onChange={e=>setAiConsent(e.target.checked)}/> J’accepte l’envoi du texte saisi à OVHcloud pour son traitement par le modèle IA.</label>
        <div className="studio-actions"><button className="studio-primary" onClick={()=>void runAi()} disabled={aiBusy||!aiConsent}>{aiBusy?<LoaderCircle className="spin" size={16}/>:<WandSparkles size={16}/>} {aiBusy?"Traitement…":"Lancer l’assistant IA"}</button><button className="studio-secondary" onClick={()=>{setAiInput("");setAiOutput("");}} disabled={aiBusy||(!aiInput&&!aiOutput)}><RotateCcw size={16}/> Effacer</button></div>
        <p className="studio-hint">Le service gratuit anonyme peut être lent ou limité à environ 2 requêtes par minute et par modèle. Ne transmettez pas de mots de passe, de données bancaires ou d’informations confidentielles. Vérifiez toujours les textes générés.</p>
      </section>}
      {tab==="translate" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Traduction multilingue</h2><p>Traduction de texte via un service communautaire gratuit, sans clé API.</p></div><Languages size={22}/></div>
        <div className="language-row"><label>Langue source<select value={source} onChange={e=>setSource(e.target.value)}>{LANGS.map(l=><option key={l.v} value={l.v}>{l.n}</option>)}</select></label><label>Langue cible<select value={target} onChange={e=>setTarget(e.target.value)}>{LANGS.map(l=><option key={l.v} value={l.v}>{l.n}</option>)}</select></label></div>
        <input ref={translatePdfRef} type="file" accept="application/pdf,.pdf" hidden onChange={e=>void handleTranslationPdf(e.target.files?.[0])}/>
        <div className="pdf-import-row"><button className="studio-upload" onClick={()=>translatePdfRef.current?.click()} disabled={pdfBusy}><Upload size={17}/> Importer un PDF à traduire</button>{translationPdfName&&<span className="pdf-file-name">{translationPdfName}</span>}</div>
        {pdfBusy&&<p className="pdf-progress" role="status"><LoaderCircle className="spin" size={15}/> {pdfProgress||"Traitement du PDF…"}</p>}
        <div className="studio-columns"><label>Texte original<textarea value={input} onChange={e=>setInput(e.target.value)} placeholder="Collez ici le texte à traduire…" rows={12}/></label><label>Résultat traduit<textarea value={translated} onChange={e=>setTranslated(e.target.value)} placeholder="La traduction apparaîtra ici…" rows={12}/></label></div>
        <label className="ai-consent"><input type="checkbox" checked={translationConsent} onChange={e=>setTranslationConsent(e.target.checked)}/> J’accepte que le texte saisi ou extrait du PDF soit transmis au service tiers MyMemory pour traduction. Je comprends que ce service externe peut traiter et conserver temporairement le contenu selon ses propres règles.</label>
        <div className="studio-actions"><button className="studio-primary" onClick={()=>void translateText()} disabled={translating||pdfBusy||!translationConsent}>{translating?<LoaderCircle className="spin" size={16}/>:<WandSparkles size={16}/>} {translating?"Traduction…":"Traduire gratuitement"}</button><button className="studio-secondary" onClick={downloadText} disabled={!translated}><Download size={16}/> Télécharger le texte</button><button className="studio-secondary" onClick={printTranslation} disabled={!translated}><Printer size={16}/> Exporter en PDF</button></div>
        <p className="studio-hint">Les PDF sont lus page par page et les pages scannées sont traitées par OCR dans le navigateur. Le texte extrait est traduit puis peut être exporté en PDF ; la mise en page originale du PDF source n’est pas reproduite à l’identique. Le service gratuit tiers peut appliquer des quotas. Ne transmettez pas de données confidentielles.</p>
      </section>}
      {tab==="ocr" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Reconnaissance de texte (OCR)</h2><p>Extrayez le texte d’une photo ou d’un document numérisé directement dans votre navigateur.</p></div><ScanText size={22}/></div>
        <input ref={ocrImageRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>void handleImageOcr(e.target.files?.[0])}/>
        <div className="pdf-import-row"><button className="studio-upload" onClick={()=>ocrImageRef.current?.click()} disabled={ocrBusy}><Upload size={17}/> Scanner une image</button>{ocrFileName&&<span className="pdf-file-name">{ocrFileName}</span>}</div>
        {ocrBusy&&<p className="pdf-progress" role="status"><LoaderCircle className="spin" size={15}/> Reconnaissance du texte en cours…</p>}
        <label className="studio-columns" style={{display:"block"}}>Texte reconnu<textarea rows={14} value={ocrText} onChange={e=>setOcrText(e.target.value)} placeholder="Le texte extrait apparaîtra ici. Vous pourrez le corriger avant de le réutiliser."/></label>
        <div className="studio-actions"><button className="studio-primary" onClick={downloadOcrText} disabled={!ocrText.trim()}><Download size={16}/> Télécharger le texte</button><button className="studio-secondary" onClick={()=>{setOcrText("");setOcrFileName("");}} disabled={!ocrText&&!ocrFileName}><RotateCcw size={16}/> Réinitialiser</button></div>
        <p className="studio-hint">La reconnaissance fonctionne avec le français et l’anglais. La qualité dépend de la netteté, de l’éclairage et de l’orientation de l’image. Les images sont traitées dans le navigateur.</p>
      </section>}
      {tab==="cv" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Créer un CV professionnel</h2><p>Renseignez vos informations pour produire un CV structuré et prêt à imprimer en PDF.</p></div><FileText size={22}/></div>
        <input ref={cvPdfRef} type="file" accept="application/pdf,.pdf" hidden onChange={e=>void handleCvPdf(e.target.files?.[0])}/>
        <div className="pdf-import-row"><button className="studio-upload" onClick={()=>cvPdfRef.current?.click()} disabled={pdfBusy}><ScanText size={17}/> Importer un CV PDF et extraire les informations</button>{cvPdfName&&<span className="pdf-file-name">{cvPdfName}</span>}</div>
        {pdfBusy&&<p className="pdf-progress" role="status"><LoaderCircle className="spin" size={15}/> {pdfProgress||"Analyse du CV…"}</p>}
        <div className="cv-fields">
          <label>Nom complet<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nom et prénom"/></label><label>Poste recherché<input value={role} onChange={e=>setRole(e.target.value)} placeholder="Ex. Développeur web junior"/></label>
          <label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nom@exemple.com"/></label><label>Téléphone<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+237 …"/></label>
          <label className="wide">Ville / Pays<input value={city} onChange={e=>setCity(e.target.value)}/></label>
          <label className="wide">Profil professionnel<textarea rows={3} value={summary} onChange={e=>setSummary(e.target.value)} placeholder="Présentez votre parcours et votre objectif…"/></label>
          <label className="wide">Compétences<textarea rows={3} value={skills} onChange={e=>setSkills(e.target.value)} placeholder="Une compétence par ligne…"/></label>
          <label className="wide">Expériences<textarea rows={4} value={experience} onChange={e=>setExperience(e.target.value)} placeholder="Poste, entreprise, dates et réalisations…"/></label>
          <label className="wide">Formation<textarea rows={3} value={education} onChange={e=>setEducation(e.target.value)} placeholder="Diplômes, établissements et années…"/></label>
        </div>
        <section className="cv-preview"><h2>{name || "Nom Prénom"}</h2><strong>{role || "Intitulé du poste recherché"}</strong><p>{email} · {phone} · {city}</p><h3>Profil professionnel</h3><p>{summary || "Votre résumé professionnel apparaîtra ici."}</p><h3>Compétences</h3><p className="cv-preline">{skills || "Vos compétences apparaîtront ici."}</p><h3>Expériences professionnelles</h3><p className="cv-preline">{experience || "Vos expériences apparaîtront ici."}</p><h3>Formation</h3><p className="cv-preline">{education || "Votre formation apparaîtra ici."}</p></section>
        <div className="studio-actions"><button className="studio-primary" onClick={downloadCv} disabled={pdfBusy}><Download size={16}/> Télécharger le CV PDF</button><button className="studio-secondary" onClick={unavailableExport}>Exporter en Word</button></div>
        <p className="studio-hint">Importez un PDF existant : les coordonnées et les rubriques reconnues sont préremplies, puis vérifiez les informations avant de générer le CV. Les PDF scannés sont lus par OCR ; la qualité dépend de la netteté du document.</p>
      </section>}
      {tab==="image" && <section className="studio-card image-ai-studio">
        <div className="studio-card-title"><div><h2>Studio de création et retouche IA</h2><p>Créez une image à partir d’une description ou importez une image pour la transformer avec l’intelligence artificielle.</p></div><ImageIcon size={22}/></div>
        <div className="image-ai-mode-grid">
          <div className="image-ai-mode-card"><span className="image-ai-step">01 · GÉNÉRATION</span><h3>Créer une nouvelle image</h3><p>Décrivez une scène, un produit, une affiche ou un visuel. L’IA crée une image originale.</p></div>
          <div className="image-ai-mode-card"><span className="image-ai-step">02 · RETOUCHE IA</span><h3>Transformer une image existante</h3><p>Importez votre image puis décrivez les changements : décor, ambiance, couleurs, style ou éléments à ajouter.</p></div>
        </div>
        <div className="image-ai-prompt-field"><label htmlFor="image-ai-prompt">Votre description ou vos instructions</label><textarea id="image-ai-prompt" rows={4} maxLength={1200} value={imagePrompt} onChange={e=>setImagePrompt(e.target.value)} placeholder="Ex. Crée une photo publicitaire élégante d’un parfum posé sur un socle en pierre claire, lumière douce, fond beige premium…"/></div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>loadImage(e.target.files?.[0])}/>
        <div className="image-ai-upload-row"><button className="studio-upload" onClick={()=>fileRef.current?.click()}><Upload size={17}/> {imageFile?"Changer l’image source":"Importer une image pour la retouche IA"}</button>{imageFile&&<span className="image-ai-file-name">{imageFile.name}</span>}</div>
        {imageUrl && <><div className="image-editor-preview"><NextImage src={imageUrl} alt="Aperçu de l’image de travail" width={900} height={650} unoptimized style={{width:"100%",height:"auto",filter:imageFilter}}/></div><div className="image-controls"><label>Luminosité <strong>{brightness}%</strong><input type="range" min="30" max="180" value={brightness} onChange={e=>setBrightness(Number(e.target.value))}/></label><label>Contraste <strong>{contrast}%</strong><input type="range" min="30" max="180" value={contrast} onChange={e=>setContrast(Number(e.target.value))}/></label><label>Saturation <strong>{saturation}%</strong><input type="range" min="0" max="200" value={saturation} onChange={e=>setSaturation(Number(e.target.value))}/></label></div><div className="studio-actions"><button className="studio-primary" onClick={exportImage}><Download size={16}/> Télécharger le résultat PNG</button><button className="studio-secondary" onClick={()=>{setBrightness(100);setContrast(100);setSaturation(100);}}><RotateCcw size={16}/> Réinitialiser les réglages</button></div></>}
        <label className="ai-consent"><input type="checkbox" checked={imageAiConsent} onChange={e=>setImageAiConsent(e.target.checked)}/> J’accepte l’envoi de ma description et, si j’en importe une, de mon image à Cloudflare Workers AI pour générer ou retoucher le visuel.</label>
        <div className="studio-actions image-ai-actions"><button className="studio-primary" onClick={()=>void runImageAi("generate")} disabled={imageAiBusy||!imageAiConsent||!imagePrompt.trim()}>{imageAiBusy?<LoaderCircle className="spin" size={16}/>:<WandSparkles size={16}/>} Générer une image</button><button className="studio-secondary" onClick={()=>void runImageAi("edit")} disabled={imageAiBusy||!imageAiConsent||!imagePrompt.trim()||!imageFile}><WandSparkles size={16}/> Retoucher l’image avec IA</button><button className="studio-secondary" onClick={clearImageEditor} disabled={imageAiBusy}>Effacer l’espace de travail</button></div>
        {imageAiBusy&&<p className="pdf-progress" role="status"><LoaderCircle className="spin" size={15}/> Le modèle FLUX.2 Klein 4B travaille sur votre image. Cela peut prendre quelques instants…</p>}
        <canvas ref={canvasRef} hidden/>
        <p className="studio-hint">Modèle : FLUX.2 Klein 4B de Black Forest Labs, hébergé par Cloudflare. Le quota Workers AI inclut 10 000 Neurons gratuits par jour ; au-delà, les requêtes sont refusées sur le forfait gratuit. Le service applique aussi une limite de quatre opérations par minute et par compte. Les images envoyées sont traitées par le modèle Cloudflare, pas uniquement dans votre navigateur.</p>
      </section>}
      <p className="studio-footer">Myteck Docs · Les fichiers d’image sont traités localement dans votre navigateur.</p>
    </section>
  </main>;
}
