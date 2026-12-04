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
    const {data,error}=await db.from("products").select("id,name,brand,sku,category,unit,quantity,min_quantity,purchase_price,sale_price,image_url,company_id,created_at").eq("id",params.id).maybeSingle();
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
    if (product.company_id) {
      const { data, error } = await db.rpc("record_company_sale_v2", {
        p_company_id: product.company_id,
        p_items: [{ product_id: product.id, quantity }],
        p_idempotency_key: crypto.randomUUID(),
        p_customer_name: null,
        p_customer_phone: null,
        p_payment_method: "cash",
        p_payment_reference: null,
        p_amount_paid: 0
      });
      if (error) { setMessage(error.message); setBusy(false); return; }
      const result = data as { total?: number; sale_number?: string };
      setMessage("Vente enregistrée dans la boutique : " + (result.sale_number ?? "") + " · " + money(Number(result.total)) + ". Le stock partagé a été mis à jour.");
    } else {
      const {data,error}=await db.rpc("record_personal_product_sale",{p_product_id:product.id,p_quantity:quantity,p_reference:null});
      if(error){setMessage(error.message);setBusy(false);return;}
      const result=data as {revenue:number;profit:number;remaining_stock:number};
      setMessage("Vente enregistrée. Recette : "+money(result.revenue)+" · Gain brut : "+money(result.profit)+" · Stock restant : "+result.remaining_stock);
    }
    await load();setBusy(false);
  }
  if(loading)return <main className="studio-shell"><section className="studio-card">Chargement du produit…</section></main>;
  if(!product)return <main className="studio-shell"><section className="studio-card"><p>{message}</p><Link href="/gestion">Retour à la gestion</Link></section></main>;
  return <main className="product-detail-page">
    <div className="product-detail-container">
      <Link href="/gestion" className="product-back-link"><ArrowLeft size={17}/> Retour à la gestion</Link>
      <section className="product-detail-hero">
        <div className="product-detail-visual">
          {product.image_url ? <Image src={product.image_url} alt={product.name} width={1000} height={800} unoptimized className="product-detail-image"/> : <div className="product-detail-placeholder"><Package size={58}/><span>Aucune photo disponible</span></div>}
        </div>
        <div className="product-detail-summary">
          <span className="product-detail-eyebrow">{product.company_id ? "Stock de la boutique" : "Stock personnel"}</span>
          <h1>{product.name}</h1>
          <p className="product-detail-description">{product.brand || product.category || "Fiche produit"}{product.sku ? " · Réf. "+product.sku : ""}</p>
          <div className="product-detail-price">{money(product.sale_price)} <small>Prix de vente</small></div>
          <div className="product-stock-badge"><span className={Number(product.quantity)<=Number(product.min_quantity)?"low":""}></span>{product.quantity} {product.unit} en stock</div>
          <button type="button" className="studio-primary product-sell-button" disabled={busy||Number(product.quantity)<=0} onClick={()=>void sell()}><ShoppingCart size={18}/>{busy?"Enregistrement…":"Enregistrer une vente"}</button>
          <p className="product-detail-note"><TrendingUp size={16}/> La vente est enregistrée dans l’historique et la quantité disponible est actualisée automatiquement.</p>
        </div>
      </section>
      <section className="product-detail-card">
        <div className="product-detail-section-heading"><div><span>INFORMATIONS</span><h2>Détails du produit</h2><p>Retrouvez les informations essentielles dans une présentation claire.</p></div><Package size={22}/></div>
        <div className="product-detail-grid">
          <div className="product-detail-field"><span>Marque</span><strong>{product.brand||"Non renseignée"}</strong></div>
          <div className="product-detail-field"><span>Référence</span><strong>{product.sku||"Non renseignée"}</strong></div>
          <div className="product-detail-field"><span>Catégorie</span><strong>{product.category||"Non renseignée"}</strong></div>
          <div className="product-detail-field"><span>Unité</span><strong>{product.unit}</strong></div>
          <div className="product-detail-field"><span>Quantité en stock</span><strong>{product.quantity} {product.unit}</strong></div>
          <div className="product-detail-field"><span>Seuil d’alerte</span><strong>{product.min_quantity} {product.unit}</strong></div>
          <div className="product-detail-field"><span>Prix d’achat unitaire</span><strong>{money(product.purchase_price)}</strong></div>
          <div className="product-detail-field"><span>Prix de vente unitaire</span><strong>{money(product.sale_price)}</strong></div>
          <div className="product-detail-field"><span>Marge brute unitaire estimée</span><strong>{money(product.sale_price-product.purchase_price)}</strong></div>
          <div className="product-detail-field"><span>Valeur du stock au prix de vente</span><strong>{money(product.quantity*product.sale_price)}</strong></div>
        </div>
        {Number(product.quantity)<=Number(product.min_quantity)&&<p className="product-detail-warning">Le stock a atteint ou dépassé son seuil minimum. Pensez à le réapprovisionner.</p>}
      </section>
    </div>
  </main>;
}
