import type { Metadata } from "next";
import Link from "next/link";
import "./services.css";

export const metadata: Metadata = {
  title: "Services Myteck Docs : traduction, CV et documents",
  description: "Découvrez les outils Myteck Docs : traduction PDF, création de CV, retouche d’images et tableurs en ligne.",
  alternates: { canonical: "/services" },
  openGraph: {
    title: "Les services Myteck Docs",
    description: "Traduction, CV, retouche d’images, documents et tableurs en ligne.",
    url: "/services",
    type: "website",
    images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }]
  }
};

const services = [
  { href: "/services/traduction", title: "Traduction de textes et PDF", desc: "Traduisez du contenu entre le français, l’anglais, l’espagnol, l’allemand, le portugais et le chinois. Importez un PDF pour en extraire le texte." },
  { href: "/services/cv", title: "Créateur de CV professionnel", desc: "Préparez un CV structuré, renseignez votre parcours ou importez un CV PDF pour préremplir les informations reconnues." },
  { href: "/services/retouche-image", title: "Retouche d’image en ligne", desc: "Ajustez la luminosité, le contraste et la saturation d’une image directement dans votre navigateur." },
  { href: "/services/documents-et-tableurs", title: "Documents et tableurs", desc: "Créez des documents personnels et des feuilles de calcul avec formules simples et export CSV." }
];

export default function ServicesPage() {
  return <main className="service-page">
    <header className="service-header"><Link href="/services" className="service-brand"><span className="service-mark">M</span><span>myteck<span className="service-brand-light">docs</span></span></Link><nav><Link href="/services">Services</Link><Link href="/studio">Ouvrir le studio</Link></nav></header>
    <section className="service-hero"><p className="service-eyebrow">La boîte à outils documentaire</p><h1>Myteck Docs : vos outils documentaires au même endroit.</h1><p className="service-lead">Traduisez des textes et des PDF, préparez un CV professionnel, retouchez vos images et travaillez sur vos documents depuis une seule plateforme accessible en ligne.</p><div className="service-cta"><Link href="/studio" className="service-button">Découvrir le studio</Link><Link href="/" className="service-text-link">Accéder à mon espace</Link></div><p className="service-note">Une solution Myteck · Conçue pour être accessible au Cameroun et à l’international.</p></section>
    <section className="service-section"><h2>Que pouvez-vous faire avec Myteck Docs ?</h2><p className="service-lead" style={{color:"#53627a",fontSize:16}}>Choisissez l’outil adapté à votre besoin. Chaque page détaille les fonctions disponibles, les étapes d’utilisation et les limites à connaître.</p></section>
    <section className="service-hub-grid">{services.map((item)=><Link href={item.href} className="service-hub-card" key={item.href}><h2>{item.title}</h2><p>{item.desc}</p><span>En savoir plus →</span></Link>)}</section>
    <section className="service-bottom"><h2>Un espace simple pour vos tâches documentaires</h2><p>Accédez aux outils depuis votre navigateur, sur ordinateur ou téléphone.</p><Link href="/studio" className="service-button">Ouvrir Myteck Docs</Link></section>
    <footer className="service-footer">© {new Date().getFullYear()} Myteck Docs · Une solution Myteck</footer>
  </main>;
}
