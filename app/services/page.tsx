import type { Metadata } from "next";
import Link from "next/link";
import "./services.css";

export const metadata: Metadata = {
  title: "Services Myteck Docs : CV, traduction, stock, factures et documents",
  description: "Découvrez Myteck Docs : création de CV, traduction de textes et PDF, retouche d’images, documents, tableurs et gestion commerciale (stocks, ventes, clients, factures et caisse).",
  alternates: { canonical: "/services" },
  keywords: [
    "services Myteck Docs",
    "création CV en ligne Cameroun",
    "traduction PDF en ligne",
    "retouche image en ligne",
    "logiciel gestion stock Cameroun",
    "gestion commerciale en ligne",
    "facturation et suivi des ventes",
    "documents et tableurs en ligne"
  ],
  openGraph: {
    title: "Services Myteck Docs : documents et gestion commerciale",
    description: "CV, traduction, retouche d’images, documents, tableurs, stock, ventes et facturation.",
    url: "/services",
    type: "website"
  }
};

const services = [
  { href: "/services/traduction", title: "Traduction de textes et PDF", desc: "Traduisez du contenu entre le français, l’anglais, l’espagnol, l’allemand, le portugais et le chinois. Importez un PDF pour en extraire le texte." },
  { href: "/services/cv", title: "Créateur de CV professionnel", desc: "Préparez un CV structuré, renseignez votre parcours ou importez un CV PDF pour préremplir les informations reconnues." },
  { href: "/services/retouche-image", title: "Retouche d’image en ligne", desc: "Ajustez la luminosité, le contraste et la saturation d’une image directement dans votre navigateur." },
  { href: "/services/documents-et-tableurs", title: "Documents et tableurs", desc: "Créez des documents personnels et des feuilles de calcul avec formules simples et export CSV." },
  { href: "/services/gestion-commerciale", title: "Gestion commerciale, stock et facturation", desc: "Découvrez les modules de gestion des produits et stocks, ventes et marges, clients, devis, factures, dettes, caisse et rapports de gestion." }
];

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Myteck",
  url: "https://myteck-docs.cherel-ongouda.workers.dev",
  brand: {
    "@type": "Brand",
    name: "Myteck Docs"
  }
};

const softwareSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Myteck Docs",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "fr",
  description: "Plateforme en ligne regroupant des outils documentaires et des fonctions de gestion commerciale.",
  url: "https://myteck-docs.cherel-ongouda.workers.dev/services",
  provider: {
    "@type": "Organization",
    name: "Myteck"
  }
};

export default function ServicesPage() {
  return <main className="service-page">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }} />
    <header className="service-header"><Link href="/services" className="service-brand"><span className="service-mark">M</span><span>myteck<span className="service-brand-light">docs</span></span></Link><nav><Link href="/services">Services</Link><Link href="/studio">Ouvrir le studio</Link></nav></header>
    <section className="service-hero"><p className="service-eyebrow">La boîte à outils Myteck</p><h1>Myteck Docs : vos outils documentaires et de gestion au même endroit.</h1><p className="service-lead">Créez un CV, traduisez des textes et des PDF, retouchez vos images, travaillez sur vos documents et tableurs et suivez les opérations commerciales de votre activité depuis une seule plateforme accessible en ligne.</p><div className="service-cta"><Link href="/studio" className="service-button">Découvrir le studio</Link><Link href="/" className="service-text-link">Accéder à mon espace</Link></div><p className="service-note">Une solution Myteck · Accessible en ligne depuis le Cameroun et l’international.</p></section>
    <section className="service-section"><h2>Quels services propose Myteck Docs ?</h2><p className="service-lead" style={{color:"#53627a",fontSize:16}}>Consultez chaque présentation pour connaître les fonctions disponibles et leurs limites.</p></section>
    <section className="service-hub-grid">{services.map((item)=><Link href={item.href} className="service-hub-card" key={item.href}><h2>{item.title}</h2><p>{item.desc}</p><span>En savoir plus →</span></Link>)}</section>
    <section className="service-bottom"><h2>Des outils pour vos documents et votre activité</h2><p>Accédez aux fonctions disponibles depuis votre navigateur, sur ordinateur ou téléphone.</p><Link href="/studio" className="service-button">Ouvrir Myteck Docs</Link></section>
    <footer className="service-footer">© {new Date().getFullYear()} Myteck Docs · Une solution Myteck</footer>
  </main>;
}
