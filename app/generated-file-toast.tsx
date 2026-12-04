"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, FileCheck2, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

type ToastData = { id: string; fileName: string; title?: string; message?: string; kind?: "file" | "success" | "error" | "info" };

type AudioContextWindow = Window & { webkitAudioContext?: typeof AudioContext };

export default function GeneratedFileToast() {
  const [item, setItem] = useState<ToastData | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const unlockAudio = () => {
      const AudioContextConstructor = window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
      if (!AudioContextConstructor) return;
      try {
        audioRef.current ??= new AudioContextConstructor();
        void audioRef.current.resume().catch(() => {});
      } catch {
        // Le son reste facultatif si le navigateur ne prend pas Web Audio en charge.
      }
    };

    const playNotificationSound = async () => {
      const context = audioRef.current;
      if (!context) return;
      try {
        if (context.state === "suspended") await context.resume();
        if (context.state !== "running") return;
        const now = context.currentTime;
        [880, 1174.66].forEach((frequency, index) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.setValueAtTime(frequency, now + index * 0.095);
          gain.gain.setValueAtTime(0.0001, now + index * 0.095);
          gain.gain.exponentialRampToValueAtTime(0.075, now + index * 0.095 + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.095 + 0.16);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(now + index * 0.095);
          oscillator.stop(now + index * 0.095 + 0.17);
        });
      } catch {
        // Une notification visuelle reste disponible même si le son est bloqué.
      }
    };

    const receive = (event: Event) => {
      const detail = (event as CustomEvent<ToastData>).detail;
      if (!detail?.id) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (closeRef.current) clearTimeout(closeRef.current);
      setItem({ ...detail, kind: detail.kind ?? "file" });
      setLeaving(false);
      void playNotificationSound();
      timerRef.current = setTimeout(() => setLeaving(true), 5600);
      closeRef.current = setTimeout(() => setItem(null), 6200);
    };

    window.addEventListener("pointerdown", unlockAudio, { passive: true });
    window.addEventListener("touchstart", unlockAudio, { passive: true });
    window.addEventListener("keydown", unlockAudio);

    // Un seul écouteur global gère le son, quelle que soit la page.
    // L'état d'authentification est suivi pour couvrir connexion, déconnexion
    // et changement de compte sans créer de doublons.
    const supabase = getSupabase();
    let removeNotificationChannel: (() => void) | null = null;
    let activeUserId: string | null = null;
    let cancelled = false;
    const authSubscription = supabase?.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user?.id ?? null;
      if (nextUserId === activeUserId) return;
      removeNotificationChannel?.();
      removeNotificationChannel = null;
      activeUserId = nextUserId;
      if (!supabase || !nextUserId) return;
      const channel = supabase.channel("global-notification-sound-" + nextUserId)
        .on("postgres_changes", {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: "user_id=eq." + nextUserId
        }, () => { void playNotificationSound(); })
        .subscribe();
      removeNotificationChannel = () => { void supabase.removeChannel(channel); };
      if (cancelled) removeNotificationChannel();
    });
    const receiveNotice = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; message: string; kind?: "success" | "error" | "info" }>).detail;
      if (!detail?.message) return;
      receive(new CustomEvent<ToastData>("myteck:file-ready", { detail: {
        id: "notice-" + Date.now(), fileName: detail.message,
        title: detail.title ?? (detail.kind === "error" ? "Une erreur est survenue" : detail.kind === "success" ? "Opération réussie" : "Information"),
        message: detail.message, kind: detail.kind ?? "info"
      }}));
    };
    window.addEventListener("myteck:file-ready", receive);
    window.addEventListener("myteck:notify", receiveNotice);
    return () => {
      cancelled = true;
      authSubscription?.data.subscription.unsubscribe();
      removeNotificationChannel?.();
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("myteck:file-ready", receive);
      window.removeEventListener("myteck:notify", receiveNotice);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (closeRef.current) clearTimeout(closeRef.current);
      if (audioRef.current) void audioRef.current.close();
    };
  }, []);

  function dismiss() {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (closeRef.current) clearTimeout(closeRef.current);
    setLeaving(true);
    closeRef.current = setTimeout(() => setItem(null), 220);
  }

  async function download() {
    if (!item) return;
    const db = getSupabase();
    if (!db) return;
    setBusy(true);
    try {
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) throw new Error("Connexion requise.");
      const { data: file, error } = await db.from("generated_files")
        .select("file_name,storage_bucket,storage_path,expires_at")
        .eq("id", item.id).eq("user_id", auth.user.id).single();
      if (error || !file) throw new Error("Fichier introuvable ou accès refusé.");
      if (new Date(file.expires_at).getTime() < Date.now()) throw new Error("Ce fichier a expiré.");
      const { data: signed, error: signedError } = await db.storage.from(file.storage_bucket)
        .createSignedUrl(file.storage_path, 60, { download: file.file_name });
      if (signedError || !signed?.signedUrl) throw new Error("Téléchargement momentanément indisponible.");
      const anchor = document.createElement("a");
      anchor.href = signed.signedUrl;
      anchor.download = file.file_name;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      notifyUser(error instanceof Error ? error.message : "Impossible de télécharger le fichier.", "error", "Téléchargement impossible");
    } finally {
      setBusy(false);
    }
  }

  if (!item) return null;

  return (
    <aside className={"myteck-file-toast" + (leaving ? " is-leaving" : "")} role={item.kind === "error" ? "alert" : "status"} aria-live={item.kind === "error" ? "assertive" : "polite"} aria-atomic="true">
      <span className={"myteck-file-toast-icon is-" + (item.kind ?? "file")} aria-hidden="true">{item.kind === "error" ? <X size={21} /> : item.kind === "success" ? <Check size={21} /> : <FileCheck2 size={21} />}</span>
      <span className="myteck-file-toast-copy">
        <strong>{item.title || "Document prêt"}</strong>
        <small>{item.message || item.fileName}</small>
        <span className="myteck-file-toast-brand"><span /> MYTECK DOCS · CENTRE DOCUMENTAIRE</span>
      </span>
      {item.kind === "file" && <button type="button" className="myteck-file-toast-download" onClick={() => void download()} disabled={busy} aria-label="Télécharger le fichier" title="Télécharger">
        {busy ? <Check size={19} className="myteck-file-toast-download-check" /> : <Download size={20} />}
      </button>}
      <button type="button" className="myteck-file-toast-close" aria-label="Fermer la notification" onClick={dismiss}><X size={17} /></button>
    </aside>
  );
}
