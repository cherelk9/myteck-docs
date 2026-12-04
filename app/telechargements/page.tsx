"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileText, LoaderCircle, RefreshCw, Clock3 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

type GeneratedFile = { id: string; file_name: string; storage_bucket: string; storage_path: string; mime_type: string; size_bytes: number; expires_at: string; created_at: string };
type FileNotice = { id: string; title: string; message: string; metadata: Record<string, unknown> | null; created_at: string };

const sizeLabel = (bytes: number) => bytes < 1024 ? bytes + " o" : bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + " Ko" : (bytes / (1024 * 1024)).toFixed(1) + " Mo";

export default function DownloadsPage() {
  const db = getSupabase();
  const [files, setFiles] = useState<GeneratedFile[]>([]);
  const [notices, setNotices] = useState<FileNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const setMessage = useCallback((message: string) => notifyUser(message), []);

  const load = useCallback(async () => {
    if (!db) { setMessage("Connexion indisponible."); setLoading(false); return; }
    const { data: auth, error: authError } = await db.auth.getUser();
    if (authError || !auth.user) { window.location.replace("/"); return; }
    const [{ data, error }, { data: noticeData }] = await Promise.all([
      db.from("generated_files").select("id,file_name,storage_bucket,storage_path,mime_type,size_bytes,expires_at,created_at").order("created_at", { ascending: false }).limit(100),
      db.from("notifications").select("id,title,message,metadata,created_at").eq("kind", "generated_file").order("created_at", { ascending: false }).limit(50)
    ]);
    if (error) setMessage("Impossible de charger les fichiers : " + error.message);
    else setFiles((data ?? []) as GeneratedFile[]);
    setNotices((noticeData ?? []) as FileNotice[]);
    setLoading(false);
  }, [db]);

  useEffect(() => { void load(); }, [load]);

  async function downloadFile(file: GeneratedFile) {
    if (!db) return;
    if (new Date(file.expires_at).getTime() <= Date.now()) { setMessage("Ce fichier a expiré. Il faut le générer à nouveau."); return; }
    setBusyId(file.id); setMessage("");
    const { data, error } = await db.storage.from(file.storage_bucket).createSignedUrl(file.storage_path, 60, { download: file.file_name });
    if (error || !data?.signedUrl) setMessage("Téléchargement impossible : " + (error?.message ?? "lien indisponible."));
    else window.location.assign(data.signedUrl);
    setBusyId("");
  }

  if (loading) return <div className="auth-form"><LoaderCircle className="spin" /> Chargement des fichiers…</div>;

  return <main className="studio-page">
    <header className="studio-header">
      <Link href="/gestion" className="studio-back"><ArrowLeft size={17} /> Gestion</Link>
      <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
      <button className="studio-secondary" onClick={() => { setLoading(true); void load(); }}><RefreshCw size={15} /> Actualiser</button>
    </header>
    <section className="studio-wrap">
      <div className="eyebrow">Vos documents générés</div>
      <h1>Centre de téléchargement</h1>
      <p className="studio-lead">Retrouvez les fichiers générés et téléchargez-les directement sur votre appareil. Les fichiers sont conservés pendant 30 jours.</p>
      {notices.length > 0 && <section className="studio-card">
        <div className="studio-card-title"><div><h2>Notifications de fichiers</h2><p>Téléchargez un fichier directement depuis sa notification.</p></div><Clock3 /></div>
        <div className="docs-panel">{notices.map(notice => {
          const fileId = typeof notice.metadata?.generated_file_id === "string" ? notice.metadata.generated_file_id : "";
          const file = files.find(item => item.id === fileId);
          return <div className="doc-row" key={notice.id}>
            <div className="file-icon"><FileText size={18} /></div>
            <div className="doc-info"><strong>{notice.title}</strong><span>{notice.message} · {new Date(notice.created_at).toLocaleString("fr-FR")}</span></div>
            {file && <button className="studio-primary" disabled={new Date(file.expires_at).getTime() <= Date.now() || busyId === file.id} onClick={() => void downloadFile(file)}><Download size={15} /> Télécharger</button>}
          </div>;
        })}</div>
      </section>}

      <section className="studio-card">
        <div className="studio-card-title"><div><h2>Fichiers disponibles</h2><p>{files.length} fichier(s) enregistré(s)</p></div><Download /></div>
        <div className="docs-panel">
          {files.map(file => {
            const expired = new Date(file.expires_at).getTime() <= Date.now();
            return <div className="doc-row" key={file.id}>
              <div className="file-icon"><FileText size={19} /></div>
              <div className="doc-info"><strong>{file.file_name}</strong><span>{sizeLabel(Number(file.size_bytes))} · {new Date(file.created_at).toLocaleString("fr-FR")} · Expire le {new Date(file.expires_at).toLocaleDateString("fr-FR")}</span></div>
              <button className="studio-primary" disabled={expired || busyId === file.id} onClick={() => void downloadFile(file)}>
                {busyId === file.id ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
                {expired ? "Expiré" : "Télécharger"}
              </button>
            </div>;
          })}
          {files.length === 0 && <p className="empty"><Clock3 size={22} /><strong>Aucun fichier pour le moment.</strong>Les prochaines factures générées apparaîtront ici.</p>}
        </div>
      </section>
    </section>
  </main>;
}
