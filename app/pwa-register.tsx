"use client";
import { useEffect, useState } from "react";
import { Download, Share, PlusSquare, X } from "lucide-react";
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export default function PwaRegister() {
  const [installEvent,setInstallEvent]=useState<InstallPromptEvent|null>(null);
  const [offline,setOffline]=useState(false);
  const [showGuide,setShowGuide]=useState(false);
  const [installed,setInstalled]=useState(false);
  const [installStateReady,setInstallStateReady]=useState(false);
  const [isIos,setIsIos]=useState(false);
  useEffect(()=>{
    const nav=navigator as Navigator & {standalone?:boolean;getInstalledRelatedApps?:()=>Promise<unknown[]>};
    const displayModes=["standalone","fullscreen","minimal-ui","window-controls-overlay"];
    const modeQueries=displayModes.map(mode=>window.matchMedia("(display-mode: "+mode+")"));
    const isStandalone=()=>modeQueries.some(query=>query.matches)||nav.standalone===true;
    const syncInstallState=()=>{if(isStandalone()){setInstalled(true);try{localStorage.setItem("myteck-docs-installed","1");}catch{}}};
    syncInstallState();
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const savedInstallFlag=(()=>{try{return localStorage.getItem("myteck-docs-installed")==="1";}catch{return false;}})();
    if(savedInstallFlag)setInstalled(true);
    if(!isStandalone()&&nav.getInstalledRelatedApps){
      void nav.getInstalledRelatedApps().then(apps=>{if(apps.length){setInstalled(true);try{localStorage.setItem("myteck-docs-installed","1");}catch{}}}).catch(()=>{}).finally(()=>setInstallStateReady(true));
    }else{
      setInstallStateReady(true);
    }
    const onDisplayModeChange=()=>syncInstallState();
    modeQueries.forEach(query=>query.addEventListener?.("change",onDisplayModeChange));
    const onInstall=(event:Event)=>{event.preventDefault();setInstallEvent(event as InstallPromptEvent);};
    const onInstalled=()=>{setInstalled(true);try{localStorage.setItem("myteck-docs-installed","1");}catch{}setInstallEvent(null);setShowGuide(false);};
    const onOnline=()=>{setOffline(false);if(window.location.pathname==="/offline.html")window.location.replace("/");};const onOffline=()=>{setOffline(true);if(window.location.pathname!=="/offline.html")window.location.replace("/offline.html");};
    window.addEventListener("beforeinstallprompt",onInstall);window.addEventListener("appinstalled",onInstalled);
    window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);setOffline(!navigator.onLine);
    if("serviceWorker" in navigator){const register=()=>navigator.serviceWorker.register("/sw.js").catch(error=>console.error("PWA service worker:",error));if(document.readyState==="complete")void register();else window.addEventListener("load",register,{once:true});}
    return()=>{window.removeEventListener("beforeinstallprompt",onInstall);window.removeEventListener("appinstalled",onInstalled);window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);modeQueries.forEach(query=>query.removeEventListener?.("change",onDisplayModeChange));};
  },[]);
  async function install(){if(installEvent){await installEvent.prompt();const choice=await installEvent.userChoice;if(choice.outcome==="accepted"){setInstallEvent(null);setInstalled(true);}return;}setShowGuide(true);}
  return <>
    {offline&&<div className="pwa-state" role="status">Mode hors connexion · Certaines fonctions nécessitent Internet</div>}
    {installStateReady&&!installed&&<button className="pwa-install" onClick={()=>void install()}><Download size={16}/> Installer Myteck Docs</button>}
    {showGuide&&installStateReady&&!installed&&<div className="pwa-guide-backdrop" role="presentation" onClick={()=>setShowGuide(false)}><section className="pwa-guide" role="dialog" aria-modal="true" aria-labelledby="pwa-guide-title" onClick={e=>e.stopPropagation()}><button className="pwa-guide-close" aria-label="Fermer" onClick={()=>setShowGuide(false)}><X size={18}/></button><div className="pwa-guide-icon"><Download size={22}/></div><h2 id="pwa-guide-title">Installer Myteck Docs</h2>{isIos?<><p>Sur iPhone ou iPad, l’installation se fait depuis Safari :</p><ol><li>Ouvrez Myteck Docs dans <strong>Safari</strong>.</li><li>Appuyez sur <strong>Partager</strong> <Share size={15}/>.</li><li>Faites défiler puis choisissez <strong>Sur l’écran d’accueil</strong>.</li><li>Appuyez sur <strong>Ajouter</strong>.</li></ol><p className="pwa-guide-note">L’icône Myteck Docs sera ensuite disponible sur votre écran d’accueil.</p></>:<><p>Pour installer l’application, ouvrez le menu de votre navigateur et choisissez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.</p><p className="pwa-guide-note">Si cette option n’apparaît pas, essayez avec Chrome ou Edge à jour.</p></>}<button className="studio-primary" onClick={()=>setShowGuide(false)}>J’ai compris</button></section></div>}
  </>;
}