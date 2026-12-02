"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, FileText, Image as ImageIcon, Download, WandSparkles, LoaderCircle, Printer, Upload, RotateCcw } from "lucide-react";

type Tab = "translate" | "cv" | "image";
const LANGS = [{v:"fr",n:"Français"},{v:"en",n:"Anglais"},{v:"es",n:"Espagnol"},{v:"de",n:"Allemand"},{v:"pt",n:"Portugais"},{v:"zh",n:"Chinois"}];

export default function StudioPage() {
  const [tab,setTab] = useState<Tab>("translate");
  const [source,setSource] = useState("fr");
  const [target,setTarget] = useState("en");
  const [input,setInput] = useState("");
  const [translated,setTranslated] = useState("");
  const [translating,setTranslating] = useState(false);
  const [message,setMessage] = useState("");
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
  const [brightness,setBrightness] = useState(100);
  const [contrast,setContrast] = useState(100);
  const [saturation,setSaturation] = useState(100);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function translateText() {
    if (!input.trim()) { setMessage("Ajoutez d’abord un texte à traduire."); return; }
    if (source === target) { setTranslated(input); return; }
    setTranslating(true); setMessage("");
    try {
      const chunks = input.match(/[\s\S]{1,4500}/g) ?? [];
      const outputs: string[] = [];
      for (const chunk of chunks) {
        const url = "https://api.mymemory.translated.net/get?q="+encodeURIComponent(chunk)+"&langpair="+source+"|"+target;
        const response = await fetch(url);
        if (!response.ok) throw new Error("Le service de traduction est temporairement indisponible.");
        const data = await response.json();
        if (data.responseStatus !== 200) throw new Error(data.responseDetails || "Traduction indisponible.");
        outputs.push(data.responseData.translatedText);
      }
      setTranslated(outputs.join("\n"));
      setMessage("Traduction terminée. Relisez le résultat avant toute utilisation officielle.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Impossible de traduire ce texte."); }
    finally { setTranslating(false); }
  }

  function downloadText() {
    const blob = new Blob([translated],{type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href=url; a.download="myteck-docs-traduction.txt"; a.click(); URL.revokeObjectURL(url);
  }

  function downloadCv() {
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>CV - ${name}</title><style>body{font:14px Arial,sans-serif;color:#18243b;margin:40px;line-height:1.6}h1{color:#10264d;margin-bottom:4px}h2{font-size:16px;color:#2868f4;border-bottom:1px solid #dce4f1;padding-bottom:5px;margin-top:24px}.muted{color:#63718a}.block{white-space:pre-wrap}@media print{body{margin:18mm}}</style></head><body><h1>${escapeHtml(name || "Nom Prénom")}</h1><strong>${escapeHtml(role)}</strong><p class="muted">${escapeHtml(email)} · ${escapeHtml(phone)} · ${escapeHtml(city)}</p><h2>PROFIL</h2><div class="block">${escapeHtml(summary)}</div><h2>COMPÉTENCES</h2><div class="block">${escapeHtml(skills)}</div><h2>EXPÉRIENCES PROFESSIONNELLES</h2><div class="block">${escapeHtml(experience)}</div><h2>FORMATION</h2><div class="block">${escapeHtml(education)}</div></body></html>`;
    const blob = new Blob([html],{type:"text/html;charset=utf-8"});
    const url=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download="CV-"+(name.trim().replace(/\s+/g,"-")||"Myteck")+".html"; a.click(); URL.revokeObjectURL(url);
  }
  function escapeHtml(value:string) { return value.replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] as string)); }

  function loadImage(file?:File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMessage("Choisissez un fichier image."); return; }
    const url=URL.createObjectURL(file); setImageUrl(url); setMessage("Image chargée. Ajustez les paramètres puis exportez le résultat.");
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
      <div className="eyebrow">Outils intelligents</div><h1>Votre espace de création</h1><p className="studio-lead">Traduisez vos textes, préparez un CV professionnel et améliorez vos images depuis un seul espace.</p>
      <nav className="studio-tabs">
        <button className={tab==="translate"?"selected":""} onClick={()=>setTab("translate")}><Languages size={17}/> Traduction</button>
        <button className={tab==="cv"?"selected":""} onClick={()=>setTab("cv")}><FileText size={17}/> Créateur de CV</button>
        <button className={tab==="image"?"selected":""} onClick={()=>setTab("image")}><ImageIcon size={17}/> Retouche d’image</button>
      </nav>
      {tab==="translate" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Traduction multilingue</h2><p>Traduction de texte via un service communautaire gratuit, sans clé API.</p></div><Languages size={22}/></div>
        <div className="language-row"><label>Langue source<select value={source} onChange={e=>setSource(e.target.value)}>{LANGS.map(l=><option key={l.v} value={l.v}>{l.n}</option>)}</select></label><label>Langue cible<select value={target} onChange={e=>setTarget(e.target.value)}>{LANGS.map(l=><option key={l.v} value={l.v}>{l.n}</option>)}</select></label></div>
        <div className="studio-columns"><label>Texte original<textarea value={input} onChange={e=>setInput(e.target.value)} placeholder="Collez ici le texte à traduire…" rows={12}/></label><label>Résultat traduit<textarea value={translated} onChange={e=>setTranslated(e.target.value)} placeholder="La traduction apparaîtra ici…" rows={12}/></label></div>
        <div className="studio-actions"><button className="studio-primary" onClick={()=>void translateText()} disabled={translating}>{translating?<LoaderCircle className="spin" size={16}/>:<WandSparkles size={16}/>} {translating?"Traduction…":"Traduire gratuitement"}</button><button className="studio-secondary" onClick={downloadText} disabled={!translated}><Download size={16}/> Télécharger le texte</button></div>
        <p className="studio-hint">Limite pratique : 4 500 caractères par segment. Ce service n’est pas une IA générative et la qualité dépend du moteur tiers. Ne transmettez pas de données confidentielles.</p>
      </section>}
      {tab==="cv" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Créer un CV professionnel</h2><p>Renseignez vos informations pour produire un CV structuré et prêt à imprimer en PDF.</p></div><FileText size={22}/></div>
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
        <div className="studio-actions"><button className="studio-primary" onClick={downloadCv}><Download size={16}/> Télécharger le CV (HTML)</button><button className="studio-secondary" onClick={()=>window.print()}><Printer size={16}/> Imprimer / enregistrer en PDF</button></div>
        <p className="studio-hint">Le générateur met en page les informations fournies. La rédaction automatique par IA et l’adaptation à une offre d’emploi nécessitent encore un moteur IA connecté.</p>
      </section>}
      {tab==="image" && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Retouche d’image</h2><p>Importez une image et ajustez sa luminosité, son contraste et sa saturation directement dans votre navigateur.</p></div><ImageIcon size={22}/></div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>loadImage(e.target.files?.[0])}/>
        <button className="studio-upload" onClick={()=>fileRef.current?.click()}><Upload size={18}/> Choisir une image</button>
        {imageUrl && <><div className="image-editor-preview"><img src={imageUrl} alt="Aperçu de l’image à retoucher" style={{filter:imageFilter}}/></div><div className="image-controls"><label>Luminosité <strong>{brightness}%</strong><input type="range" min="30" max="180" value={brightness} onChange={e=>setBrightness(Number(e.target.value))}/></label><label>Contraste <strong>{contrast}%</strong><input type="range" min="30" max="180" value={contrast} onChange={e=>setContrast(Number(e.target.value))}/></label><label>Saturation <strong>{saturation}%</strong><input type="range" min="0" max="200" value={saturation} onChange={e=>setSaturation(Number(e.target.value))}/></label></div><div className="studio-actions"><button className="studio-primary" onClick={exportImage}><Download size={16}/> Exporter l’image PNG</button><button className="studio-secondary" onClick={()=>{setBrightness(100);setContrast(100);setSaturation(100);}}><RotateCcw size={16}/> Réinitialiser</button></div></>}
        <canvas ref={canvasRef} hidden/>
        <p className="studio-hint">Cette première version fournit une retouche locale non destructive. La génération d’images par IA, la suppression d’arrière-plan et la correction générative nécessitent un fournisseur IA.</p>
      </section>}
      {message && <p className="studio-message" role="status">{message}</p>}
      <p className="studio-footer">Myteck Docs · Les fichiers d’image sont traités localement dans votre navigateur.</p>
    </section>
  </main>;
}
