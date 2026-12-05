import type { Metadata } from "next";
import Link from "next/link";
import "../services.css";

export const metadata: Metadata = {
  title: "Tous les services Myteck Docs : CV, traduction, documents et gestion",
  description:
    "Découvrez les services Myteck Docs : création de CV, traduction de textes et PDF, retouche d'images, documents, tableurs, gestion de stock, ventes, factures, clients et suivi d'activité.",
  alternates: { canonical: "/services/gestion-commerciale" },
  keywords: [
    "Myteck Docs",
    "création CV en ligne Cameroun",
    "traduction texte PDF en ligne",
    "retouche image en ligne",
    "création documents et tableurs",
    "logiciel gestion de stock Cameroun",
    "suivi ventes et marges",
    "gestion commerciale",
    "devis factures PDF",
    "gestion clients et dettes",
    "gestion caisse recettes dépenses"
  ],
  openGraph: {
    title: "Tous les services et outils Myteck Docs",
    description:
      "CV, traduction, retouche d'image, documents, tableurs et outils de gestion commerciale dans une seule plateforme.",
    url: "/services/gestion-commerciale",
    type: "website"
  }
};

const serviceGroups = [
  {
    title: "Création de CV professionnel",
    description:
      "Préparez un CV structuré avec vos coordonnées, votre profil, vos compétences, vos expériences et votre formation. Importez un CV PDF pour tenter d'en extraire les informations reconnues, prévisualisez le résultat puis imprimez-le ou enregistrez-le en PDF.",
    href: "/services/cv",
    label: "Découvrir le créateur de CV"
  },
  {
    title: "Traduction de textes et de PDF",
    description:
      "Traduisez des textes entre le français, l'anglais, l'espagnol, l'allemand, le portugais et le chinois. Importez un PDF pour en extraire le texte ; certaines pages scannées peuvent être traitées par OCR. Le résultat peut être téléchargé au format texte.",
    href: "/services/traduction",
    label: "Découvrir la traduction"
  },
  {
    title: "Retouche d'images en ligne",
    description:
      "Importez une image, ajustez sa luminosité, son contraste et sa saturation directement dans le navigateur, puis exportez le résultat au format PNG.",
    href: "/services/retouche-image",
    label: "Découvrir la retouche d'image"
  },
  {
    title: "Documents et tableurs",
    description:
      "Créez et modifiez des documents personnels et des feuilles de calcul. Travaillez avec des cellules modifiables, utilisez les formules SUM, AVERAGE, MIN, MAX, COUNT et les opérations arithmétiques, puis exportez les feuilles de calcul en CSV.",
    href: "/services/documents-et-tableurs",
    label: "Découvrir les documents et tableurs"
  },
  {
    title: "Création et organisation de fichiers",
    description:
      "Depuis votre espace utilisateur, créez et retrouvez vos documents personnels, organisez vos fichiers et accédez aux contenus enregistrés dans votre espace protégé. Le tableau de bord propose notamment des entrées pour les documents vierges, tableurs, PDF et présentations.",
    href: "/",
    label: "Accéder à mon espace"
  }
];

const businessModules = [
  {
    title: "Gestion des stocks et des produits",
    text: "Enregistrez les produits, références, quantités, seuils minimums, prix d'achat et prix de vente, puis suivez les mouvements et la disponibilité du stock."
  },
  {
    title: "Suivi des ventes et des marges",
    text: "Enregistrez les ventes et suivez les indicateurs commerciaux, notamment les marges journalières calculées à partir des données de vente."
  },
  {
    title: "Fichier clients",
    text: "Centralisez les informations utiles sur les clients et retrouvez les opérations qui leur sont associées."
  },
  {
    title: "Devis, factures et PDF",
    text: "Gérez les devis et factures, suivez leurs statuts et les montants réglés, générez des documents PDF et vérifiez les factures à l'aide du mécanisme prévu."
  },
  {
    title: "Dettes, échéances et rappels",
    text: "Suivez les montants dus, les paiements déjà reçus, les soldes et les échéances. Des notifications peuvent signaler les dettes arrivées à échéance."
  },
  {
    title: "Caisse, recettes et dépenses",
    text: "Enregistrez les entrées et sorties d'argent avec leurs catégories, descriptions et dates afin de garder une trace des mouvements financiers."
  },
  {
    title: "Gestion d'entreprise et vendeurs",
    text: "Des fonctions de gestion d'entreprise et de suivi des vendeurs sont prévues avec des accès différenciés selon les rôles et les autorisations."
  },
  {
    title: "Rapports et documents de gestion",
    text: "Consultez les données de gestion et produisez des rapports PDF pour conserver une synthèse de l'activité."
  },
  {
    title: "Photos de produits et justificatifs",
    text: "Associez des photos aux produits dans les espaces autorisés et conservez les fichiers générés dans les espaces de stockage prévus."
  }
];

