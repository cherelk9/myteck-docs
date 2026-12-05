"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {getSupabase} from "@/lib/supabase";
import {Files,FolderOpen,LayoutTemplate,FileType2,ShieldCheck,LogOut,Bell,Plus,FileText,FileSpreadsheet,FileImage,Search,Trash2,X,CheckCheck,ArrowUpRight,LoaderCircle,Sparkles,Clock3,Download} from "lucide-react";
function getAuthRedirectUrl(path:string){const origin=typeof window!=="undefined"?window.location.origin:(process.env.NEXT_PUBLIC_APP_URL||"https://myteck-docs.cherel-ongouda.workers.dev");return new URL(path,origin).toString();}
type User={id:string;email?:string};
type Doc={id:string;title:string;document_type:string;status:string;created_at:string;storage_path?:string|null};
type Notice={id:string;title:string;message:string;kind:string;read_at:string|null;created_at:string;metadata?:{generated_file_id?:string;[key:string]:unknown}|null};
const actions=[{type:"document",title:"Document vierge",icon:FileText},{type:"spreadsheet",title:"Tableur",icon:FileSpreadsheet},{type:"pdf",title:"PDF",icon:FileImage},{type:"presentation",title:"Présentation",icon:LayoutTemplate}];
export default function Home(){
 const db=getSupabase();
 const [user,setUser]=useState<User|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[signup,setSignup]=useState(false),[forgot,setForgot]=useState(false);
 const [docs,setDocs]=useState<Doc[]>([]),[notifications,setNotifications]=useState<Notice[]>([]),[profileName,setProfileName]=useState(""),[language,setLanguage]=useState("fr");
 const [showNotifications,setShowNotifications]=useState(false),[showProfile,setShowProfile]=useState(false),[selected,setSelected]=useState<string[]>([]),[query,setQuery]=useState(""),[notice,setNotice]=useState(""),[downloadingNotice,setDownloadingNotice]=useState("");
 const audioContextRef=useRef<AudioContext|null>(null);
 async function playNotificationSound(){
  try{
   const AudioContextClass=window.AudioContext;
   if(!AudioContextClass)return;
   if(!audioContextRef.current)audioContextRef.current=new AudioContextClass();
   const context=audioContextRef.current;
   if(context.state==="suspended")await context.resume();
   if(context.state!=="running")return;
   const now=context.currentTime+0.025;
   [659.25,880].forEach((frequency,index)=>{
    const oscillator=context.createOscillator(),gain=context.createGain();
    const start=now+(index===0?0:0.14),duration=index===0?0.16:0.23;
    oscillator.type="sine";
    oscillator.frequency.setValueAtTime(frequency,start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency*1.015,start+duration);
    gain.gain.setValueAtTime(0.0001,start);
    gain.gain.exponentialRampToValueAtTime(0.055,start+0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001,start+duration);
    oscillator.connect(gain);gain.connect(context.destination);
    oscillator.start(start);oscillator.stop(start+duration+0.03);
   });
  }catch(error){console.debug("Son de notification indisponible",error);}
 }
 async function refresh(uid:string){
  if(!db)return;
  const [d,n,p]=await Promise.all([
   db.from("documents").select("id,title,document_type,status,created_at,storage_path").eq("user_id",uid).order("created_at",{ascending:false}).limit(100),
   db.from("notifications").select("id,title,message,kind,metadata,read_at,created_at").eq("user_id",uid).order("created_at",{ascending:false}),
   db.from("profiles").select("full_name,preferred_language").eq("id",uid).maybeSingle()
  ]);
  if(d.data)setDocs(d.data as Doc[]);if(n.data)setNotifications(n.data as Notice[]);
  setProfileName(p.data?.full_name??"");setLanguage(p.data?.preferred_language??"fr");
 }
 useEffect(()=>{
  const unlock=()=>{
   try{
    if(!audioContextRef.current)audioContextRef.current=new window.AudioContext();
    if(audioContextRef.current.state==="suspended")void audioContextRef.current.resume();
   }catch{}
  };
  window.addEventListener("pointerdown",unlock);
  window.addEventListener("touchstart",unlock,{passive:true});
  window.addEventListener("keydown",unlock);
  return ()=>{window.removeEventListener("pointerdown",unlock);window.removeEventListener("touchstart",unlock);window.removeEventListener("keydown",unlock);};
 },[]);
 useEffect(()=>{
  if(!db||!user?.id)return;
  const supabase=db;
  const userId=user.id;
  let cancelled=false;
  async function checkDueDebts(){
   const now=new Date().toISOString();
   const {data:due,error}=await supabase.from("debt_reminders").select("id").eq("user_id",userId).eq("status","pending").lte("reminder_at",now);
   if(error||!due?.length)return;
   let created=false;
   for(const reminder of due){
    if(cancelled)return;
    const {data,error:notifyError}=await supabase.rpc("create_due_debt_notification",{p_reminder_id:reminder.id});
    if(!notifyError&&data===true)created=true;
   }
   if(created)await refresh(userId);
  }
  void checkDueDebts();
  return()=>{cancelled=true;};
 },[db,user?.id]);
 useEffect(()=>{
  if(!db||!user)return;
  const channel=db.channel("user-notifications-"+user.id).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},payload=>{
   if(payload.eventType==="INSERT"){
    const incoming=payload.new as Notice;
    setNotifications(current=>[incoming,...current.filter(item=>item.id!==incoming.id)]);
    // Le son est géré par GeneratedFileToast pour éviter les doublons.
   }else if(payload.eventType==="DELETE"){
    const deleted=payload.old as Partial<Notice>;
    if(deleted.id)setNotifications(current=>current.filter(item=>item.id!==deleted.id));
   }else if(payload.eventType==="UPDATE"){
    const updated=payload.new as Notice;
    setNotifications(current=>current.map(item=>item.id===updated.id?updated:item));
   }
  }).subscribe();
  return ()=>{void db.removeChannel(channel);};
 },[db,user?.id]);
 useEffect(()=>{
  if(!db){setLoading(false);return;}
  db.auth.getUser().then(({data})=>{const u=data.user?{id:data.user.id,email:data.user.email}:null;setUser(u);if(u)void refresh(u.id);setLoading(false);});
  const {data}=db.auth.onAuthStateChange((_e,s)=>{const u=s?.user?{id:s.user.id,email:s.user.email}:null;setUser(u);if(u)void refresh(u.id);else{setDocs([]);setNotifications([]);}});
  return ()=>data.subscription.unsubscribe();
 },[]);
 async function auth(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!db)return;const form=new FormData(e.currentTarget);const formEmail=String(form.get("email")??"").trim().toLowerCase();const formPassword=String(form.get("password")??"");const formName=String(form.get("full_name")??"").trim();setEmail(formEmail);setPassword(formPassword);setName(formName);if(!formEmail){setNotice("Veuillez renseigner votre adresse e-mail.");return;}if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formEmail)){setNotice("Veuillez saisir une adresse e-mail valide.");return;}if(!forgot&&!formPassword){setNotice("Veuillez renseigner votre mot de passe.");return;}if(signup&&formName.length<2){setNotice("Veuillez renseigner votre nom complet.");return;}if(signup&&formPassword.length<8){setNotice("Le mot de passe doit contenir au moins 8 caractères.");return;}setBusy(true);try{const r=signup?await db.auth.signUp({email:formEmail,password:formPassword,options:{data:{full_name:formName},emailRedirectTo:getAuthRedirectUrl("/auth/confirm")}}):await db.auth.signInWithPassword({email:formEmail,password:formPassword});if(r.error){const message=r.error.message;if(!signup&&/invalid login credentials/i.test(message))setNotice("Adresse e-mail ou mot de passe incorrect. Vérifiez vos identifiants ou utilisez « Mot de passe oublié ».");else if(!signup&&/email not confirmed/i.test(message))setNotice("Votre adresse e-mail n’est pas encore confirmée. Ouvrez le message de confirmation envoyé par Myteck Docs.");else setNotice(message);}else if(signup&&!r.data.session){setNotice("Si cette adresse est déjà associée à un compte, connectez-vous ou utilisez « Mot de passe oublié ». Sinon, vérifiez votre boîte e-mail pour confirmer votre inscription.");}else{setNotice("");}}catch(error){setNotice(error instanceof Error?error.message:"Une erreur est survenue. Réessayez.");}finally{setBusy(false);}}
 async function reset(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!db)return;const formEmail=String(new FormData(e.currentTarget).get("email")??"").trim().toLowerCase();setEmail(formEmail);if(!formEmail||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formEmail)){setNotice("Veuillez saisir une adresse e-mail valide.");return;}setBusy(true);try{const {error}=await db.auth.resetPasswordForEmail(formEmail,{redirectTo:getAuthRedirectUrl("/auth/reset-password")});setNotice(error?.message??"Si ce compte existe, un lien de réinitialisation lui a été envoyé.");}catch(error){setNotice(error instanceof Error?error.message:"Impossible d'envoyer le lien. Réessayez.");}finally{setBusy(false);}}
 async function create(type:string){if(!db||!user)return;setBusy(true);const labels:Record<string,string>={document:"Document sans titre",spreadsheet:"Nouveau tableur",pdf:"Nouveau PDF",presentation:"Nouvelle présentation"};const content=type==="spreadsheet"?{sheet:{rows:20,cols:8,cells:{}}}:{blocks:[]};const {data,error}=await db.from("documents").insert({user_id:user.id,title:labels[type],document_type:type,language:"fr",status:"draft",content_json:content}).select("id,title,document_type,status,created_at,storage_path").single();if(error)setNotice(error.message);else if(data){setDocs(x=>[data as Doc,...x]);void refresh(user.id);setNotice("Document créé.");}setBusy(false);}
 async function remove(ids:string[]){if(!db||!user||!ids.length||!confirm("Supprimer définitivement "+ids.length+" fichier(s) ?"))return;setBusy(true);for(const d of docs.filter(x=>ids.includes(x.id)))if(d.storage_path)await db.storage.from("user-documents").remove([d.storage_path]);const {error}=await db.from("documents").delete().in("id",ids).eq("user_id",user.id);if(error)setNotice(error.message);else{setDocs(x=>x.filter(d=>!ids.includes(d.id)));setSelected([]);void refresh(user.id);setNotice("Suppression effectuée.");}setBusy(false);}
 async function saveProfile(e:React.FormEvent){e.preventDefault();if(!db||!user)return;setBusy(true);const {error}=await db.from("profiles").upsert({id:user.id,full_name:profileName,preferred_language:language,updated_at:new Date().toISOString()},{onConflict:"id"});setNotice(error?.message??"Profil enregistré.");setBusy(false);if(!error)setShowProfile(false);}
 async function markRead(id:string){if(!db)return;const at=new Date().toISOString();await db.from("notifications").update({read_at:at}).eq("id",id);setNotifications(x=>x.map(n=>n.id===id?{...n,read_at:at}:n));}
 async function downloadGeneratedFile(item:Notice){
  if(!db||!user)return;
  const fileId=item.metadata?.generated_file_id;
  if(typeof fileId!=="string"){setNotice("Ce document est en cours de préparation. Consultez le centre de téléchargement.");window.location.assign("/telechargements");return;}
  setDownloadingNotice(item.id);
  try{
   const {data:file,error:fileError}=await db.from("generated_files").select("id,file_name,storage_bucket,storage_path,expires_at").eq("id",fileId).eq("user_id",user.id).maybeSingle();
   if(fileError||!file)throw new Error("Fichier introuvable ou accès non autorisé.");
   if(new Date(file.expires_at).getTime()<=Date.now())throw new Error("Ce fichier a expiré. Regénérez-le depuis son espace de gestion.");
   const {data:signed,error:signedError}=await db.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,60,{download:file.file_name});
   if(signedError||!signed?.signedUrl)throw new Error("Le lien sécurisé de téléchargement n’a pas pu être créé.");
   await markRead(item.id);
   window.location.assign(signed.signedUrl);
  }catch(error){setNotice(error instanceof Error?error.message:"Téléchargement impossible.");}
  finally{setDownloadingNotice("");}
 }
 async function markAll(){if(!db||!user)return;const at=new Date().toISOString();await db.from("notifications").update({read_at:at}).eq("user_id",user.id).is("read_at",null);setNotifications(x=>x.map(n=>({...n,read_at:n.read_at??at})));}
 async function deleteNotification(id:string){if(!db||!user)return;const {error}=await db.from("notifications").delete().eq("id",id).eq("user_id",user.id);if(error){setNotice("Impossible de supprimer cette notification : "+error.message);return;}const {data,error:checkError}=await db.from("notifications").select("id,title,message,kind,metadata,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false});if(checkError){setNotice("Suppression effectuée, mais vérification impossible : "+checkError.message);setNotifications(x=>x.filter(n=>n.id!==id));return;}const remaining=(data??[]) as Notice[];setNotifications(remaining);setNotice(remaining.some(n=>n.id===id)?"La notification existe toujours dans la base. Vérifiez les autorisations de suppression.":"Notification supprimée.");}
 async function deleteReadNotifications(){if(!db||!user)return;const ids=notifications.filter(n=>n.read_at).map(n=>n.id);if(!ids.length)return;const {error}=await db.from("notifications").delete().in("id",ids).eq("user_id",user.id);if(error){setNotice("Impossible de supprimer les notifications lues : "+error.message);return;}setNotifications(x=>x.filter(n=>!ids.includes(n.id)));const {data, error:checkError}=await db.from("notifications").select("id,title,message,kind,metadata,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false});if(!checkError&&data)setNotifications(data as Notice[]);}
 async function deleteAllNotifications(){if(!db||!user)return;if(!confirm("Supprimer définitivement toutes les notifications ?"))return;const {error}=await db.from("notifications").delete().eq("user_id",user.id);if(error){setNotice("La suppression a échoué : "+error.message);return;}setNotifications([]);const {data,error:checkError}=await db.from("notifications").select("id,title,message,kind,metadata,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false});if(checkError){setNotice("Notifications supprimées localement, mais vérification impossible : "+checkError.message);return;}if(data?.length){setNotifications(data as Notice[]);setNotice("Certaines notifications sont encore présentes. Vérifiez les règles de suppression de la table notifications.");}else{setNotifications([]);setNotice("Toutes les notifications ont été supprimées. Le compteur est remis à zéro.");}}
 const filtered=useMemo(()=>docs.filter(d=>d.title.toLowerCase().includes(query.toLowerCase())),[docs,query]),unread=notifications.filter(n=>!n.read_at).length;
 if(loading)return <div className="auth-form"><LoaderCircle/> Chargement…</div>;
 if(!user)return <main className="auth-wrap"><section className="auth-art"><div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div><div><div className="eyebrow">L&apos;espace documentaire intelligent</div><h1>Vos idées méritent des documents remarquables.</h1><p>Créez, organisez et retrouvez vos documents dans un espace unique et sécurisé.</p></div><div className="auth-note">© 2026 Myteck Docs · Une solution Myteck</div></section><section className="auth-form"><div className="form-card"><div className="eyebrow">{forgot?"Récupération du compte":signup?"Rejoignez-nous":"Bienvenue"}</div><h2>{forgot?"Mot de passe oublié ?":signup?"Créer votre compte":"Content de vous revoir."}</h2><p>{forgot?"Recevez un lien sécurisé par e-mail.":"Connectez-vous pour retrouver votre espace de travail."}</p>{notice&&<div className="notice">{notice}</div>}<form noValidate onSubmit={forgot?reset:auth}>{signup&&!forgot&&<div className="field"><label htmlFor="auth-full-name">Nom complet</label><input id="auth-full-name" name="full_name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} onInput={e=>setName(e.currentTarget.value)} required/></div>}<div className="field"><label htmlFor="auth-email">Adresse e-mail</label><input id="auth-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} onInput={e=>setEmail(e.currentTarget.value)} required/></div>{!forgot&&<div className="field"><label htmlFor="auth-password">Mot de passe</label><input id="auth-password" name="password" type="password" autoComplete={signup?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} onInput={e=>setPassword(e.currentTarget.value)} minLength={8} required/></div>}<button className="primary" disabled={busy||!db}>{busy?"Patientez…":forgot?"Envoyer le lien":signup?"Créer mon compte":"Se connecter"} <ArrowUpRight size={16}/></button></form><div className="switch-auth">{forgot?<button onClick={()=>setForgot(false)}>Retour à la connexion</button>:<><button onClick={()=>setForgot(true)}>Mot de passe oublié ?</button><br/>{signup?"Déjà inscrit ?":"Vous découvrez Myteck Docs ?"} <button onClick={()=>setSignup(!signup)}>{signup?"Se connecter":"Créer un compte"}</button></>}</div></div></section></main>;
 return <main className="shell"><aside className="sidebar"><div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div><div><div className="nav-label">Espace de travail</div><nav className="nav"><button className="active"><Files size={17}/> Tableau de bord</button><button onClick={()=>document.getElementById("documents")?.scrollIntoView({behavior:"smooth"})}><FolderOpen size={17}/> Mes documents</button><button onClick={()=>window.location.assign("/modeles")}><LayoutTemplate size={17}/> Modèles</button><button onClick={()=>setNotice("Outils PDF bientôt disponibles.")}><FileType2 size={17}/> Outils PDF</button><button onClick={()=>window.location.assign("/gestion")}><FolderOpen size={17}/> Gestion</button><button onClick={()=>window.location.assign("/abonnement")}><ShieldCheck size={17}/> Abonnement</button></nav></div><div className="side-bottom"><ShieldCheck size={18}/><strong>Votre espace est protégé</strong>Vos documents sont privés.</div><button className="nav" onClick={()=>void db?.auth.signOut()}><LogOut size={16}/> Déconnexion</button></aside><section className="main"><header className="topbar"><div className="crumb">Myteck Docs / <strong>Tableau de bord</strong></div><div className="top-actions"><div className="dropdown-wrap"><button className="icon-btn notification-trigger" onClick={()=>{setShowNotifications(v=>!v);setShowProfile(false);}}><Bell size={17}/>{unread>0&&<span className="notification-dot">{unread}</span>}</button>{showNotifications&&typeof document!=="undefined"&&createPortal(<div className="notification-panel" role="dialog" aria-label="Notifications"><div className="panel-head"><strong>Notifications</strong><button aria-label="Fermer les notifications" onClick={()=>setShowNotifications(false)}><X size={16}/></button></div><div className="notification-actions">{unread>0&&<button className="mark-read" onClick={()=>void markAll()}><CheckCheck size={14}/> Tout marquer comme lu</button>}{notifications.some(n=>n.read_at)&&<button className="mark-read" onClick={()=>void deleteReadNotifications()}><Trash2 size={14}/> Supprimer les notifications lues</button>}{notifications.length>0&&<button className="mark-read notification-delete-all" onClick={()=>void deleteAllNotifications()}><Trash2 size={14}/> Supprimer toutes les notifications</button>}</div><div className="notification-list">{notifications.length===0?<p className="panel-empty">Aucune notification.</p>:notifications.map(n=><div className={"notification-row "+(!n.read_at?"unread":"")} key={n.id}><button className="notification-item" onClick={()=>void markRead(n.id)}><span><strong>{n.title}</strong><small>{n.message}</small><time>{new Date(n.created_at).toLocaleString("fr-FR")}</time></span></button>{n.kind==="generated_file"&&<button className="icon-btn" aria-label={"Télécharger "+n.title} title="Télécharger le fichier" disabled={downloadingNotice===n.id} onClick={()=>void downloadGeneratedFile(n)}>{downloadingNotice===n.id?<LoaderCircle size={15}/>:<Download size={15}/>}</button>}<button className="notification-delete" aria-label={"Supprimer la notification "+n.title} title="Supprimer" onClick={()=>void deleteNotification(n.id)}><Trash2 size={15}/></button></div>)}</div><div className="notification-panel-footer"><button onClick={()=>setShowNotifications(false)}>Fermer les notifications</button></div></div>,document.body)}</div><div className="dropdown-wrap"><button className="profile-trigger" aria-label="Ouvrir mon profil" onClick={()=>{setShowProfile(v=>!v);setShowNotifications(false);}}><span className="avatar">{(profileName||user.email||"U").slice(0,1).toUpperCase()}</span><span className="profile-trigger-label">Mon profil</span></button>{showProfile&&<div className="floating-panel profile-panel"><div className="panel-head"><strong>Mon profil</strong><button onClick={()=>setShowProfile(false)}><X size={16}/></button></div><p className="profile-email">{user.email}</p><div className="profile-payment"><span>Statut du paiement</span><strong>À définir</strong><small>Le paiement sera activé lors de l’intégration du service.</small></div><form onSubmit={saveProfile}><label className="field">Nom complet<input value={profileName} onChange={e=>setProfileName(e.target.value)}/></label><label className="field">Langue<select value={language} onChange={e=>setLanguage(e.target.value)}><option value="fr">Français</option><option value="en">English</option><option value="es">Español</option></select></label><button className="primary" disabled={busy}>Enregistrer</button></form><button className="profile-logout" onClick={()=>void db?.auth.signOut()}>Déconnexion</button></div>}</div></div></header><div className="content"><div className="welcome"><div><div className="eyebrow">Votre espace de création</div><h1>Bonjour 👋</h1><p>Tout ce dont vous avez besoin pour créer de meilleurs documents.</p></div><div className="welcome-actions"><a className="studio-shortcut" href="/studio"><Sparkles size={16}/> Studio intelligent</a><a className="studio-shortcut" href="/gestion"><FolderOpen size={16}/> Gestion</a><button className="primary" onClick={()=>void create("document")} disabled={busy}><Plus size={17}/> Nouveau document</button></div></div>{notice&&<div className="notice">{notice}</div>}<div className="stats"><div className="stat"><div><div className="stat-label">Mes documents</div><div className="stat-value">{docs.length}</div></div><Files/></div><div className="stat"><div><div className="stat-label">En préparation</div><div className="stat-value">{docs.filter(d=>d.status==="draft").length}</div></div><Clock3/></div><div className="stat"><div><div className="stat-label">Prêts à utiliser</div><div className="stat-value">{docs.filter(d=>d.status==="ready").length}</div></div><ShieldCheck/></div></div><div className="section-head"><h2>Créer rapidement</h2></div><div className="quick-grid">{actions.map(a=><button className="quick-card" key={a.type} onClick={()=>a.type==="presentation"?window.alert("Cette fonctionnalité n’est pas encore disponible."):void create(a.type)} disabled={busy}><a.icon size={20}/><strong>{a.title}</strong></button>)}</div><div className="section-head" id="documents"><h2>Mes documents</h2><div><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher…"/></div></div>{selected.length>0&&<div className="bulk-toolbar"><span>{selected.length} sélectionné(s)</span><button onClick={()=>void remove(selected)} disabled={busy}><Trash2 size={15}/> Supprimer la sélection</button><button onClick={()=>setSelected([])}><X size={15}/> Annuler</button></div>}<div className="docs-panel">{filtered.length?filtered.map(d=><div className="doc-row" key={d.id}><input className="doc-select" type="checkbox" checked={selected.includes(d.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,d.id]:s.filter(x=>x!==d.id))}/><a className="doc-link doc-main" href={"/documents/"+d.id}><div className="file-icon">{d.document_type==="spreadsheet"?<FileSpreadsheet size={19}/>:<FileText size={19}/>}</div><div className="doc-info"><strong>{d.title}</strong><span>{d.document_type} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</span></div><ArrowUpRight size={16}/></a><button className="delete-one" onClick={()=>void remove([d.id])} disabled={busy} aria-label={"Supprimer "+d.title}><Trash2 size={16}/></button></div>):<div className="empty"><Sparkles size={24}/><strong>{query?"Aucun résultat":"Votre espace est prêt."}</strong></div>}</div></div></section></main>;
}
