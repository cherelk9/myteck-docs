"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {CheckCircle2,ShieldCheck,XCircle,FileText} from "lucide-react";
type Verified={valid:boolean;invoice_number:string;issue_date:string;created_at:string;total:number;currency:string;status:string;company:string;customer:string;created_by:string;items:Array<{description:string;quantity:number;unit_price:number;line_total:number}>};
const money=(n:number,currency:string)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(n)||0)+" "+currency;
export default function VerifyInvoicePage(){
 const params=useParams<{token:string}>(),[data,setData]=useState<Verified|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;fetch("/api/invoices/verify?token="+encodeURIComponent(params.token),{cache:"no-store"}).then(async response=>{const result=await response.json();if(!response.ok||!result.valid)throw new Error(result.error||"Facture introuvable.");if(active)setData(result as Verified);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Vérification impossible.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[params.token]);
 return <main style={{minHeight:"100vh",padding:"28px 16px",background:"linear-gradient(145deg,#07172b,#103b4b)",color:"#12243a"}}>
  <article style={{maxWidth:720,margin:"0 auto",background:"#fff",borderRadius:24,padding:"clamp(20px,5vw,38px)",boxShadow:"0 25px 80px #00111d66"}}>
   <header style={{display:"flex",alignItems:"center",gap:14,borderBottom:"1px solid #e5edf0",paddingBottom:18}}>
    <div style={{width:48,height:48,borderRadius:15,background:"#09283b",color:"#68e0c5",display:"grid",placeItems:"center",fontSize:23,fontWeight:900}}>M</div>
    <div><strong style={{fontSize:18,letterSpacing:".08em"}}>MYTECK DOCS</strong><div style={{fontSize:12,color:"#64748b"}}>Vérification officielle de document</div></div>
   </header>
   {loading?<p style={{padding:30,textAlign:"center"}}>Vérification du code…</p>:error?<div style={{padding:"35px 0",textAlign:"center"}}><XCircle size={42} color="#bd4545"/><h1>Document non vérifié</h1><p>{error}</p></div>:data?<>
    <div style={{display:"flex",gap:12,alignItems:"center",margin:"25px 0 18px",color:"#137d67"}}><ShieldCheck size={26}/><div><strong>Document authentique</strong><div style={{fontSize:12,color:"#64748b"}}>Le code correspond à une facture enregistrée.</div></div></div>
    <h1 style={{fontSize:25,margin:"12px 0"}}>Facture {data.invoice_number}</h1>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:14,background:"#f5f8fa",padding:17,borderRadius:16}}>
     <div><small>Entreprise</small><p><strong>{data.company}</strong></p></div><div><small>Client</small><p><strong>{data.customer}</strong></p></div><div><small>Créée par</small><p><strong>{data.created_by}</strong></p></div><div><small>Date et heure</small><p><strong>{new Date(data.created_at).toLocaleString("fr-FR",{timeZone:"Africa/Douala"})}</strong></p></div>
    </div>
    <h2 style={{fontSize:16,marginTop:26}}>Articles et prestations</h2>
    <div style={{border:"1px solid #e6edf0",borderRadius:14,overflow:"hidden"}}>
     {data.items.map((item,index)=><div key={index} style={{display:"flex",justifyContent:"space-between",gap:12,padding:13,borderBottom:index===data.items.length-1?"0":"1px solid #edf1f3"}}><div><strong>{item.description}</strong><div style={{fontSize:12,color:"#64748b"}}>{item.quantity} × {money(item.unit_price,data.currency)}</div></div><strong>{money(item.line_total,data.currency)}</strong></div>)}
    </div>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:22,paddingTop:18,borderTop:"2px solid #e6edf0"}}><strong>Total de la facture</strong><strong style={{fontSize:23,color:"#087d70"}}>{money(data.total,data.currency)}</strong></div>
    <p style={{fontSize:12,color:"#64748b",marginTop:18}}>Émise le {new Date(data.issue_date+"T12:00:00").toLocaleDateString("fr-FR")} · Statut : {data.status}</p>
    <p style={{fontSize:11,color:"#64748b",display:"flex",alignItems:"center",gap:7,marginTop:22}}><CheckCircle2 size={14}/> Vérification fournie par MyTeck Docs. Cette page confirme les informations associées au code de vérification.</p>
   </>:null}
   <footer style={{borderTop:"1px solid #e5edf0",marginTop:26,paddingTop:16,fontSize:11,color:"#94a3b8",textAlign:"center"}}><FileText size={13} style={{verticalAlign:"middle",marginRight:6}}/>MyTeck Docs · Document numérique vérifié</footer>
  </article>
 </main>;
}
