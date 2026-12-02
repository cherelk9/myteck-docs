"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Download, Save, LoaderCircle, FileText } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type DocumentRow = { id: string; title: string; document_type: string; language: string; status: string; content_json: any };

export default function DocumentEditor() {
  const params = useParams<{id:string}>();
  const router = useRouter();
  const supabase = getSupabase();
  const [doc,setDoc] = useState<DocumentRow|null>(null);
  const [title,setTitle] = useState("");
  const [body,setBody] = useState("");
  const [busy,setBusy] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) { setMessage("Configuration Supabase manquante."); setBusy(false); return; }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { router.replace("/"); return; }
      const { data, error } = await supabase.from("documents").select("id,title,document_type,language,status,content_json").eq("id",params.id).single();
      if (!active) return;
      if (error || !data) setMessage("Document introuvable ou accès non autorisé.");
      else {
        setDoc(data as DocumentRow); setTitle(data.title);
        const content = data.content_json as any;
        setBody(typeof content?.text === "string" ? content.text : Array.isArray(content?.blocks) ? content.blocks.map((b:any)=>typeof b==="string"?b:b.text??"").join("\n\n") : "");
      }
      setBusy(false);
    }
    void load();
    return () => { active = false; };
  },[params.id,router,supabase]);

  async function save() {
    if (!supabase || !doc) return;
    setSaving(true); setMessage("");
    const { error } = await supabase.from("documents").update({ title: title.trim() || "Document sans titre", content_json: { text: body }, status: "draft", updated_at: new Date().toISOString() }).eq("id",doc.id);
    setMessage(error ? error.message : "Modifications enregistrées.");
    if (!error) setDoc({...doc,title:title.trim() || "Document sans titre",content_json:{text:body}});
    setSaving(false);
  }

  if (busy) return <div className="auth-form"><LoaderCircle className="spin"/> Chargement du document…</div>;
  if (!doc) return <main className="editor-shell"><button className="back-btn" onClick={()=>router.push("/")}> <ArrowLeft size={17}/> Retour</button><div className="notice">{message}</div></main>;

  return <main className="editor-shell">
    <header className="editor-top"><button className="back-btn" onClick={()=>router.push("/")}><ArrowLeft size={17}/> Tableau de bord</button><div className="editor-actions"><span className="saved-label">{message}</span><button className="secondary-btn" onClick={()=>window.print()}><Download size={16}/> Exporter en PDF</button><button className="primary" onClick={()=>void save()} disabled={saving}>{saving?<LoaderCircle size={16} className="spin"/>:<Save size={16}/>} Enregistrer</button></div></header>
    <section className="editor-content">
      <div className="editor-heading"><div className="eyebrow">Éditeur Myteck Docs</div><h1>Votre document, votre espace.</h1><p>Rédigez librement, enregistrez vos changements et exportez en PDF depuis votre navigateur.</p></div>
      <div className="paper">
        <div className="paper-brand"><div className="brand-mark">M</div><span>MYTECK DOCS</span><span className="paper-type"><FileText size={13}/> {doc.document_type}</span></div>
        <input className="document-title" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titre du document" aria-label="Titre du document"/>
        <textarea className="document-body" value={body} onChange={e=>setBody(e.target.value)} placeholder="Commencez à écrire votre document ici…\n\nVous pouvez saisir vos paragraphes, vos idées et votre contenu. Pensez à enregistrer régulièrement." aria-label="Contenu du document"/>
        <div className="paper-footer">Créé avec Myteck Docs · {new Date().getFullYear()}</div>
      </div>
      {message && <div className="editor-message" role="status">{message}</div>}
    </section>
  </main>;
}
