"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import {
  FileText, Files, LayoutTemplate, Sparkles, Search, Bell, Plus,
  FilePlus2, FileSpreadsheet, FileImage, FileType2, Clock3, LogOut,
  FolderOpen, ShieldCheck, ArrowUpRight, LoaderCircle
} from "lucide-react";

type Doc = { id: string; title: string; document_type: string; status: string; created_at: string };
type User = { id: string; email?: string };

const quickActions = [
  { title: "Document vierge", desc: "Commencer avec une page blanche", icon: FilePlus2, type: "document" },
  { title: "PDF", desc: "Préparer ou convertir un fichier PDF", icon: FileText, type: "pdf" },
  { title: "Tableur", desc: "Créer un tableau organisé", icon: FileSpreadsheet, type: "spreadsheet" },
  { title: "Présentation", desc: "Structurer vos idées en diapositives", icon: FileImage, type: "presentation" }
];

export default function Home() {
  const supabase = getSupabase();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isSignup, setIsSignup] = useState(false);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");

  async function loadDocs(uid: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from("documents")
      .select("id,title,document_type,status,created_at")
      .eq("user_id", uid).order("created_at", { ascending: false }).limit(8);
    if (!error && data) setDocs(data as Doc[]);
  }

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ? { id: data.user.id, email: data.user.email } : null);
      if (data.user) void loadDocs(data.user.id);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ? { id: session.user.id, email: session.user.email } : null;
      setUser(next);
      if (next) void loadDocs(next.id); else setDocs([]);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function authenticate(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice("");
    const result = isSignup
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) setNotice(result.error.message);
    else if (isSignup && !result.data.session) setNotice("Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse.");
    setBusy(false);
  }

  async function createDocument(type: string) {
    if (!supabase || !user) return;
    const labels: Record<string,string> = { document: "Document sans titre", pdf: "Nouveau document PDF", spreadsheet: "Nouveau tableur", presentation: "Nouvelle présentation" };
    setBusy(true);
    const { data, error } = await supabase.from("documents").insert({
      user_id: user.id, title: labels[type] ?? "Nouveau document",
      document_type: type, language: "fr", status: "draft",
      content_json: { blocks: [] }
    }).select("id,title,document_type,status,created_at").single();
    if (error) setNotice(error.message);
    else if (data) { setDocs(current => [data as Doc, ...current]); setNotice("Votre document a été créé."); }
    setBusy(false);
  }

  async function signOut() { await supabase?.auth.signOut(); }
  const filteredDocs = useMemo(() => docs.filter(d => d.title.toLowerCase().includes(query.toLowerCase())), [docs, query]);

  if (loading) return <div className="auth-form"><LoaderCircle className="spin" /> Chargement de Myteck Docs…</div>;

  if (!user) return (
    <main className="auth-wrap">
      <section className="auth-art">
        <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
        <div><div className="eyebrow" style={{color:"#71dcff"}}>L'espace documentaire intelligent</div><h1>Vos idées méritent des <span>documents</span> remarquables.</h1><p>Créez, organisez et retrouvez vos documents dans un espace unique, sécurisé et pensé pour vous.</p></div>
        <div className="auth-note">© {new Date().getFullYear()} Myteck Docs · Une solution Myteck</div>
      </section>
      <section className="auth-form">
        <div className="form-card">
          <div className="mobile-brand brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
          <div className="eyebrow">{isSignup ? "Rejoignez-nous" : "Bienvenue"}</div>
          <h2>{isSignup ? "Créer votre compte" : "Content de vous revoir."}</h2>
          <p>{isSignup ? "Créez votre espace documentaire en quelques secondes." : "Connectez-vous pour retrouver votre espace de travail."}</p>
          {!supabase && <div className="notice">La configuration Supabase sera ajoutée au déploiement (variables d'environnement manquantes).</div>}
          {notice && <div className="notice">{notice}</div>}
          <form onSubmit={authenticate}>
            {isSignup && <div className="field"><label>Nom complet</label><input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Votre nom" required /></div>}
            <div className="field"><label>Adresse e-mail</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.com" required /></div>
            <div className="field"><label>Mot de passe</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 caractères minimum" minLength={8} required /></div>
            <button className="primary" disabled={busy || !supabase}>{busy ? "Veuillez patienter…" : isSignup ? "Créer mon compte" : "Se connecter"} <ArrowUpRight size={16}/></button>
          </form>
          <div className="switch-auth">{isSignup ? "Vous avez déjà un compte ?" : "Vous découvrez Myteck Docs ?"} <button onClick={()=>{setIsSignup(!isSignup);setNotice("");}}>{isSignup ? "Se connecter" : "Créer un compte"}</button></div>
        </div>
      </section>
    </main>
  );

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
        <div><div className="nav-label">Espace de travail</div><nav className="nav">
          <button className="active"><Files size={17}/> Tableau de bord</button>
          <button onClick={()=>document.getElementById("documents")?.scrollIntoView({behavior:"smooth"})}><FolderOpen size={17}/> Mes documents</button>
          <button onClick={()=>setNotice("La bibliothèque de modèles arrive dans la prochaine étape.")}><LayoutTemplate size={17}/> Modèles</button>
          <button onClick={()=>setNotice("Les outils PDF seront activés dans la prochaine étape.")}><FileType2 size={17}/> Outils PDF</button>
        </nav></div>
        <div className="side-bottom"><ShieldCheck size={18}/><strong>Votre espace est protégé</strong>Vos documents sont privés et accessibles uniquement depuis votre compte.</div>
        <button className="nav" onClick={signOut}><span style={{display:"flex",gap:10,alignItems:"center",padding:"10px 12px",color:"#b9c5da"}}><LogOut size={16}/> Déconnexion</span></button>
      </aside>
      <section className="main">
        <header className="topbar"><div className="crumb">Myteck Docs <span style={{color:"#b5bdcb"}}>/</span> <strong>Tableau de bord</strong></div><div className="top-actions"><button className="icon-btn" aria-label="Notifications"><Bell size={17}/></button><div className="avatar">{(user.email ?? "U").slice(0,1).toUpperCase()}</div></div></header>
        <div className="content">
          <div className="welcome"><div><div className="eyebrow">Votre espace de création</div><h1>Bonjour et bienvenue 👋</h1><p>Tout ce dont vous avez besoin pour créer de meilleurs documents.</p></div><div className="welcome-actions"><a className="studio-shortcut" href="/studio"><Sparkles size={16}/> Studio intelligent</a><button className="primary" onClick={()=>void createDocument("document")} disabled={busy}><Plus size={17}/> Nouveau document</button></div></div>
          {notice && <div className="notice" role="status">{notice}</div>}
          <div className="stats">
            <div className="stat"><div><div className="stat-label">Mes documents</div><div className="stat-value">{docs.length}</div></div><div className="stat-icon"><Files size={20}/></div></div>
            <div className="stat"><div><div className="stat-label">En préparation</div><div className="stat-value">{docs.filter(d=>d.status==="draft"||d.status==="processing").length}</div></div><div className="stat-icon"><Clock3 size={20}/></div></div>
            <div className="stat"><div><div className="stat-label">Prêts à utiliser</div><div className="stat-value">{docs.filter(d=>d.status==="ready").length}</div></div><div className="stat-icon"><ShieldCheck size={20}/></div></div>
          </div>
          <div className="section-head"><h2>Créer rapidement</h2><span className="eyebrow">Gagnez du temps</span></div>
          <div className="quick-grid">{quickActions.map(item=><button className="quick-card" key={item.type} onClick={()=>void createDocument(item.type)} disabled={busy}><div className="quick-icon"><item.icon size={19}/></div><strong>{item.title}</strong><span>{item.desc}</span></button>)}</div>
          <div className="section-head" id="documents"><h2>Documents récents</h2><div style={{display:"flex",gap:8,alignItems:"center"}}><Search size={15} color="#8995a9"/><input aria-label="Rechercher un document" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher…" style={{border:0,outline:0,width:130,fontSize:12,background:"transparent"}}/></div></div>
          <div className="docs-panel">{filteredDocs.length ? filteredDocs.map(doc=><a className="doc-row doc-link" href={`/documents/${doc.id}`} key={doc.id}><div className="file-icon"><FileText size={19}/></div><div className="doc-info"><strong>{doc.title}</strong><span>{doc.document_type} · {new Date(doc.created_at).toLocaleDateString("fr-FR")}</span></div><span className="status">{doc.status==="draft"?"Brouillon":doc.status==="ready"?"Prêt":doc.status}</span><ArrowUpRight size={16} color="#8a96a9"/></a>) : <div className="empty"><Sparkles size={24}/><strong>{query ? "Aucun résultat" : "Votre espace est prêt."}</strong>{query ? "Essayez une autre recherche." : "Créez votre premier document pour commencer."}</div>}</div>
        </div>
      </section>
    </main>
  );
}