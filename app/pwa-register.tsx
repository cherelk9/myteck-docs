"use client";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function PwaRegister() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [offline, setOffline] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installStateReady, setInstallStateReady] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [installMessage, setInstallMessage] = useState("");

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    const displayModes = ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"];
    const modeQueries = displayModes.map(mode => window.matchMedia("(display-mode: " + mode + ")"));
    const isStandalone = () => modeQueries.some(query => query.matches) || nav.standalone === true;

    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setIsAndroid(/android/i.test(navigator.userAgent));
    setInstalled(isStandalone());
    setInstallStateReady(true);

    const onDisplayModeChange = () => {
      if (isStandalone()) setInstalled(true);
    };
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
      setInstallMessage("");
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowGuide(false);
      setInstallMessage("Myteck Docs est installée. Vous pouvez maintenant l’ouvrir depuis l’écran d’accueil ou le tiroir des applications.");
    };
    const onOnline = () => {
      setOffline(false);
      if (window.location.pathname === "/offline.html") window.location.replace("/");
    };
    const onOffline = () => {
      setOffline(true);
      if (window.location.pathname !== "/offline.html") window.location.replace("/offline.html");
    };

    modeQueries.forEach(query => query.addEventListener?.("change", onDisplayModeChange));
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    setOffline(!navigator.onLine);

    if ("serviceWorker" in navigator) {
      const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/" })
        .catch(error => console.error("PWA service worker:", error));
      if (document.readyState === "complete") void register();
      else window.addEventListener("load", register, { once: true });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      modeQueries.forEach(query => query.removeEventListener?.("change", onDisplayModeChange));
    };
  }, []);

  async function install() {
    if (!installEvent) {
      setShowGuide(true);
      return;
    }
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      setInstallEvent(null);
      if (choice.outcome === "accepted") {
        setInstallMessage("Demande acceptée. Finalisez l’installation si Android vous le demande, puis ouvrez Myteck Docs depuis vos applications.");
      } else {
        setInstallMessage("Installation annulée. Vous pourrez réessayer à tout moment.");
      }
    } catch {
      setInstallMessage("L’installation automatique n’est pas disponible dans ce navigateur. Suivez le guide d’installation.");
      setShowGuide(true);
    }
  }

  return <>
    {offline && <div className="pwa-state" role="status">Mode hors connexion · Certaines fonctions nécessitent Internet</div>}
    {installStateReady && !installed && <button className="pwa-install" onClick={() => void install()}><Download size={16}/> Installer Myteck Docs</button>}
    {installMessage && !installed && <div className="pwa-install-message" role="status">{installMessage}</div>}
    {showGuide && installStateReady && !installed && <div className="pwa-guide-backdrop" role="presentation" onClick={() => setShowGuide(false)}>
      <section className="pwa-guide" role="dialog" aria-modal="true" aria-labelledby="pwa-guide-title" onClick={event => event.stopPropagation()}>
        <button className="pwa-guide-close" aria-label="Fermer" onClick={() => setShowGuide(false)}><X size={18}/></button>
        <div className="pwa-guide-icon"><Download size={22}/></div>
        <h2 id="pwa-guide-title">Installer Myteck Docs</h2>
        {isIos ? <>
          <p>Sur iPhone ou iPad, l’installation se fait depuis Safari :</p>
          <ol><li>Ouvrez Myteck Docs dans <strong>Safari</strong>.</li><li>Appuyez sur <strong>Partager</strong> <Share size={15}/>.</li><li>Faites défiler puis choisissez <strong>Sur l’écran d’accueil</strong>.</li><li>Appuyez sur <strong>Ajouter</strong>.</li></ol>
          <p className="pwa-guide-note">L’icône Myteck Docs sera ensuite disponible sur votre écran d’accueil.</p>
        </> : <>
          <p>{isAndroid ? "Sur Android, utilisez Chrome pour installer l’application :" : "Utilisez un navigateur compatible avec les applications web :"}</p>
          <ol><li>Ouvrez Myteck Docs dans <strong>Google Chrome</strong> ou un navigateur compatible.</li><li>Ouvrez le menu du navigateur <strong>⋮</strong>.</li><li>Choisissez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.</li><li>Confirmez l’installation, puis ouvrez Myteck Docs depuis le tiroir des applications.</li></ol>
          <p className="pwa-guide-note">Android demande toujours une confirmation. Aucun site web ne peut imposer une installation silencieuse.</p>
        </>}
        <button className="studio-primary" onClick={() => setShowGuide(false)}>J’ai compris</button>
      </section>
    </div>}
  </>;
}
