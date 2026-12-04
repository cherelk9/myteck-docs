"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Menu, X, Users, Package, FileText, Wallet, BellRing, Plus, LoaderCircle, Printer, TrendingUp, TrendingDown, AlertTriangle, Phone, CheckCircle2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { notifyUser } from "@/lib/notifications";

type Tab = "overview" | "customers" | "products" | "invoices" | "debts" | "cash";
type Customer = { id:string; name:string; phone:string|null; email:string|null };
type Product = { id:string; name:string; brand:string|null; sku:string|null; quantity:number; min_quantity:number; purchase_price:number; sale_price:number; unit:string; image_url:string|null; company_id:string|null };
type Invoice = { id:string; invoice_number:string; document_type:string; status:string; total:number; paid_amount:number; due_date:string|null; issue_date:string; customer_id:string|null; verification_token:string; notes?:string|null; customer?:Customer|null };
type Debt = { id:string; customer_name:string; customer_phone:string|null; description:string|null; total_amount:number; paid_amount:number; due_date:string; status:string };
type Cash = { id:string; transaction_type:string; category:string; description:string; amount:number; transaction_date:string };
type DueReminder = { id:string; debt_id:string; reminder_at:string };
type ReminderDebt = { id:string; customer_name:string; customer_phone:string|null; total_amount:number; paid_amount:number; due_date:string; status:string };

const money=(value:number)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(value)||0)+" FCFA";
const today=()=>new Date().toISOString().slice(0,10);

