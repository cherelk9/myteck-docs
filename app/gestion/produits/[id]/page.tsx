"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { ArrowLeft, Package, ShoppingCart, TrendingUp } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

type Product={id:string;name:string;brand:string|null;sku:string|null;category:string|null;unit:string;quantity:number;min_quantity:number;purchase_price:number;sale_price:number;image_url:string|null;company_id:string|null;created_at:string};
const money=(n:number)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(n)||0)+" FCFA";

export default function ProductDetailsPage(){
  const params=useParams<{id:string}>();
  const db=getSupabase();
  const [product,setProduct]=useState<Product|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessageState]=useState("");
  const setMessage=useCallback((value:string)=>{setMessageState(value);notifyUser(value);},[]);
  const load=useCallback(async()=>{
    if(!db||!params.id)return;
    const {data:userData}=await db.auth.getUser();
    if(!userData.user){setMessage("Connectez-vous pour consulter ce produit.");setLoading(false);return;}
    const {data,error}=await db.from("products").select("id,name,brand,sku,category,unit,quantity,min_quantity,purchase_price,sale_price,image_url,company_id,created_at").eq("id",params.id).eq("user_id",userData.user.id).single();
    if(error||!data){setMessage("Produit introuvable ou accès refusé.");setLoading(false);return;}
    let imageUrl:string|null=null;
    if(data.image_url){const bucket=data.company_id?"company-product-images":"product-images";const signed=await db.storage.from(bucket).createSignedUrl(data.image_url,3600);imageUrl=signed.data?.signedUrl??null;}
    setProduct({...data,image_url:imageUrl} as Product);setLoading(false);
  },[db,params.id]);
  useEffect(()=>{void load();},[load]);
  async function sell(){
    if(!db||!product)return;
    const raw=window.prompt("Quantité vendue (stock disponible : "+product.quantity+")");
    if(raw===null)return;
    const quantity=Number(raw);
    if(!Number.isFinite(quantity)||quantity<=0){setMessage("Saisissez une quantité valide.");return;}
    setBusy(true);
    const {data,error}=await db.rpc("record_personal_product_sale",{p_product_id:product.id,p_quantity:quantity,p_reference:null});
    if(error){setMessage(error.message);setBusy(false);return;}
    const result=data as {revenue:number;profit:number;remaining_stock:number};
    setMessage("Vente enregistrée. Recette : "+money(result.revenue)+" · Gain brut : "+money(result.profit)+" · Stock restant : "+result.remaining_stock);
    await load();setBusy(false);
  }
  if(loading)return <main className="studio-shell"><section className="studio-card">Chargement du produit…</section></main>;
  if(!product)return <main className="studio-shell"><section className="studio-card"><p>{message}</p><Link href="/gestion">Retour à la gestion</Link></section></main>;
  return <main className="studio-shell">
    <div className="studio-card">
      <Link href="/gestion" className="studio-secondary"><ArrowLeft size={16}/> Retour à la gestion</Link>
      <div className="studio-card-title"><div><h1>{product.name}</h1><p>Fiche détaillée du produit et état du stock.</p></div><Package size={24}/></div>
      {product.image_url?<Image src={product.image_url} alt={product.name} width={900} height={700} unoptimized style={{display:"block",width:"100%",maxWidth:520,height:"auto",maxHeight:420,objectFit:"contain",borderRadius:18,margin:"18px auto",background:"var(--surface-muted,#f3f4f6)"}}/>:<div className="file-icon" style={{height:180,display:"grid",placeItems:"center"}}><Package size={44}/></div>}
      <div className="cv-fields">
        <div><small>Marque</small><strong>{product.brand||"Non renseignée"}</strong></div><div><small>Référence</small><strong>{product.sku||"Non renseignée"}</strong></div>
        <div><small>Catégorie</small><strong>{product.category||"Non renseignée"}</strong></div>
        <div><small>Quantité en stock</small><strong>{product.quantity} {product.unit}</strong></div>
        <div><small>Seuil d’alerte</small><strong>{product.min_quantity} {product.unit}</strong></div>
        <div><small>Prix d’achat unitaire</small><strong>{money(product.purchase_price)}</strong></div>
        <div><small>Prix de vente unitaire</small><strong>{money(product.sale_price)}</strong></div>
        <div><small>Marge brute unitaire estimée</small><strong>{money(product.sale_price-product.purchase_price)}</strong></div>
        <div><small>Valeur potentielle du stock au prix de vente</small><strong>{money(product.quantity*product.sale_price)}</strong></div>
      </div>
      {Number(product.quantity)<=Number(product.min_quantity)&&<p className="status">Attention : le stock a atteint ou dépassé son seuil minimum.</p>}
      <button type="button" className="studio-primary" disabled={busy||Number(product.quantity)<=0} onClick={()=>void sell()}><ShoppingCart size={17}/> Enregistrer une vente</button>
      <p className="studio-muted"><TrendingUp size={15}/> La vente diminue le stock et ajoute automatiquement la recette à la caisse du jour.</p>
    </div>
  </main>;
}
