"use client";
import {useCallback,useEffect,useState} from "react";
import {getSupabase} from "@/lib/supabase";
import Link from "next/link";
import {notifyUser} from "@/lib/notifications";
import {LoaderCircle,LockKeyhole,ArrowRight,AlertCircle} from "lucide-react";
export default function ResetPasswordPage(){
 const supabase=getSupabase();
 const [ready,setReady]=useState(false),[checking,setChecking]=useState(true);
 const [password,setPassword]=useState(""),[confirm,setConfirm]=useState("");
 const [busy,setBusy]=useState(false);
 const setMessage=useCallback((message:string)=>notifyUser(message),[]);
 const [invalid,setInvalid]=useState(false);
 useEffect(()=>{
  if(!supabase){setMessage("Configuration Supabase indisponible.");setInvalid(true);setChecking(false);return;}
  let active=true;
  const validate=async()=>{
   try{
    const url=new URL(window.location.href),code=url.searchParams.get("code"),tokenHash=url.searchParams.get("token_hash"),type=url.searchParams.get("type");
    if(tokenHash&&type==="recovery"){const {error}=await supabase.auth.verifyOtp({token_hash:tokenHash,type:"recovery"});if(error)throw error;url.searchParams.delete("token_hash");url.searchParams.delete("type");window.history.replaceState({},document.title,url.pathname+url.search+url.hash);}
    if(code){const {error}=await supabase.auth.exchangeCodeForSession(code);if(error)throw error;url.searchParams.delete("code");window.history.replaceState({},document.title,url.pathname+url.search+url.hash);}
    const {data,error}=await supabase.auth.getSession();if(error)throw error;if(!active)return;
    if(data.session){setReady(true);setInvalid(false);}
    else{const hash=new URLSearchParams(window.location.hash.replace(/^#/,""));const authError=hash.get("error_description")||hash.get("error");setMessage(authError?authError.replace(/\+/g," "):"Ce lien est invalide ou a expiré. Demandez un nouveau lien depuis la page de connexion.");setInvalid(true);}
   }catch(error){if(!active)return;setMessage(error instanceof Error?error.message:"Impossible de valider ce lien. Demandez-en un nouveau.");setInvalid(true);}
   finally{if(active)setChecking(false);}
  };
  const {data:listener}=supabase.auth.onAuthStateChange((event,session)=>{if(event==="PASSWORD_RECOVERY"&&session){setReady(true);setInvalid(false);setMessage("");}});
  void validate();return()=>{active=false;listener.subscription.unsubscribe();};
 },[supabase]);
 async function submit(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;
  if(password.length<8){setMessage("Le mot de passe doit contenir au moins 8 caractères.");return;}
  if(password!==confirm){setMessage("Les deux mots de passe ne correspondent pas.");return;}
  setBusy(true);setMessage("");const {error}=await supabase.auth.updateUser({password});
  if(error)setMessage(error.message);else{setMessage("Votre mot de passe a été modifié avec succès. Vous pouvez maintenant vous connecter.");await supabase.auth.signOut();setReady(false);setInvalid(false);}
  setBusy(false);
 }
 return <main className="auth-wrap"><section className="auth-form"><div className="form-card">
  <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
  <div className="eyebrow">Sécurité du compte</div><h2>Réinitialiser le mot de passe</h2><p>Choisissez un nouveau mot de passe pour sécuriser votre compte Myteck Docs.</p>
  {checking?<p><LoaderCircle className="spin"/> Vérification du lien sécurisé…</p>:ready?
   <form onSubmit={submit}><div className="field"><label htmlFor="new-password">Nouveau mot de passe</label><input id="new-password" type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required/></div>
    <div className="field"><label htmlFor="confirm-password">Confirmer le mot de passe</label><input id="confirm-password" type="password" minLength={8} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></div>
    <button className="primary" disabled={busy}>{busy?<LoaderCircle className="spin"/>:<LockKeyhole size={16}/>} Enregistrer le nouveau mot de passe <ArrowRight size={16}/></button></form>
  :invalid?<div className="switch-auth"><p><AlertCircle size={16}/> Le lien ne peut pas être utilisé.</p><Link href="/">Retourner à la connexion et demander un nouveau lien</Link></div>
  :<div className="switch-auth">Mot de passe mis à jour. <Link href="/">Se connecter</Link></div>}
  {ready&&<p className="switch-auth"><Link href="/">Annuler et retourner à la connexion</Link></p>}
 </div></section></main>;
}