const faqs = [
  {
    question: "Quels services Myteck Docs propose-t-il ?",
    answer:
      "Myteck Docs rassemble des outils de création de CV, traduction de textes et PDF, retouche d'images, création et gestion de documents et tableurs, ainsi que des modules de gestion commerciale et d'entreprise."
  },
  {
    question: "Myteck Docs permet-il de gérer un stock et les ventes ?",
    answer:
      "Oui. Les modules commerciaux couvrent notamment les produits, les quantités en stock, les mouvements, les ventes et les indicateurs de marge."
  },
  {
    question: "Peut-on créer un CV et traduire un PDF ?",
    answer:
      "Oui. Des pages dédiées décrivent le créateur de CV et l'outil de traduction de textes et PDF. Les résultats extraits ou traduits doivent être relus."
  },
  {
    question: "Peut-on retoucher une image ?",
    answer:
      "Oui. L'outil actuel permet de régler la luminosité, le contraste et la saturation, puis d'exporter une image PNG."
  },
  {
    question: "Les données de gestion sont-elles publiques ?",
    answer:
      "Non. Cette page présente les services. Les documents personnels et les opérations commerciales restent dans les espaces protégés et nécessitent les autorisations appropriées."
  },
  {
    question: "Myteck Docs est-il accessible depuis le Cameroun ?",
    answer:
      "La plateforme est accessible en ligne depuis le Cameroun et d'autres pays, sous réserve d'une connexion Internet."
  }
];

export default function MyteckServicesOverviewPage() {
  return (
    <main className="service-page">
      <header className="service-header">
        <Link href="/services" className="service-brand" aria-label="Myteck Docs, accueil des services">
          <span className="service-mark">M</span>
          <span>myteck<span className="service-brand-light">docs</span></span>
        </Link>
        <nav>
          <Link href="/services">Tous les services</Link>
          <Link href="/studio">Ouvrir le studio</Link>
        </nav>
      </header>

      <section className="service-hero">
        <p className="service-eyebrow">La boîte à outils Myteck Docs</p>
        <h1>Des outils pour vos documents, vos images et la gestion de votre activité.</h1>
        <p className="service-lead">
          Créez un CV, traduisez un texte ou un PDF, retouchez une image, travaillez sur
          vos documents et tableurs, et gérez les opérations commerciales de votre
          activité depuis une seule plateforme.
        </p>
        <div className="service-cta">
          <Link href="/studio" className="service-button">Découvrir le studio</Link>
          <Link href="/" className="service-text-link">Accéder à mon espace</Link>
        </div>
        <p className="service-note">
          Myteck Docs · Des outils accessibles depuis le Cameroun et l'international.
        </p>
      </section>

      <section className="service-section">
        <h2>Nos services documentaires et nos outils en ligne</h2>
        <p className="service-lead" style={{ color: "#53627a", fontSize: 16 }}>
          Retrouvez les outils disponibles et consultez leur présentation détaillée.
        </p>
      </section>
      <section className="service-hub-grid">
        {serviceGroups.map((item) => (
          <article className="service-hub-card" key={item.title}>
            <h2>{item.title}</h2>
            <p>{item.description}</p>
            <Link href={item.href}>{item.label} →</Link>
          </article>
        ))}
      </section>

      <section className="service-section">
        <h2>Gestion commerciale et gestion d'entreprise</h2>
        <p className="service-lead" style={{ color: "#53627a", fontSize: 16 }}>
          Des fonctions complémentaires pour suivre les produits, les opérations de vente,
          les paiements et l'activité de l'entreprise.
        </p>
      </section>
      <section className="service-hub-grid">
        {businessModules.map((item) => (
          <article className="service-hub-card" key={item.title}>
            <h2>{item.title}</h2>
            <p>{item.text}</p>
          </article>
        ))}
      </section>

      <section className="service-section service-faq">
        <h2>Questions fréquentes sur les services Myteck Docs</h2>
        {faqs.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>

      <section className="service-bottom">
        <h2>Retrouvez les outils Myteck Docs au même endroit</h2>
        <p>Ouvrez le studio ou connectez-vous à votre espace pour accéder aux fonctions autorisées par votre compte.</p>
        <Link href="/studio" className="service-button">Ouvrir Myteck Docs</Link>
      </section>

      <footer className="service-footer">
        © {new Date().getFullYear()} Myteck Docs · Une solution Myteck
      </footer>
    </main>
  );
}
