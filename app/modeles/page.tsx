"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, BriefcaseBusiness, ClipboardList, GraduationCap, Plus, LoaderCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

const templates=[
  {id:"letter",title:"Lettre professionnelle",category:"Correspondance",description:"Une structure claire pour une demande, une candidature ou une correspondance administrative.",text:"[Ville], le [date]\n\nÀ l’attention de [destinataire]\n[Organisation]\n\nObjet : [objet de la lettre]\n\nMadame, Monsieur,\n\n[Présentez ici le contexte de votre demande et votre objectif.]\n\n[Développez les informations essentielles avec des paragraphes courts et précis.]\n\nJe vous remercie de l’attention portée à ma demande et reste disponible pour tout complément d’information.\n\nVeuillez agréer, Madame, Monsieur, l’expression de mes salutations distinguées.\n\n[Nom et signature]"},
  {id:"report",title:"Rapport structuré",category:"Travail",description:"Un plan de rapport avec contexte, objectifs, méthode, résultats et recommandations.",text:"RAPPORT : [TITRE]\n\n1. CONTEXTE\nPrésentez le contexte et la situation de départ.\n\n2. OBJECTIFS\n- Objectif général\n- Objectifs spécifiques\n\n3. MÉTHODOLOGIE\nDécrivez les étapes, outils et ressources mobilisés.\n\n4. RÉSULTATS ET OBSERVATIONS\nPrésentez les résultats de manière factuelle.\n\n5. DIFFICULTÉS RENCONTRÉES\nDécrivez les difficultés et leurs conséquences.\n\n6. RECOMMANDATIONS\nProposez des actions concrètes et priorisées.\n\n7. CONCLUSION\nRésumez les points essentiels."},
  {id:"meeting",title:"Compte rendu de réunion",category:"Organisation",description:"Gardez une trace des participants, décisions, responsabilités et échéances.",text:"COMPTE RENDU DE RÉUNION\n\nDate : [date]\nHeure : [heure]\nLieu / lien : [lieu]\nAnimateur : [nom]\nRédacteur : [nom]\n\nPARTICIPANTS\n[Liste des participants]\n\nORDRE DU JOUR\n1. [Point 1]\n2. [Point 2]\n3. [Point 3]\n\nÉCHANGES ET DÉCISIONS\n[Résumé des échanges et décisions prises]\n\nACTIONS À RÉALISER\n- Action : [description] · Responsable : [nom] · Échéance : [date]\n\nPROCHAINE RÉUNION\n[Date et heure]"},
  {id:"project",title:"Fiche de projet",category:"Gestion",description:"Définissez le besoin, les livrables, le budget, les risques et le calendrier.",text:"FICHE DE PROJET : [NOM]\n\n1. PROBLÈME / BESOIN\n[Quel besoin le projet doit-il résoudre ?]\n\n2. OBJECTIF GÉNÉRAL\n[Résultat attendu]\n\n3. BÉNÉFICIAIRES\n[Personnes ou organisations concernées]\n\n4. LIVRABLES\n- [Livrable 1]\n- [Livrable 2]\n\n5. RESSOURCES ET BUDGET\n[Ressources humaines, matérielles et financières]\n\n6. CALENDRIER\n[Étapes et dates clés]\n\n7. RISQUES ET MESURES\n[Risques identifiés et solutions]\n\n8. INDICATEURS DE RÉUSSITE\n[Comment mesurer le résultat ?]"}
];

export default function ModelesPage(){
 const db=getSupabase();
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState("");
 const setMessage=(message:string)=>notifyUser(message);
 useEffect(()=>{let active=true;async function check(){if(!db){setReady(true);return;}const {data}=await db.auth.getUser();if(!data.user){window.location.replace("/");return;}if(active)setReady(true);}void check();return()=>{active=false;};},[db]);
 async function handleUseTemplate(item:typeof templates[number]){
  if(!db)return;setBusy(item.id);setMessage("");
  const {data:auth}=await db.auth.getUser();if(!auth.user){window.location.replace("/");return;}
  const {data,error}=await db.from("documents").insert({user_id:auth.user.id,title:item.title,document_type:"document",language:"fr",status:"draft",content_json:{text:item.text,template_id:item.id}}).select("id").single();
  if(error){setMessage(error.message);setBusy("");return;}
  window.location.assign("/documents/"+data.id);
 }
 if(!ready)return <div className="auth-form"><LoaderCircle className="spin"/> Chargement…</div>;
 return <main className="studio-page"><header className="studio-header"><Link href="/" className="studio-back"><ArrowLeft size={17}/> Tableau de bord</Link><div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div><span className="studio-pill">Bibliothèque de modèles</span></header><section className="studio-wrap"><div className="eyebrow">Gagnez du temps</div><h1>Des modèles prêts à personnaliser.</h1><p className="studio-lead">Choisissez une structure, créez votre document puis modifiez librement son contenu.</p><div className="quick-grid">{templates.map((item,index)=><article className="quick-card" key={item.id}><div className="quick-icon">{index===0?<BriefcaseBusiness size={20}/>:index===1?<FileText size={20}/>:index===2?<ClipboardList size={20}/>:<GraduationCap size={20}/>}</div><strong>{item.title}</strong><span>{item.category} · {item.description}</span><button className="studio-primary" onClick={()=>void handleUseTemplate(item)} disabled={!!busy}>{busy===item.id?<LoaderCircle className="spin" size={15}/>:<Plus size={15}/>} Utiliser ce modèle</button></article>)}</div></section></main>;
}