export default function GestionPage(){
  const db=getSupabase();
  const [tab,setTab]=useState<Tab>("overview");
  const [gestionMenuOpen,setGestionMenuOpen]=useState(false);
  const gestionCloseButtonRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!gestionMenuOpen)return;
    const previousFocus=document.activeElement as HTMLElement|null;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    gestionCloseButtonRef.current?.focus();
    const handleKeyDown=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){setGestionMenuOpen(false);return;}
      if(event.key!=="Tab")return;
      const focusable=Array.from(document.querySelectorAll<HTMLElement>("#gestion-side-menu a, #gestion-side-menu button"));
      if(focusable.length===0){event.preventDefault();return;}
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    window.addEventListener("keydown",handleKeyDown);
    return()=>{
      window.removeEventListener("keydown",handleKeyDown);
      document.body.style.overflow=previousOverflow;
      previousFocus?.focus();
    };
  },[gestionMenuOpen]);
  const [userId,setUserId]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const setMessage = useCallback((message: string) => notifyUser(message, undefined, "Gestion"), []);
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [products,setProducts]=useState<Product[]>([]);
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [debts,setDebts]=useState<Debt[]>([]);
  const [cash,setCash]=useState<Cash[]>([]);
  const [customerName,setCustomerName]=useState("");
  const [customerPhone,setCustomerPhone]=useState("");
  const [customerEmail,setCustomerEmail]=useState("");
  const [productName,setProductName]=useState("");
  const [productBrand,setProductBrand]=useState("");
  const [productSku,setProductSku]=useState("");
  const [productQty,setProductQty]=useState("0");
  const [productMin,setProductMin]=useState("2");
  const [productBuy,setProductBuy]=useState("0");
  const [productSell,setProductSell]=useState("0");
  const [productImage,setProductImage]=useState<File|null>(null);
  const productImageRef=useRef<HTMLInputElement>(null);
  const [dailyCostOfGoods,setDailyCostOfGoods]=useState(0);
  const [dailyRevenue,setDailyRevenue]=useState(0);
  const [stockProduct,setStockProduct]=useState("");
  const [stockType,setStockType]=useState<"purchase"|"sale">("purchase");
  const [stockQty,setStockQty]=useState("1");
  const [stockRef,setStockRef]=useState("");
  const [invoiceType,setInvoiceType]=useState<"quote"|"invoice">("invoice");
  const [invoiceCustomer,setInvoiceCustomer]=useState("");
  const [invoiceDescription,setInvoiceDescription]=useState("");
  const [invoiceAmount,setInvoiceAmount]=useState("");
  const [invoiceDue,setInvoiceDue]=useState("");
  const [payInvoice,setPayInvoice]=useState("");
  const [payAmount,setPayAmount]=useState("");
  const [debtName,setDebtName]=useState("");
  const [debtPhone,setDebtPhone]=useState("");
  const [debtDescription,setDebtDescription]=useState("");
  const [debtAmount,setDebtAmount]=useState("");
  const [debtDue,setDebtDue]=useState("");
  const [cashType,setCashType]=useState<"income"|"expense">("income");
  const [cashDescription,setCashDescription]=useState("");
  const [cashCategory,setCashCategory]=useState("other");
  const [cashAmount,setCashAmount]=useState("");
  const [reportStart,setReportStart]=useState(()=>{const d=new Date();d.setDate(d.getDate()-6);return d.toISOString().slice(0,10);});
  const [reportEnd,setReportEnd]=useState(()=>today());

  const load=useCallback(async(uid:string)=>{
    if(!db)return;
    const [c,p,i,d,t]=await Promise.all([
      db.from("customers").select("id,name,phone,email").eq("user_id",uid).order("name"),
      db.from("products").select("id,name,brand,sku,quantity,min_quantity,purchase_price,sale_price,unit,image_url,company_id").eq("user_id",uid).eq("active",true).order("name"),
      db.from("invoices").select("id,invoice_number,document_type,status,total,paid_amount,due_date,issue_date,customer_id,verification_token,notes").eq("user_id",uid).order("created_at",{ascending:false}).limit(100),
      db.from("customer_debts").select("id,customer_name,customer_phone,description,total_amount,paid_amount,due_date,status").eq("user_id",uid).neq("status","paid").neq("status","cancelled").order("due_date"),
      db.from("cash_transactions").select("id,transaction_type,category,description,amount,transaction_date").eq("user_id",uid).order("transaction_date",{ascending:false}).limit(100)
    ]);
    if(c.error||p.error||i.error||d.error||t.error){setMessage("Certaines données n’ont pas pu être chargées. Vérifiez les autorisations puis actualisez.");}
    setCustomers((c.data??[]) as Customer[]);
    const signedProducts=await Promise.all(((p.data??[]) as Product[]).map(async product=>{if(!product.image_url)return product;const bucket=product.company_id?"company-product-images":"product-images";const {data:signed}=await db.storage.from(bucket).createSignedUrl(product.image_url,3600);return {...product,image_url:signed?.signedUrl??null};}));
    setProducts(signedProducts);
    const dayStart=new Date();dayStart.setHours(0,0,0,0);
    const {data:salesToday}=await db.from("stock_movements").select("quantity,unit_cost,sale_price").eq("user_id",uid).eq("movement_type","sale").gte("occurred_at",dayStart.toISOString());
    setDailyCostOfGoods((salesToday??[]).reduce((sum,row)=>sum+Number(row.quantity)*Number(row.unit_cost),0));
    setDailyRevenue((salesToday??[]).reduce((sum,row)=>sum+Number(row.quantity)*Number(row.sale_price??0),0));
    setInvoices((i.data??[]) as Invoice[]);
    setDebts((d.data??[]) as Debt[]);
    setCash((t.data??[]) as Cash[]);
  },[db]);

  useEffect(()=>{
    let active=true;
    async function init(){
      if(!db){setMessage("Connexion à la base de données indisponible.");setLoading(false);return;}
      const {data,error}=await db.auth.getUser();
      if(error||!data.user){window.location.replace("/");return;}
      if(!active)return;
      setUserId(data.user.id);
      await load(data.user.id);
      if(active)setLoading(false);
    }
    void init();
    return()=>{active=false;};
  },[db,load]);

  useEffect(()=>{
    if(!db||!userId)return;
    const supabase=db;
    async function deliverDueReminders(){
      const now=new Date().toISOString();
      const {data:due}=await supabase.from("debt_reminders").select("id,debt_id,reminder_at").eq("user_id",userId).eq("status","pending").lte("reminder_at",now);
      if(!due?.length)return;
      const reminders=(due??[]) as DueReminder[];
      const ids=reminders.map((reminder)=>reminder.debt_id);
      const {data:records}=await supabase.from("customer_debts").select("id,customer_name,customer_phone,total_amount,paid_amount,due_date,status").eq("user_id",userId).in("id",ids);
      const debtRecords=(records??[]) as ReminderDebt[];
      const byId=new Map<string,ReminderDebt>(debtRecords.map((debt):[string,ReminderDebt]=>[debt.id,debt]));
      for(const reminder of reminders){
        const claim=await supabase.from("debt_reminders").update({status:"notified",notified_at:now}).eq("id",reminder.id).eq("user_id",userId).eq("status","pending").select("id").maybeSingle();
        if(!claim.data)continue;
        const debt=byId.get(reminder.debt_id);
        if(!debt){
          await supabase.from("debt_reminders").update({status:"pending",notified_at:null}).eq("id",reminder.id).eq("user_id",userId);
          continue;
        }
        if(debt.status==="paid"||debt.status==="cancelled"){
          await supabase.from("debt_reminders").update({status:"dismissed"}).eq("id",reminder.id).eq("user_id",userId);
          continue;
        }
        const balance=Number(debt.total_amount)-Number(debt.paid_amount);
        const phone=debt.customer_phone?" Téléphone : "+debt.customer_phone+".":" Aucun numéro de téléphone renseigné.";
        const {error:noticeError}=await supabase.from("notifications").insert({user_id:userId,title:"Échéance de dette aujourd’hui",message:debt.customer_name+" doit "+money(balance)+"."+phone,kind:"debt_due",metadata:{debt_id:debt.id}});
        if(noticeError)await supabase.from("debt_reminders").update({status:"pending",notified_at:null}).eq("id",reminder.id).eq("user_id",userId);
      }
    }
    void deliverDueReminders();
  },[db,userId]);

  const totals=useMemo(()=>{
    const income=cash.filter(x=>x.transaction_type==="income").reduce((s,x)=>s+Number(x.amount),0);
    const expense=cash.filter(x=>x.transaction_type==="expense").reduce((s,x)=>s+Number(x.amount),0);
    const receivable=debts.reduce((s,x)=>s+Math.max(0,Number(x.total_amount)-Number(x.paid_amount)),0);
    return {income,expense,balance:income-expense,receivable};
  },[cash,debts]);
  const lowStock=products.filter(p=>Number(p.quantity)<=Number(p.min_quantity));
  const dueDebts=debts.filter(d=>d.due_date<=today());
  const pendingInvoices=invoices.filter(i=>i.document_type!=="quote"&&Number(i.total)>Number(i.paid_amount));

  async function refresh(){if(userId)await load(userId);}
  async function generateReport(e:React.FormEvent){
    e.preventDefault();
    if(!db||!reportStart||!reportEnd||reportStart>reportEnd){setMessage("Choisissez une période valide pour le rapport.");return;}
    setBusy(true);setMessage("");
    try{
      const {data:sessionData,error:sessionError}=await db.auth.getSession();
      const token=sessionData.session?.access_token;
      if(sessionError||!token){setMessage("Votre session a expiré. Reconnectez-vous.");setBusy(false);return;}
      const response=await fetch("/api/gestion/report",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({startDate:reportStart,endDate:reportEnd})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error??"La génération du rapport a échoué.");
      if(result.fileId)window.dispatchEvent(new CustomEvent("myteck:file-ready",{detail:{id:result.fileId,fileName:result.fileName,title:"Votre rapport est prêt",message:result.fileName+" a été généré avec succès."}}));
      setMessage(result.fileId ? "" : (result.message??"Rapport prêt dans le centre de téléchargement."));
    }catch(error){setMessage(error instanceof Error?error.message:"Une erreur est survenue pendant la génération.");}
    finally{setBusy(false);}
  }
  async function addCustomer(e:React.FormEvent){e.preventDefault();if(!db||!userId)return;setBusy(true);const {error}=await db.from("customers").insert({user_id:userId,name:customerName.trim(),phone:customerPhone.trim()||null,email:customerEmail.trim()||null});setMessage(error?.message??"Client enregistré.");if(!error){setCustomerName("");setCustomerPhone("");setCustomerEmail("");await refresh();}setBusy(false);}
  async function addProduct(e:React.FormEvent){e.preventDefault();if(!db||!userId)return;setBusy(true);let imagePath:string|null=null;if(productImage){if(!["image/jpeg","image/png","image/webp"].includes(productImage.type)||productImage.size>5*1024*1024){setMessage("Choisissez une image JPG, PNG ou WebP de 5 Mo maximum.");setBusy(false);return;}const ext=productImage.type==="image/png"?"png":productImage.type==="image/webp"?"webp":"jpg";imagePath=userId+"/"+crypto.randomUUID()+"."+ext;const uploaded=await db.storage.from("product-images").upload(imagePath,productImage,{contentType:productImage.type,upsert:false});if(uploaded.error){setMessage("Envoi de l’image impossible : "+uploaded.error.message);setBusy(false);return;}}const {error}=await db.from("products").insert({user_id:userId,name:productName.trim(),brand:productBrand.trim()||null,sku:productSku.trim()||null,quantity:Number(productQty),min_quantity:Number(productMin),purchase_price:Number(productBuy),sale_price:Number(productSell),image_url:imagePath});if(error&&imagePath)await db.storage.from("product-images").remove([imagePath]);setMessage(error?.message??"Produit enregistré.");if(!error){setProductName("");setProductBrand("");setProductSku("");setProductImage(null);if(productImageRef.current)productImageRef.current.value="";await refresh();}setBusy(false);}
  async function sellProduct(product:Product){
    if(!db||!userId)return;
    const raw=window.prompt("Quelle quantité de « "+product.name+" » avez-vous vendue ? Stock disponible : "+product.quantity);
    if(raw===null)return;
    const quantity=Number(raw);
    if(!Number.isFinite(quantity)||quantity<=0){setMessage("Saisissez une quantité valide.");return;}
    setBusy(true);
    if(product.company_id){
      const {data,error}=await db.rpc("record_company_sale_v2",{
        p_company_id:product.company_id,
        p_items:[{product_id:product.id,quantity}],
        p_idempotency_key:crypto.randomUUID(),
        p_customer_name:null,p_customer_phone:null,
        p_payment_method:"cash",p_payment_reference:null,p_amount_paid:0
      });
      if(error){setMessage(error.message);setBusy(false);return;}
      const result=data as {total?:number;sale_number?:string};
      setMessage("Vente de la boutique enregistrée "+(result.sale_number||"")+" · "+money(Number(result.total||0))+".");
    }else{
      const {data,error}=await db.rpc("record_personal_product_sale",{p_product_id:product.id,p_quantity:quantity,p_reference:null});
      if(error){setMessage(error.message);setBusy(false);return;}
      const result=data as {revenue:number;cost:number;profit:number;remaining_stock:number};
      setMessage("Vente enregistrée : "+money(Number(result.revenue))+" de recette. Gain brut estimé : "+money(Number(result.profit))+". Stock restant : "+result.remaining_stock+".");
    }
    await refresh();setBusy(false);
  }
  async function moveStock(e:React.FormEvent){
    e.preventDefault();
    if(!db||!userId||!stockProduct)return;
    const product=products.find(p=>p.id===stockProduct);
    const qty=Number(stockQty);
    if(!product||!Number.isFinite(qty)||qty<=0){setMessage("Sélectionnez un produit et une quantité valides.");return;}
    if(stockType==="sale"){
      setBusy(true);
      if(product.company_id){
        const {data,error}=await db.rpc("record_company_sale_v2",{
          p_company_id:product.company_id,
          p_items:[{product_id:product.id,quantity:qty}],
          p_idempotency_key:crypto.randomUUID(),
          p_customer_name:null,p_customer_phone:null,
          p_payment_method:"cash",p_payment_reference:stockRef.trim()||null,p_amount_paid:0
        });
        if(error){setMessage(error.message);setBusy(false);return;}
        const result=data as {total?:number;sale_number?:string};
        setMessage("Vente de la boutique enregistrée "+(result.sale_number||"")+" · "+money(Number(result.total||0))+".");
      }else{
        const {data,error}=await db.rpc("record_personal_product_sale",{p_product_id:product.id,p_quantity:qty,p_reference:stockRef.trim()||null});
        if(error){setMessage(error.message);setBusy(false);return;}
        const result=data as {revenue:number;profit:number;remaining_stock:number};
        setMessage("Vente enregistrée : "+money(result.revenue)+" de recette · Gain brut : "+money(result.profit)+" · Stock restant : "+result.remaining_stock+".");
      }
      setStockQty("1");setStockRef("");await refresh();setBusy(false);return;
    }
    const oldQty=Number(product.quantity);
    const nextQty=oldQty+(stockType==="purchase"?qty:-qty);
    if(nextQty<0){setMessage("Stock insuffisant pour enregistrer cette vente.");return;}
    const unitCost=Number(product.purchase_price);
    const transactionAmount=qty*Number(product.purchase_price);
    setBusy(true);
    const changed=await db.from("products").update({quantity:nextQty,updated_at:new Date().toISOString()}).eq("id",product.id).eq("user_id",userId);
    if(changed.error){setMessage(changed.error.message);setBusy(false);return;}
    const movement=await db.from("stock_movements").insert({user_id:userId,product_id:product.id,movement_type:stockType,quantity:qty,unit_cost:unitCost,sale_price:0,reference:stockRef.trim()||null});
    if(movement.error){
      await db.from("products").update({quantity:oldQty}).eq("id",product.id).eq("user_id",userId);
      setMessage("Mouvement non enregistré : "+movement.error.message);
      setBusy(false);return;
    }
    const cashResult=await db.from("cash_transactions").insert({user_id:userId,transaction_type:stockType==="purchase"?"expense":"income",category:stockType==="purchase"?"purchase":"sale",description:(stockType==="purchase"?"Achat de stock — ":"Vente de stock — ")+product.name,amount:transactionAmount,transaction_date:today(),reference:stockRef.trim()||null});
    setMessage(cashResult.error?"Stock actualisé ; l’écriture comptable automatique a échoué : "+cashResult.error.message:"Mouvement de stock et écriture comptable enregistrés.");
    setStockQty("1");setStockRef("");await refresh();setBusy(false);
  }
  async function createInvoice(e:React.FormEvent){e.preventDefault();if(!db||!userId)return;const amount=Number(invoiceAmount);if(!Number.isFinite(amount)||amount<=0){setMessage("Le montant doit être supérieur à zéro.");return;}setBusy(true);const number=(invoiceType==="quote"?"DEV":"FAC")+"-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+Date.now().toString().slice(-5);const {data,error}=await db.from("invoices").insert({user_id:userId,customer_id:invoiceCustomer||null,invoice_number:number,document_type:invoiceType,status:"sent",due_date:invoiceDue||null,subtotal:amount,tax_total:0,total:amount,paid_amount:0,notes:invoiceDescription}).select("id").single();if(error){setMessage(error.message);setBusy(false);return;}const item=await db.from("invoice_items").insert({invoice_id:data.id,description:invoiceDescription.trim()||"Prestation / produit",quantity:1,unit_price:amount,line_total:amount});if(item.error){setMessage("Document créé, mais sa ligne n’a pas été enregistrée : "+item.error.message);}else{setMessage((invoiceType==="quote"?"Devis":"Facture")+" "+number+" enregistré.");setInvoiceDescription("");setInvoiceAmount("");setInvoiceDue("");await refresh();}setBusy(false);}
  async function recordInvoicePayment(e:React.FormEvent){
    e.preventDefault();if(!db||!userId||!payInvoice)return;
    const inv=invoices.find(x=>x.id===payInvoice);const amount=Number(payAmount);
    if(!inv||amount<=0||amount>Number(inv.total)-Number(inv.paid_amount)){setMessage("Montant invalide : vérifiez le solde restant.");return;}
    setBusy(true);
    const {error}=await db.from("invoice_payments").insert({user_id:userId,invoice_id:inv.id,amount,payment_method:"manual"});
    if(error){setMessage(error.message);setBusy(false);return;}
    const paid=Number(inv.paid_amount)+amount;const status=paid>=Number(inv.total)?"paid":"partially_paid";
    const upd=await db.from("invoices").update({paid_amount:paid,status,updated_at:new Date().toISOString()}).eq("id",inv.id).eq("user_id",userId);
    if(upd.error){setMessage("Règlement enregistré, mais le solde de la facture doit être actualisé : "+upd.error.message);setBusy(false);return;}
    await db.from("cash_transactions").insert({user_id:userId,transaction_type:"income",category:"invoice",description:"Règlement "+inv.invoice_number,amount,transaction_date:today()});
    const receiptNumber="REC-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+Date.now().toString().slice(-5);
    const receipt=await db.from("invoices").insert({user_id:userId,customer_id:inv.customer_id,invoice_number:receiptNumber,document_type:"receipt",status:"paid",issue_date:today(),currency:"XAF",subtotal:amount,tax_total:0,total:amount,paid_amount:amount,notes:"Reçu du règlement de "+inv.invoice_number}).select("id").single();
    if(!receipt.error&&receipt.data)await db.from("invoice_items").insert({invoice_id:receipt.data.id,description:"Règlement de "+inv.invoice_number,quantity:1,unit_price:amount,line_total:amount});
    setMessage(receipt.error?"Règlement enregistré. Le reçu automatique n’a pas pu être créé : "+receipt.error.message:"Règlement manuel enregistré et reçu "+receiptNumber+" créé.");
    setPayAmount("");await refresh();setBusy(false);
  }
  async function addDebt(e:React.FormEvent){e.preventDefault();if(!db||!userId)return;const amount=Number(debtAmount);if(amount<=0||!debtDue){setMessage("Indiquez un montant et une date d’échéance valides.");return;}setBusy(true);const {data,error}=await db.from("customer_debts").insert({user_id:userId,customer_name:debtName.trim(),customer_phone:debtPhone.trim()||null,description:debtDescription.trim()||null,total_amount:amount,paid_amount:0,due_date:debtDue,status:"open"}).select("id").single();if(error){setMessage(error.message);setBusy(false);return;}const reminderAt=new Date(debtDue+"T09:00:00+01:00").toISOString();const reminder=await db.from("debt_reminders").insert({user_id:userId,debt_id:data.id,reminder_at:reminderAt});setMessage(reminder.error?"Dette enregistrée, mais rappel non programmé : "+reminder.error.message:"Dette enregistrée. Une alerte sera créée dans Myteck Docs à l’échéance, dès que l’application sera ouverte.");setDebtName("");setDebtPhone("");setDebtDescription("");setDebtAmount("");setDebtDue("");await refresh();setBusy(false);}
  async function payDebt(debt:Debt){if(!db||!userId)return;const remaining=Number(debt.total_amount)-Number(debt.paid_amount);const raw=window.prompt("Montant reçu pour "+debt.customer_name+" (solde : "+money(remaining)+")");if(raw===null)return;const amount=Number(raw);if(!Number.isFinite(amount)||amount<=0||amount>remaining){setMessage("Montant de règlement invalide.");return;}setBusy(true);const paid=Number(debt.paid_amount)+amount;const status=paid>=Number(debt.total_amount)?"paid":"partially_paid";const {error}=await db.from("customer_debts").update({paid_amount:paid,status,updated_at:new Date().toISOString()}).eq("id",debt.id).eq("user_id",userId);if(error)setMessage(error.message);else{await db.from("cash_transactions").insert({user_id:userId,transaction_type:"income",category:"debt_repayment",description:"Règlement dette — "+debt.customer_name,amount,transaction_date:today()});if(status==="paid")await db.from("debt_reminders").update({status:"dismissed"}).eq("debt_id",debt.id).eq("user_id",userId);setMessage("Règlement de dette enregistré.");await refresh();}setBusy(false);}
  async function addCash(e:React.FormEvent){e.preventDefault();if(!db||!userId)return;const amount=Number(cashAmount);if(amount<=0){setMessage("Le montant doit être supérieur à zéro.");return;}setBusy(true);const {error}=await db.from("cash_transactions").insert({user_id:userId,transaction_type:cashType,category:cashCategory,description:cashDescription.trim(),amount,transaction_date:today()});setMessage(error?.message??"Opération comptable enregistrée.");if(!error){setCashDescription("");setCashAmount("");await refresh();}setBusy(false);}
  async function printInvoice(inv:Invoice){
    if(!db)return;setBusy(true);setMessage("");
    try{
      const customer=customers.find(c=>c.id===inv.customer_id),{data:sessionData}=await db.auth.getSession(),token=sessionData.session?.access_token;
      if(!token)throw new Error("Votre session a expiré. Reconnectez-vous.");
      const content=["Référence : "+inv.invoice_number,"Client : "+(customer?.name??"Client non renseigné"),"Téléphone : "+(customer?.phone??"Non renseigné"),"Date d’émission : "+inv.issue_date,"Date limite : "+(inv.due_date??"Aucune"),"Détail : "+(inv.notes??"Non renseigné"),"Montant total : "+money(Number(inv.total)),"Montant réglé : "+money(Number(inv.paid_amount)),"Reste à payer : "+money(Number(inv.total)-Number(inv.paid_amount)),"Statut : "+inv.status,"Lien de verification : myteck-docs.vercel.app/v/"+inv.verification_token,"Créé avec MyTeck Docs"].join("\n");
      const kind=inv.document_type==="quote"?"Devis":inv.document_type==="receipt"?"Reçu":"Facture";
      const response=await fetch("/api/documents/export-pdf",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({title:kind+"-"+inv.invoice_number,content,documentType:inv.document_type,invoiceId:inv.id})});
      if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error??"La génération PDF a échoué.");}
      const blob=await response.blob(),fileId=response.headers.get("x-generated-file-id"),fileName=response.headers.get("x-generated-file-name")||("Document-"+inv.invoice_number+".pdf");
      if(!fileId)throw new Error("Identifiant du document généré introuvable.");
      window.dispatchEvent(new CustomEvent("myteck:file-ready",{detail:{id:fileId,fileName,title:"Votre "+kind.toLowerCase()+" est prêt",message:fileName+" a été exporté."}}));
      const objectUrl=URL.createObjectURL(blob),link=document.createElement("a");link.href=objectUrl;link.download=fileName;link.rel="noopener";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
      setMessage("Document PDF MyTeck exporté et ajouté au centre de notifications.");
    }catch(error){setMessage(error instanceof Error?error.message:"Impossible d’exporter ce document.");}
    finally{setBusy(false);}
  }

  if(loading)return <div className="auth-form"><LoaderCircle className="spin"/> Chargement de votre gestion…</div>;
  return <main className="studio-page">
    <header className="studio-header gestion-header"><div className="gestion-header-start"><Link href="/" className="studio-back"><ArrowLeft size={17}/> Tableau de bord</Link><button type="button" className="gestion-menu-trigger" aria-label="Ouvrir le menu de gestion" title="Menu de gestion" aria-expanded={gestionMenuOpen} aria-haspopup="dialog" onClick={()=>setGestionMenuOpen(true)}><Menu size={19}/></button></div><div className="brand"><div className="brand-mark">M</div><div className="brand-name">myteck<span>docs</span></div></div><span className="studio-pill">Gestion d’activité</span></header>
    {gestionMenuOpen&&<div className="gestion-drawer-layer" onMouseDown={(event)=>{if(event.target===event.currentTarget)setGestionMenuOpen(false);}}><aside id="gestion-side-menu" className="gestion-drawer" role="dialog" aria-modal="true" aria-label="Menu de gestion"><div className="gestion-drawer-head"><div><span className="gestion-drawer-kicker">MYTECK DOCS</span><strong>Navigation</strong></div><button type="button" className="gestion-drawer-close" ref={gestionCloseButtonRef} aria-label="Fermer le menu" onClick={()=>setGestionMenuOpen(false)}><X size={19}/></button></div><nav className="gestion-drawer-links" aria-label="Sections complémentaires"><Link href="/ventes" onClick={()=>setGestionMenuOpen(false)}><Package size={18}/><span>Ventes partagées</span><ArrowLeft className="gestion-drawer-arrow" size={15}/></Link><Link href="/telechargements" onClick={()=>setGestionMenuOpen(false)}><FileText size={18}/><span>Téléchargements</span><ArrowLeft className="gestion-drawer-arrow" size={15}/></Link></nav></aside></div>}
    <section className="studio-wrap">
      <div className="eyebrow">Gestion de votre activité</div><h1>Votre gestion, au même endroit.</h1><p className="studio-lead">Clients, factures, dettes, stocks et suivi de trésorerie — sans service de paiement connecté.</p>

      <nav className="studio-tabs">
        <button className={tab==="overview"?"selected":""} onClick={()=>setTab("overview")}>Vue d’ensemble</button>
        <button className={tab==="customers"?"selected":""} onClick={()=>setTab("customers")}><Users size={16}/> Clients</button>
        <button className={tab==="products"?"selected":""} onClick={()=>setTab("products")}><Package size={16}/> Stocks</button>
        <button className={tab==="invoices"?"selected":""} onClick={()=>setTab("invoices")}><FileText size={16}/> Factures</button>
        <button className={tab==="debts"?"selected":""} onClick={()=>setTab("debts")}><BellRing size={16}/> Dettes</button>
        <button className={tab==="cash"?"selected":""} onClick={()=>setTab("cash")}><Wallet size={16}/> Comptabilité</button>
      </nav>
      {tab==="overview"&&<>
        <div className="stats">
          <div className="stat"><div><div className="stat-label">Recettes enregistrées</div><div className="stat-value">{money(totals.income)}</div></div><TrendingUp/></div>
          <div className="stat"><div><div className="stat-label">Dépenses enregistrées</div><div className="stat-value">{money(totals.expense)}</div></div><TrendingDown/></div>
          <div className="stat"><div><div className="stat-label">Trésorerie nette</div><div className="stat-value">{money(totals.balance)}</div></div><Wallet/></div>
          <div className="stat"><div><div className="stat-label">Dettes à recevoir</div><div className="stat-value">{money(totals.receivable)}</div></div><BellRing/></div>
          <div className="stat"><div><div className="stat-label">Gain brut estimé du jour</div><div className="stat-value">{money(dailyRevenue-dailyCostOfGoods)}</div></div><TrendingUp/></div>
        </div>
        <div className="studio-card">
          <div className="studio-card-title"><div><h2>Alertes et points à suivre</h2><p>Les informations qui demandent votre attention.</p></div><AlertTriangle size={22}/></div>
          {lowStock.length===0&&dueDebts.length===0&&pendingInvoices.length===0?<p className="empty">Aucune alerte pour le moment.</p>:<>
            {lowStock.map(p=><p className="notice" key={p.id}><AlertTriangle size={15}/> Stock bas : {p.name} — {p.quantity} {p.unit} restant(s).</p>)}
            {dueDebts.map(d=><p className="notice" key={d.id}>Échéance atteinte : {d.customer_name} — solde {money(Number(d.total_amount)-Number(d.paid_amount))} {d.customer_phone?" · "+d.customer_phone:""}</p>)}
            {pendingInvoices.map(i=><p className="notice" key={i.id}>Facture {i.invoice_number} — reste {money(Number(i.total)-Number(i.paid_amount))}</p>)}
          </>}
        </div>
        <section className="studio-card">
          <div className="studio-card-title"><div><h2>Rapport d’activité PDF</h2><p>Générez un bilan professionnel de votre activité sur la période choisie.</p></div><FileText/></div>
          <form className="cv-fields" onSubmit={generateReport}>
            <label>Du<input type="date" value={reportStart} max={reportEnd} onChange={e=>setReportStart(e.target.value)} required/></label>
            <label>Au<input type="date" value={reportEnd} min={reportStart} onChange={e=>setReportEnd(e.target.value)} required/></label>
            <div className="wide"><button className="studio-primary" disabled={busy}><FileText size={16}/>{busy?"Génération du rapport…":"Générer le rapport PDF"}</button></div>
            <div className="wide"><Link href="/telechargements" className="studio-secondary"><Printer size={15}/> Ouvrir le centre de téléchargement</Link></div>
          </form>
          <p className="studio-hint">Le PDF récapitule les recettes, dépenses, factures, créances et stocks. Il est enregistré dans votre espace privé et une notification vous informe lorsqu’il est prêt.</p>
        </section>
        <div className="quick-grid">
          <button className="quick-card" onClick={()=>setTab("customers")}><Users/><strong>Ajouter un client</strong><span>Enregistrer ses coordonnées</span></button>
          <button className="quick-card" onClick={()=>setTab("invoices")}><FileText/><strong>Créer un devis ou une facture</strong><span>Générer un document commercial</span></button>
          <button className="quick-card" onClick={()=>setTab("debts")}><BellRing/><strong>Enregistrer une dette</strong><span>Programmer une alerte d’échéance</span></button>
          <button className="quick-card" onClick={()=>setTab("products")}><Package/><strong>Gérer les stocks</strong><span>Produits et seuils d’alerte</span></button>
        </div>
      </>}
      {tab==="customers"&&<section className="studio-card">
        <div className="studio-card-title"><div><h2>Clients</h2><p>Conservez les coordonnées utiles pour les factures et les relances.</p></div><Users/></div>
        <form className="cv-fields" onSubmit={addCustomer}>
          <label>Nom du client<input value={customerName} onChange={e=>setCustomerName(e.target.value)} required/></label><label>Téléphone<input value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} placeholder="+237…"/></label><label className="wide">E-mail<input type="email" value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)}/></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16}/> Enregistrer le client</button></div>
        </form>
        <div className="docs-panel">{customers.map(c=><div className="doc-row" key={c.id}><div className="doc-info"><strong>{c.name}</strong><span>{c.email??"Sans e-mail"} · {c.phone??"Sans téléphone"}</span></div>{c.phone&&<a className="studio-secondary" href={"tel:"+c.phone}><Phone size={15}/> Appeler</a>}</div>)}{customers.length===0&&<p className="empty">Aucun client enregistré.</p>}</div>
      </section>}
      {tab==="products"&&<section className="studio-card">
        <div className="studio-card-title"><div><h2>Produits et stocks</h2><p>Suivez les quantités et repérez les produits à réapprovisionner.</p></div><Package/></div>
        <form className="cv-fields" onSubmit={addProduct}>
          <label>Nom du produit<input value={productName} onChange={e=>setProductName(e.target.value)} required/></label><label>Marque<input value={productBrand} onChange={e=>setProductBrand(e.target.value)} placeholder="Ex. Nike, Adidas…"/></label><label>Référence / SKU<input value={productSku} onChange={e=>setProductSku(e.target.value)}/></label>
          <label>Quantité initiale<input type="number" min="0" step="0.001" value={productQty} onChange={e=>setProductQty(e.target.value)}/></label><label>Seuil d’alerte<input type="number" min="0" step="0.001" value={productMin} onChange={e=>setProductMin(e.target.value)}/></label>
          <label>Prix d’achat (FCFA)<input type="number" min="0" value={productBuy} onChange={e=>setProductBuy(e.target.value)}/></label><label>Prix de vente (FCFA)<input type="number" min="0" value={productSell} onChange={e=>setProductSell(e.target.value)}/></label>
          <label className="wide">Photo du produit (JPG, PNG, WebP)<input ref={productImageRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProductImage(e.target.files?.[0]??null)}/><small>Image privée · 5 Mo maximum. Après l’ajout, elle reste attachée au produit et le champ se vide.</small></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16}/> Ajouter le produit</button></div>
        </form>
        <form className="cv-fields" onSubmit={moveStock}>
          <label>Produit<select value={stockProduct} onChange={e=>setStockProduct(e.target.value)} required><option value="">Choisir un produit</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} — stock {p.quantity}</option>)}</select></label>
          <label>Opération<select value={stockType} onChange={e=>setStockType(e.target.value as "purchase"|"sale")}><option value="purchase">Entrée / achat</option><option value="sale">Sortie / vente</option></select></label>
          <label>Quantité<input type="number" min="0.001" step="0.001" value={stockQty} onChange={e=>setStockQty(e.target.value)} required/></label>
          <label>Référence (facultatif)<input value={stockRef} onChange={e=>setStockRef(e.target.value)} placeholder="Bon, reçu…"/></label>
          <div className="wide"><button className="studio-secondary" disabled={busy||products.length===0}><Plus size={16}/> Enregistrer le mouvement et la caisse</button></div>
        </form>
        <div className="docs-panel">{products.map(p=><div className="doc-row" key={p.id}>{p.image_url?<Image src={p.image_url} alt={p.name} width={56} height={56} unoptimized style={{width:56,height:56,objectFit:"cover",borderRadius:12}}/>:<div className="file-icon"><Package size={18}/></div>}<div className="doc-info"><Link href={"/gestion/produits/"+p.id}><strong>{p.name}</strong></Link><span>{p.brand??"Marque non renseignée"} · {p.sku??"Sans référence"} · Achat {money(Number(p.purchase_price))} · Vente {money(Number(p.sale_price))}</span></div><strong>{p.quantity} {p.unit}</strong>{Number(p.quantity)<=Number(p.min_quantity)&&<span className="status">Stock bas</span>}<button type="button" className="studio-secondary" disabled={busy||Number(p.quantity)<=0} onClick={()=>void sellProduct(p)}>Vendu</button></div>)}{products.length===0&&<p className="empty">Aucun produit enregistré.</p>}</div>
      </section>}
      {tab==="invoices"&&<section className="studio-card">
        <div className="studio-card-title"><div><h2>Devis, factures et règlements</h2><p>Enregistrez les documents et saisissez les règlements reçus manuellement.</p></div><FileText/></div>
        <form className="cv-fields" onSubmit={createInvoice}>
          <label>Type de document<select value={invoiceType} onChange={e=>setInvoiceType(e.target.value as "quote"|"invoice")}><option value="invoice">Facture</option><option value="quote">Devis</option></select></label>
          <label>Client<select value={invoiceCustomer} onChange={e=>setInvoiceCustomer(e.target.value)}><option value="">Client non renseigné</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="wide">Description<textarea rows={2} value={invoiceDescription} onChange={e=>setInvoiceDescription(e.target.value)} placeholder="Prestation ou produit concerné"/></label>
          <label>Montant total (FCFA)<input type="number" min="1" value={invoiceAmount} onChange={e=>setInvoiceAmount(e.target.value)} required/></label>
          <label>Date limite de paiement<input type="date" value={invoiceDue} onChange={e=>setInvoiceDue(e.target.value)}/></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16}/> Créer le document</button></div>
        </form>
        <form className="cv-fields" onSubmit={recordInvoicePayment}>
          <label>Facture à régler<select value={payInvoice} onChange={e=>setPayInvoice(e.target.value)}><option value="">Choisir une facture</option>{pendingInvoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} — solde {money(Number(i.total)-Number(i.paid_amount))}</option>)}</select></label>
          <label>Montant reçu (FCFA)<input type="number" min="1" value={payAmount} onChange={e=>setPayAmount(e.target.value)} required/></label>
          <div className="wide"><button className="studio-secondary" disabled={busy||!payInvoice}><CheckCircle2 size={16}/> Enregistrer un règlement manuel</button></div>
        </form>
        <div className="docs-panel">{invoices.map(i=><div className="doc-row" key={i.id}><div className="doc-info"><strong>{i.document_type==="quote"?"Devis":i.document_type==="receipt"?"Reçu":"Facture"} {i.invoice_number}</strong><span>{i.status} · Total {money(Number(i.total))} · Réglé {money(Number(i.paid_amount))}</span></div><button className="studio-secondary" onClick={()=>printInvoice(i)}><Printer size={15}/> PDF / Imprimer</button></div>)}{invoices.length===0&&<p className="empty">Aucun devis ou facture enregistré.</p>}</div>
      </section>}
      {tab==="debts"&&<section className="studio-card">
        <div className="studio-card-title"><div><h2>Suivi des dettes clients</h2><p>Enregistrez le montant, le numéro à appeler et la date promise.</p></div><BellRing/></div>
        <form className="cv-fields" onSubmit={addDebt}>
          <label>Nom du client<input value={debtName} onChange={e=>setDebtName(e.target.value)} required/></label><label>Numéro de téléphone<input value={debtPhone} onChange={e=>setDebtPhone(e.target.value)} placeholder="+237…" /></label>
          <label>Description<textarea rows={2} value={debtDescription} onChange={e=>setDebtDescription(e.target.value)} placeholder="Motif de la dette"/></label><label>Montant dû (FCFA)<input type="number" min="1" value={debtAmount} onChange={e=>setDebtAmount(e.target.value)} required/></label>
          <label>Date promise de paiement<input type="date" value={debtDue} onChange={e=>setDebtDue(e.target.value)} required/></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16}/> Enregistrer la dette et le rappel</button></div>
        </form>
        <div className="docs-panel">{debts.map(d=><div className="doc-row" key={d.id}><div className="doc-info"><strong>{d.customer_name}</strong><span>Échéance : {new Date(d.due_date+"T12:00:00").toLocaleDateString("fr-FR")} · Solde : {money(Number(d.total_amount)-Number(d.paid_amount))} · {d.status}</span>{d.customer_phone&&<a href={"tel:"+d.customer_phone} className="studio-back"><Phone size={13}/> {d.customer_phone}</a>}</div><button className="studio-secondary" onClick={()=>void payDebt(d)} disabled={busy}>Encaisser</button></div>)}{debts.length===0&&<p className="empty">Aucune dette en cours.</p>}</div>
        <p className="studio-hint">Important : l’alerte est générée à l’échéance lors de la prochaine ouverture de Myteck Docs avec Internet. Pour recevoir une notification même lorsque l’application est fermée, il faudra ensuite ajouter un service de notifications planifiées (push ou e-mail).</p>
      </section>}
      {tab==="cash"&&<section className="studio-card">
        <div className="studio-card-title"><div><h2>Comptabilité et trésorerie</h2><p>Consignez vos recettes et dépenses, puis suivez votre solde net.</p></div><Wallet/></div>
        <div className="stats"><div className="stat"><div><div className="stat-label">Recettes</div><div className="stat-value">{money(totals.income)}</div></div><TrendingUp/></div><div className="stat"><div><div className="stat-label">Dépenses</div><div className="stat-value">{money(totals.expense)}</div></div><TrendingDown/></div><div className="stat"><div><div className="stat-label">Solde net</div><div className="stat-value">{money(totals.balance)}</div></div><Wallet/></div></div>
        <form className="cv-fields" onSubmit={addCash}>
          <label>Type<select value={cashType} onChange={e=>setCashType(e.target.value as "income"|"expense")}><option value="income">Recette</option><option value="expense">Dépense</option></select></label>
          <label>Catégorie<select value={cashCategory} onChange={e=>setCashCategory(e.target.value)}><option value="other">Autre</option><option value="sale">Vente</option><option value="purchase">Achat</option><option value="transport">Transport</option><option value="salary">Salaire</option><option value="rent">Loyer</option><option value="invoice">Facture</option></select></label>
          <label className="wide">Libellé<input value={cashDescription} onChange={e=>setCashDescription(e.target.value)} required/></label>
          <label>Montant (FCFA)<input type="number" min="1" value={cashAmount} onChange={e=>setCashAmount(e.target.value)} required/></label>
          <div className="wide"><button className="studio-primary" disabled={busy}><Plus size={16}/> Enregistrer l’opération</button></div>
        </form>
        <div className="docs-panel">{cash.map(t=><div className="doc-row" key={t.id}><div className="doc-info"><strong>{t.description}</strong><span>{t.category} · {new Date(t.transaction_date+"T12:00:00").toLocaleDateString("fr-FR")}</span></div><strong style={{color:t.transaction_type==="income"?"#278354":"#bd5555"}}>{t.transaction_type==="income"?"+":"−"} {money(Number(t.amount))}</strong></div>)}{cash.length===0&&<p className="empty">Aucune opération comptable.</p>}</div>
      </section>}
    </section>
  </main>;
}
