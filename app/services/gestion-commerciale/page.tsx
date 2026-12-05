import type { Metadata } from "next";
import Link from "next/link";
import "../services.css";

export const metadata: Metadata = {
  title: "Gestion de stock, ventes et facturation au Cameroun | Myteck Docs",
  description:
    "Découvrez les outils Myteck Docs de gestion commerciale : suivi du stock, produits, ventes, clients, devis, factures, dettes, caisse et rapports de gestion. Une solution accessible depuis le Cameroun.",
  alternates: { canonical: "/services/gestion-commerciale" },
  keywords: [
    "logiciel de gestion de stock Cameroun",
    "application de gestion de stock",
    "suivi des ventes",
    "gestion commerciale",
    "gestion des produits",
    "facturation et devis",
    "suivi des dettes clients",
    "gestion de caisse",
    "rapport de gestion",
    "Myteck Docs"
  ],
  openGraph: {
    title: "Gestion de stock et d'activité commerciale | Myteck Docs",
    description:
      "Suivez vos produits, stocks, ventes, clients, factures, dettes et mouvements de caisse avec Myteck Docs.",
    url: "/services/gestion-commerciale",
    type: "website"
  }
};

const modules = [
  {
    title: "Gestion des stocks et des produits",
    text: "Enregistrez vos produits, leurs références, quantités, seuils minimums, prix d'achat et prix de vente. Suivez les mouvements de stock et les niveaux de disponibilité."
  },
  {
    title: "Suivi des ventes et des marges",
    text: "Consignez les mouvements de vente et consultez les indicateurs de ventes et de coût des marchandises afin de suivre la marge journalière."
  },
  {
    title: "Clients et fournisseurs de données commerciales",
    text: "Centralisez les informations de vos clients, notamment leurs coordonnées, pour retrouver plus facilement les opérations qui les concernent."
  },
  {
    title: "Devis, factures et justificatifs PDF",
    text: "Préparez des devis et des factures, suivez leur statut et les montants réglés, puis générez des documents PDF. Les factures disposent également d'un mécanisme de vérification."
  },
  {
    title: "Dettes et paiements clients",
    text: "Enregistrez les sommes dues, les montants déjà payés et les échéances. Des rappels peuvent signaler les dettes arrivées à échéance."
  },
  {
    title: "Caisse, recettes et dépenses",
    text: "Enregistrez les entrées et sorties d'argent, leur catégorie, leur description et leur date pour garder une trace des mouvements de caisse."
  },
  {
    title: "Gestion d'entreprise et équipe commerciale",
    text: "Les espaces de gestion d'entreprise comprennent des fonctions dédiées aux activités commerciales et aux vendeurs autorisés, avec des accès séparés selon les rôles."
  },
  {
    title: "Rapports et documents de gestion",
    text: "Consultez des données de gestion et produisez des rapports PDF pour conserver une synthèse des activités."
  }
];

const faqs = [
  {
    question: "Myteck Docs permet-il de gérer un stock de produits ?",
    answer:
      "Oui. Le module de gestion permet d'enregistrer des produits, leurs quantités, seuils minimums, prix d'achat et de vente, ainsi que de suivre les mouvements de stock."
  },
  {
    question: "Peut-on suivre les ventes et les marges ?",
    answer:
      "Le module suit les mouvements de vente et calcule des indicateurs journaliers à partir des quantités vendues, du coût unitaire et du prix de vente enregistré."
  },
  {
    question: "Peut-on créer des devis et des factures ?",
    answer:
      "Les fonctions de gestion comprennent l'enregistrement de devis et de factures, le suivi de leur statut et des paiements, ainsi que la génération de documents PDF."
  },
  {
    question: "Peut-on suivre les dettes des clients ?",
    answer:
      "Oui. Les informations de dette comprennent le client, le montant total, le montant payé, le solde, l'échéance et le statut. Des rappels d'échéance sont également prévus dans le module."
  },
  {
    question: "Le module est-il accessible publiquement sans compte ?",
    answer:
      "Cette page présente les fonctionnalités. Les opérations de gestion et les données commerciales restent dans les espaces de travail protégés de Myteck Docs et nécessitent une connexion autorisée."
  },
  {
    question: "Myteck Docs est-il conçu pour le Cameroun ?",
    answer:
      "Myteck Docs est accessible en ligne et présente notamment les montants commerciaux en FCFA. L'accès dépend d'une connexion Internet et des autorisations du compte."
  }
];

export default function BusinessManagementServicePage() {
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
        <p className="service-eyebrow">Gestion commerciale et d'entreprise</p>
        <h1>Gérez vos stocks, vos ventes et votre activité avec Myteck Docs.</h1>
        <p className="service-lead">
          Une plateforme pour suivre les produits, les mouvements de stock, les ventes,
          les clients, les devis, les factures, les dettes, la caisse et les rapports
          de gestion, depuis le Cameroun ou ailleurs.
        </p>
        <div className="service-cta">
          <Link href="/" className="service-button">Accéder à mon espace</Link>
          <Link href="/services" className="service-text-link">Voir tous les services</Link>
        </div>
        <p className="service-note">
          Myteck Docs · Les données commerciales restent dans les espaces protégés des utilisateurs autorisés.
        </p>
      </section>

      <section className="service-section">
        <h2>Des outils pour suivre les opérations de votre activité</h2>
        <p className="service-lead" style={{ color: "#53627a", fontSize: 16 }}>
          Retrouvez les principaux modules de gestion disponibles dans Myteck Docs.
        </p>
      </section>

      <section className="service-hub-grid">
        {modules.map((item) => (
          <article className="service-hub-card" key={item.title}>
            <h2>{item.title}</h2>
            <p>{item.text}</p>
          </article>
        ))}
      </section>

      <section className="service-section service-faq">
        <h2>Questions fréquentes sur la gestion avec Myteck Docs</h2>
        {faqs.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>

      <section className="service-bottom">
        <h2>Découvrez les outils Myteck Docs</h2>
        <p>Accédez à votre espace de travail pour utiliser les fonctions autorisées par votre compte.</p>
        <Link href="/" className="service-button">Accéder à Myteck Docs</Link>
      </section>

      <footer className="service-footer">
        © {new Date().getFullYear()} Myteck Docs · Une solution Myteck
      </footer>
    </main>
  );
}
