"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Building2, Package, ShoppingCart, Users, RefreshCw, Plus, LoaderCircle, ShieldCheck, Download, FileText, Crown, UserRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

type Company = { id: string; name: string; owner_id: string };
type Product = { id: string; name: string; sku: string | null; quantity: number; sale_price: number; unit: string; image_url?: string | null };
type Sale = { id: string; sale_number: string; seller_id: string; total: number; status: string; created_at: string; invoice_id?: string | null };
type Quote = { id: string; invoice_number: string; total: number; status: string; issue_date: string };
type Membership = { user_id: string; role: "owner" | "director" | "seller"; active: boolean };
type SellerMember = { id: string; name: string; role: "owner" | "director" | "seller"; active: boolean; phone: string | null; login_email: string | null; created_at: string; deleted_at: string | null };
type SellerCredentials = { email: string; password: string };

const money = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(n) || 0) + " FCFA";

export default function CompanySalesPage() {
  const db = getSupabase();
  const [userId, setUserId] = useState("");
  const [company, setCompany] = useState<Company | null>(null);
  const [role, setRole] = useState<Membership["role"] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [members, setMembers] = useState<SellerMember[]>([]);
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [sellerCredentials, setSellerCredentials] = useState<SellerCredentials | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const setMessage = useCallback((message: string) => notifyUser(message), []);
  const [companyName, setCompanyName] = useState("");
  const [productName, setProductName] = useState("");
  const [productSku, setProductSku] = useState("");
  const [productQty, setProductQty] = useState("0");
  const [productPrice, setProductPrice] = useState("0");
  const [productImage, setProductImage] = useState<File | null>(null);
  const productImageRef = useRef<HTMLInputElement>(null);
  const [restockProduct, setRestockProduct] = useState("");
  const [restockQuantity, setRestockQuantity] = useState("1");
  const [restockUnitCost, setRestockUnitCost] = useState("0");
  const [restockReference, setRestockReference] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [cart, setCart] = useState<Array<{ product_id: string; quantity: number }>>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const [amountPaid, setAmountPaid] = useState("0");
  const [saleRequestKey, setSaleRequestKey] = useState<string | null>(null);

  const loadCompany = useCallback(async (uid: string) => {
    if (!db) return;
    const { data: membership, error: membershipError } = await db
      .from("company_memberships").select("company_id,role,active").eq("user_id", uid).eq("active", true).limit(1).maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership) { setCompany(null); setRole(null); setProducts([]); setSales([]); setQuotes([]); setMembers([]); return; }
    const [{ data: c, error: ce }, { data: p, error: pe }, { data: s, error: se }, { data: q, error: qe }] = await Promise.all([
      db.from("companies").select("id,name,owner_id").eq("id", membership.company_id).single(),
      db.from("products").select("id,name,sku,quantity,sale_price,unit,image_url").eq("company_id", membership.company_id).eq("active", true).order("name"),
      db.from("company_sales").select("id,sale_number,seller_id,total,status,created_at,invoice_id").eq("company_id", membership.company_id).order("created_at", { ascending: false }).limit(100),
      db.from("invoices").select("id,invoice_number,total,status,issue_date").eq("company_id", membership.company_id).eq("document_type", "quote").order("created_at", { ascending: false }).limit(100)
    ]);
    if (ce || pe || se || qe) throw ce || pe || se || qe;
    setCompany(c as Company);
    setRole(membership.role);
    const productsWithImages = await Promise.all(((p ?? []) as Product[]).map(async product => {
      if (!product.image_url) return product;
      const { data: signed } = await db.storage.from("company-product-images").createSignedUrl(product.image_url, 3600);
      return { ...product, image_url: signed?.signedUrl ?? null };
    }));
    setProducts(productsWithImages);
    setSales((s ?? []) as Sale[]);
    setQuotes((q ?? []) as Quote[]);
    if (membership.role === "owner") {
      const { data: memberData, error: memberError } = await db.functions.invoke("seller-admin", { body: { action: "list", company_id: membership.company_id } });
      if (memberError) throw memberError;
      setMembers((memberData?.members ?? []) as SellerMember[]);
    } else setMembers([]);
  }, [db]);

  const refresh = useCallback(async () => {
    if (!db) return;
    const { data, error } = await db.auth.getUser();
    if (error || !data.user) { window.location.replace("/"); return; }
    setUserId(data.user.id);
    try { await loadCompany(data.user.id); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Impossible de charger l’espace entreprise."); }
    finally { setLoading(false); }
  }, [db, loadCompany]);

  useEffect(() => { void refresh(); }, [refresh]);

  const canManageSellers = role === "owner";
  const canAddProducts = role === "owner" || role === "director" || role === "seller";
  const cartTotal = useMemo(() => cart.reduce((sum, line) => {
    const product = products.find(p => p.id === line.product_id);
    return sum + (product ? Number(product.sale_price) * line.quantity : 0);
  }, 0), [cart, products]);

  async function createCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !companyName.trim()) return;
    setBusy(true); setMessage("");
    const { error } = await db.rpc("create_company_workspace", { p_name: companyName.trim() });
    if (error) setMessage(error.message);
    else { setCompanyName(""); setMessage("Espace entreprise créé. Votre stock personnel existant a été rattaché à cet espace."); await refresh(); }
    setBusy(false);
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !company || !memberName.trim() || !memberPhone.trim()) return;
    setBusy(true); setMessage(""); setSellerCredentials(null);
    const { data, error } = await db.functions.invoke("seller-admin", {
      body: { action: "create", company_id: company.id, name: memberName.trim(), phone: memberPhone.trim() }
    });
    if (error) setMessage(error.message || "Impossible de créer le compte vendeur.");
    else if (data?.credentials?.email && data?.credentials?.password) {
      setSellerCredentials(data.credentials as SellerCredentials);
      setMemberName(""); setMemberPhone("");
      setMessage("Compte vendeur créé. Copiez les identifiants maintenant : le mot de passe ne sera plus affiché ensuite.");
      await refresh();
    } else setMessage(data?.error || "La création du compte n’a pas abouti.");
    setBusy(false);
  }

  async function removeMember(member: SellerMember) {
    if (!db || !company || !confirm("Supprimer définitivement l’accès de " + member.name + " à cette boutique ? Ses anciennes ventes et factures seront conservées.")) return;
    setBusy(true); setMessage("");
    const { data, error } = await db.functions.invoke("seller-admin", {
      body: { action: "remove", company_id: company.id, user_id: member.id }
    });
    if (error || !data?.success) setMessage(data?.error || error?.message || "La suppression a échoué.");
    else { setMessage(data?.warning || ("Accès de " + member.name + " révoqué définitivement.")); await refresh(); }
    setBusy(false);
  }

  async function resetMemberPassword(member: SellerMember) {
    if (!db || !company || !confirm("Générer un nouveau mot de passe pour " + member.name + " ? L’ancien mot de passe ne fonctionnera plus.")) return;
    setBusy(true); setMessage(""); setSellerCredentials(null);
    const { data, error } = await db.functions.invoke("seller-admin", {
      body: { action: "reset", company_id: company.id, user_id: member.id }
    });
    if (error || !data?.credentials) setMessage(data?.error || error?.message || "Le renouvellement a échoué.");
    else setSellerCredentials(data.credentials as SellerCredentials);
    setBusy(false);
  }

  async function restockStock(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !company || !restockProduct) return;
    const qty = Number(restockQuantity);
    const cost = Number(restockUnitCost);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) {
      setMessage("Vérifiez la quantité et le coût unitaire.");
      return;
    }
    setBusy(true); setMessage("");
    const { data, error } = await db.rpc("add_company_stock", {
      p_company_id: company.id, p_product_id: restockProduct,
      p_quantity: qty, p_unit_cost: cost,
      p_reference: restockReference.trim() || null, p_notes: null
    });
    if (error) setMessage(error.message);
    else {
      const result = data as { product_name?: string; new_quantity?: number };
      setMessage("Stock réapprovisionné : " + (result.product_name ?? "Produit") + " — nouvelle quantité : " + result.new_quantity);
      setRestockQuantity("1"); setRestockUnitCost("0"); setRestockReference("");
      await refresh();
    }
    setBusy(false);
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !company || !userId || !canAddProducts) return;
    const qty = Number(productQty), price = Number(productPrice);
    if (!productName.trim() || !Number.isFinite(qty) || qty < 0 || !Number.isFinite(price) || price < 0) { setMessage("Vérifiez le nom, le stock et le prix."); return; }
    if (productImage && (!["image/jpeg","image/png","image/webp"].includes(productImage.type) || productImage.size > 5 * 1024 * 1024)) {
      setMessage("L’image doit être au format JPG, PNG ou WebP et ne pas dépasser 5 Mo."); return;
    }
    setBusy(true); setMessage("");
    let imagePath: string | null = null;
    if (productImage) {
      const extension = productImage.type === "image/png" ? "png" : productImage.type === "image/webp" ? "webp" : "jpg";
      imagePath = company.id + "/" + userId + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await db.storage.from("company-product-images").upload(imagePath, productImage, { contentType: productImage.type, upsert: false });
      if (uploadError) { setMessage("Impossible d’envoyer l’image : " + uploadError.message); setBusy(false); return; }
    }
    const { error } = await db.from("products").insert({
      user_id: userId, company_id: company.id, name: productName.trim(), sku: productSku.trim() || null,
      quantity: qty, sale_price: price, purchase_price: 0, min_quantity: 0, active: true, image_url: imagePath
    });
    if (error && imagePath) await db.storage.from("company-product-images").remove([imagePath]);
    setMessage(error ? error.message : "Produit ajouté au stock commun.");
    if (!error) { setProductName(""); setProductSku(""); setProductQty("0"); setProductPrice("0"); setProductImage(null); if (productImageRef.current) productImageRef.current.value = ""; await refresh(); }
    setBusy(false);
  }

  function addToCart(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(quantity);
    const product = products.find(p => p.id === selectedProduct);
    if (!product || !Number.isFinite(qty) || qty <= 0) { setMessage("Choisissez un produit et une quantité valides."); return; }
    const already = cart.filter(x => x.product_id === product.id).reduce((sum, x) => sum + x.quantity, 0);
    if (already + qty > Number(product.quantity)) { setMessage("La quantité demandée dépasse le stock disponible."); return; }
    setCart(old => [...old, { product_id: product.id, quantity: qty }]);
    setSaleRequestKey(null);
    setQuantity("1"); setMessage("");
  }

  async function downloadInvoice(sale: Sale) {
    if (!db) return;
    const { data: session } = await db.auth.getSession();
    const token = session.session?.access_token;
    if (!token) { setMessage("Votre session a expiré. Reconnectez-vous."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/company-sales/" + sale.id + "/invoice", {
        method: "GET",
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        setMessage(payload.error ?? "La facture n'a pas pu être téléchargée.");
      } else {
        const blob = await response.blob();
        const fileId = response.headers.get("x-generated-file-id");
        const fileName = response.headers.get("x-generated-file-name") ?? ("Facture-" + sale.sale_number + ".pdf");
        if (fileId) window.dispatchEvent(new CustomEvent("myteck:file-ready", { detail: { id: fileId, fileName, title: "Votre facture est prête", message: fileName + " a été exportée avec succès." } }));
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "Facture-" + sale.sale_number + ".pdf";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        if (!fileId) setMessage("Facture téléchargée.");
      }
    } catch {
      setMessage("Connexion interrompue pendant le téléchargement de la facture.");
    } finally { setBusy(false); }
  }

  async function downloadQuote(quote: Quote) {
    if (!db) return;
    const { data: session } = await db.auth.getSession();
    const token = session.session?.access_token;
    if (!token) { setMessage("Votre session a expiré. Reconnectez-vous."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/company-quotes/" + quote.id + "/pdf", {
        method: "GET", headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        setMessage(payload.error ?? "Le devis n'a pas pu être téléchargé.");
      } else {
        const blob = await response.blob();
        const fileName = response.headers.get("x-generated-file-name") ?? ("Devis-" + quote.invoice_number + ".pdf");
        const fileId = response.headers.get("x-generated-file-id");
        if (fileId) window.dispatchEvent(new CustomEvent("myteck:file-ready", { detail: { id: fileId, fileName, title: "Votre devis est prêt", message: fileName + " a été exporté avec succès." } }));
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = fileName;
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } catch { setMessage("Connexion interrompue pendant le téléchargement du devis."); }
    finally { setBusy(false); }
  }

  async function createQuote() {
    if (!db || !company || !cart.length) return;
    setBusy(true); setMessage("");
    const { data, error } = await db.rpc("record_company_quote", {
      p_company_id: company.id, p_items: cart,
      p_customer_name: customerName.trim() || null,
      p_customer_phone: customerPhone.trim() || null
    });
    if (error) setMessage(error.message);
    else {
      const result = data as { quote_number?: string; total?: number };
      setMessage("Devis enregistré : " + (result.quote_number ?? "") + " — " + money(Number(result.total)));
      setCart([]); setSaleRequestKey(null); await refresh();
    }
    setBusy(false);
  }

  async function confirmSale() {
    if (!db || !company || !cart.length) return;
    setBusy(true); setMessage("");
    const idempotencyKey = saleRequestKey ?? (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "sale-" + Date.now() + "-" + Math.random().toString(36).slice(2));
    setSaleRequestKey(idempotencyKey);
    const { data, error } = await db.rpc("record_company_sale_v2", {
      p_company_id: company.id, p_items: cart, p_idempotency_key: idempotencyKey,
      p_customer_name: customerName.trim() || null, p_customer_phone: customerPhone.trim() || null,
      p_payment_method: paymentMethod, p_payment_reference: paymentReference.trim() || null,
      p_amount_paid: Number(amountPaid)
    });
    if (error) setMessage(error.message);
    else {
      const result = data as { sale_number?: string; total?: number; duplicate?: boolean };
      setMessage((result.duplicate ? "Cette vente avait déjà été confirmée. " : "Vente confirmée. ") + (result.sale_number ?? "") + " — " + money(Number(result.total)));
      setCart([]); setCustomerName(""); setCustomerPhone(""); setPaymentReference(""); setAmountPaid("0"); setSaleRequestKey(null);
      await refresh();
    }
    setBusy(false);
  }

  if (loading) return <div className="auth-form"><LoaderCircle className="spin" /> Chargement de l’espace de vente…</div>;

  return <main className="studio-page">
    <header className="studio-header">
      {role === "seller" ? <span className="studio-back">Espace vendeur</span> : <Link href="/gestion" className="studio-back"><ArrowLeft size={17} /> Gestion</Link>}
      <div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div>
      <span className="studio-pill">Ventes d’entreprise</span>
    </header>
    <section className="studio-wrap">
      <div className="eyebrow">Stock mutualisé et équipe</div>
      <h1>Ventes et stock partagé</h1>
      <p className="studio-lead">Un seul inventaire pour l’entreprise. Chaque vendeur enregistre ses ventes ; les responsables disposent d’une vue globale.</p>
      {!company ? <section className="studio-card">
        <div className="studio-card-title"><div><h2><Building2 size={19} /> Créer l’espace de l’entreprise</h2><p>Le créateur devient propriétaire. Ses produits et mouvements personnels existants sont rattachés au stock partagé.</p></div></div>
        <form className="cv-fields" onSubmit={createCompany}>
          <label className="wide">Nom de l’entreprise<input value={companyName} onChange={e => setCompanyName(e.target.value)} minLength={2} maxLength={120} required placeholder="Ex. MyTeck" /></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16} /> Créer mon espace</button></div>
        </form>
      </section> : <>
        <section className="studio-card">
          <div className="studio-card-title"><div><h2><Building2 size={19} /> {company.name}</h2><p>Votre rôle : {role === "owner" ? "Propriétaire" : role === "director" ? "Directeur" : "Vendeur"}</p></div><ShieldCheck /></div>
          <div className="stats">
            <div className="stat"><div><div className="stat-label">Produits partagés</div><div className="stat-value">{products.length}</div></div><Package /></div>
            <div className="stat"><div><div className="stat-label">Ventes visibles</div><div className="stat-value">{sales.length}</div></div><ShoppingCart /></div>
            <div className="stat"><div><div className="stat-label">Total visible</div><div className="stat-value">{money(sales.filter(s => s.status === "completed").reduce((n, s) => n + Number(s.total), 0))}</div></div><Users /></div>
          </div>
        </section>
        {canManageSellers && <section className="studio-card">
          <div className="studio-card-title"><div><h2>Équipe de la boutique</h2><p>Créez les accès des vendeurs sans adresse e-mail réelle ni identifiant technique à saisir.</p></div><Users /></div>
          <form className="cv-fields" onSubmit={addMember}>
            <label>Nom du vendeur<input value={memberName} onChange={e => setMemberName(e.target.value)} minLength={2} maxLength={80} required placeholder="Ex. Anthony" /></label>
            <label>Téléphone<input type="tel" value={memberPhone} onChange={e => setMemberPhone(e.target.value)} minLength={6} maxLength={24} required placeholder="+237 6…" /></label>
            <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16} /> Créer le compte vendeur</button></div>
          </form>
          {sellerCredentials && <div className="notice" role="status">
            <strong>Identifiants à remettre au vendeur</strong>
            <p>Identifiant : <b>{sellerCredentials.email}</b></p>
            <p>Mot de passe : <b>{sellerCredentials.password}</b></p>
            <button type="button" className="studio-secondary" onClick={() => { void navigator.clipboard?.writeText("Identifiant : " + sellerCredentials.email + "\nMot de passe : " + sellerCredentials.password); setMessage("Identifiants copiés."); }}>Copier les identifiants</button>
            <button type="button" className="studio-secondary" onClick={() => setSellerCredentials(null)}>Masquer</button>
          </div>}
          <div className="docs-panel">{members.map(m => <div className="doc-row" key={m.id} style={{flexWrap:"wrap"}}>
            {m.role === "owner" ? <Crown size={17} aria-label="Propriétaire" /> : m.role === "seller" ? <UserRound size={17} aria-label="Vendeur" /> : <Users size={17} aria-label="Directeur" />}<div className="doc-info"><strong>{m.name}</strong><span>{m.role === "owner" ? "Propriétaire" : m.role === "director" ? "Directeur" : "Vendeur"} · {m.phone || "Téléphone non renseigné"} · {m.login_email || "Identifiant interne non disponible"}</span></div>
            <span className="status">{m.active ? "Actif" : "Supprimé"}</span>
            {m.role === "seller" && m.active && <><button className="studio-secondary" disabled={busy} onClick={() => void resetMemberPassword(m)}>Réinitialiser</button><button className="studio-secondary" disabled={busy} onClick={() => void removeMember(m)}>Supprimer</button></>}
          </div>)}</div>
        </section>}
        {canAddProducts && <section className="studio-card">
          <div className="studio-card-title"><div><h2>Ajouter un produit au stock commun</h2><p>Les vendeurs pourront immédiatement le proposer.</p></div><Package /></div>
          <form className="cv-fields" onSubmit={addProduct}>
            <label>Nom<input value={productName} onChange={e => setProductName(e.target.value)} required /></label>
            <label>Référence<input value={productSku} onChange={e => setProductSku(e.target.value)} /></label>
            <label>Quantité initiale<input type="number" min="0" step="0.001" value={productQty} onChange={e => setProductQty(e.target.value)} required /></label>
            <label>Prix de vente (FCFA)<input type="number" min="0" step="1" value={productPrice} onChange={e => setProductPrice(e.target.value)} required /></label>
            <label>Photo du produit (facultatif)<input ref={productImageRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setProductImage(e.target.files?.[0] ?? null)} /><small className="studio-hint">La photo sera affichée dans l’inventaire et sur la fiche du produit après son ajout.</small></label>
            <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16} /> Ajouter au stock</button></div>
          </form>
        </section>}
        <section className="studio-card">
          <div className="studio-card-title"><div><h2>Inventaire partagé</h2><p>Les quantités et photos sont communes à tous les vendeurs.</p></div><Package /></div>
          <div className="docs-panel">{products.map(p => <div className="doc-row" key={p.id}>
            {p.image_url ? <Image src={p.image_url} alt={p.name} width={48} height={48} unoptimized style={{width:48,height:48,objectFit:"cover",borderRadius:10}} /> : <div className="file-icon"><Package size={18} /></div>}
            <div className="doc-info"><strong>{p.name}</strong><span>{p.sku ?? "Sans référence"} · {money(Number(p.sale_price))}</span></div>
            <strong>{p.quantity} {p.unit}</strong>
          </div>)}{products.length === 0 && <p className="empty">Aucun produit dans le stock partagé.</p>}</div>
        </section>
        {canAddProducts && <section className="studio-card">
          <div className="studio-card-title"><div><h2>Réapprovisionner le stock</h2><p>Ajoutez une entrée de stock. Le mouvement est enregistré dans l’historique.</p></div><Package /></div>
          <form className="cv-fields" onSubmit={restockStock}>
            <label className="wide">Produit<select value={restockProduct} onChange={e => setRestockProduct(e.target.value)} required><option value="">Sélectionner un produit</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} — {p.quantity} {p.unit}</option>)}</select></label>
            <label>Quantité ajoutée<input type="number" min="0.001" step="0.001" value={restockQuantity} onChange={e => setRestockQuantity(e.target.value)} required /></label>
            <label>Coût unitaire (FCFA)<input type="number" min="0" step="1" value={restockUnitCost} onChange={e => setRestockUnitCost(e.target.value)} required /></label>
            <label className="wide">Référence (facultatif)<input value={restockReference} onChange={e => setRestockReference(e.target.value)} maxLength={120} placeholder="Bon d’entrée, fournisseur…" /></label>
            <div className="wide"><button className="studio-primary" disabled={busy || !products.length}><Plus size={16} /> Ajouter au stock</button></div>
          </form>
        </section>}
        <section className="studio-card">
          <div className="studio-card-title"><div><h2>Enregistrer une vente</h2><p>Le prix est recalculé côté serveur et le stock est décrémenté dans une transaction atomique.</p></div><ShoppingCart /></div>
          <form className="cv-fields" onSubmit={addToCart}>
            <label>Nom du client (facultatif)<input value={customerName} onChange={e => { setCustomerName(e.target.value); setSaleRequestKey(null); }} maxLength={120} placeholder="Nom du client" /></label>
            <label>Téléphone du client<input value={customerPhone} onChange={e => { setCustomerPhone(e.target.value); setSaleRequestKey(null); }} maxLength={40} placeholder="+237…" /></label>
            <label>Mode de paiement<select value={paymentMethod} onChange={e => { setPaymentMethod(e.target.value); setSaleRequestKey(null); }}><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Virement bancaire</option><option value="card">Carte bancaire</option><option value="other">Autre</option></select></label>
            <label>Référence de paiement<input value={paymentReference} onChange={e => { setPaymentReference(e.target.value); setSaleRequestKey(null); }} maxLength={120} placeholder="Référence facultative" /></label>
            <label>Montant encaissé (FCFA)<input type="number" min="0" step="1" value={amountPaid} onChange={e => { setAmountPaid(e.target.value); setSaleRequestKey(null); }} required /></label>
            <label>Produit<select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} required><option value="">Sélectionner</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} — {p.quantity} {p.unit} disponibles</option>)}</select></label>
            <label>Quantité<input type="number" min="0.001" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} required /></label>
            <div className="wide"><button className="studio-secondary" disabled={!products.length}><Plus size={16} /> Ajouter à la vente</button></div>
          </form>
          <div className="docs-panel">
            {cart.map((line, index) => { const p = products.find(x => x.id === line.product_id); return <div className="doc-row" key={index}><div className="doc-info"><strong>{p?.name ?? "Produit"}</strong><span>{line.quantity} × {money(Number(p?.sale_price ?? 0))}</span></div><strong>{money(line.quantity * Number(p?.sale_price ?? 0))}</strong><button className="studio-secondary" onClick={() => { setCart(old => old.filter((_, i) => i !== index)); setSaleRequestKey(null); }}>Retirer</button></div>; })}
            {cart.length === 0 && <p className="empty">Ajoutez un produit pour préparer une vente.</p>}
          </div>
          <div className="section-head"><strong>Total : {money(cartTotal)}</strong><div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"flex-end"}}><button className="studio-secondary" disabled={busy || cart.length === 0} onClick={() => void createQuote()}>Créer un devis</button><button className="studio-primary" disabled={busy || cart.length === 0} onClick={() => void confirmSale()}>{busy ? "Confirmation…" : "Confirmer la vente"}</button></div></div>
        </section>
        <section className="studio-card">
          <div className="studio-card-title"><div><h2>Devis de la boutique</h2><p>Les vendeurs consultent leurs devis ; le propriétaire dispose de la vue globale.</p></div><FileText /></div>
          <div className="docs-panel">{quotes.map(q => <div className="doc-row" key={q.id} style={{flexWrap:"wrap"}}><div className="doc-info"><strong>{q.invoice_number}</strong><span>{new Date(q.issue_date).toLocaleDateString("fr-FR")} · Devis</span></div><strong>{money(Number(q.total))}</strong><span className="status">{q.status === "draft" ? "Brouillon" : q.status}</span><button className="studio-secondary" disabled={busy} onClick={() => void downloadQuote(q)}><Download size={15} /> PDF</button></div>)}{quotes.length === 0 && <p className="empty">Aucun devis enregistré.</p>}</div>
        </section>
        <section className="studio-card">
          <div className="studio-card-title"><div><h2>Historique des ventes</h2><p>Un vendeur ne voit que ses ventes ; les responsables voient toute l’entreprise.</p></div><RefreshCw /></div>
          <div className="docs-panel">{sales.map(s => <div className="doc-row" key={s.id} style={{flexWrap:"wrap"}}><div className="doc-info"><strong>{s.sale_number}</strong><span>{new Date(s.created_at).toLocaleString("fr-FR")} · {s.seller_id === userId ? "Votre vente" : "Vente d’un membre"}</span></div><strong>{money(Number(s.total))}</strong><span className="status">{s.status === "completed" ? "Confirmée" : "Annulée"}</span>{s.status === "completed" && <button className="studio-secondary" disabled={busy || !s.invoice_id} onClick={() => void downloadInvoice(s)}><Download size={15} /> Facture PDF</button>}</div>)}{sales.length === 0 && <p className="empty">Aucune vente enregistrée.</p>}</div>
        </section>
      </>}
    </section>
  </main>;
}
