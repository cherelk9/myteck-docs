import Link from "next/link";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  intro: string;
  benefits: string[];
  steps: string[];
  faqs: { question: string; answer: string }[];
};

const relatedServices = [
  { href: "/services/traduction", label: "Traduction de textes et PDF" },
  { href: "/services/cv", label: "Création de CV professionnel" },
  { href: "/services/retouche-image", label: "Retouche d’image" },
  { href: "/services/documents-et-tableurs", label: "Documents et tableurs" }
];

export default function ServiceLanding({ eyebrow, title, description, intro, benefits, steps, faqs }: Props) {
  return (
    <main className="service-page">
      <header className="service-header">
        <Link href="/services" className="service-brand" aria-label="Myteck Docs, accueil des services">
          <span className="service-mark">M</span><span>myteck<span className="service-brand-light">docs</span></span>
        </Link>
        <nav><Link href="/services">Tous les services</Link><Link href="/studio">Ouvrir le studio</Link></nav>
      </header>
      <section className="service-hero">
        <p className="service-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="service-lead">{description}</p>
        <div className="service-cta"><Link href="/studio" className="service-button">Essayer gratuitement</Link><Link href="/services" className="service-text-link">Découvrir Myteck Docs</Link></div>
        <p className="service-note">Myteck Docs · Outils documentaires accessibles depuis votre navigateur.</p>
      </section>
      <section className="service-section">
        <h2>{intro}</h2>
        <ul className="service-benefits">{benefits.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul>
      </section>
      <section className="service-section service-steps">
        <h2>Comment utiliser cet outil ?</h2>
        <ol>{steps.map((item, index) => <li key={item}><span>{index + 1}</span><p>{item}</p></li>)}</ol>
      </section>
      <section className="service-section service-faq">
        <h2>Questions fréquentes</h2>
        {faqs.map((item) => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}
      </section>
      <section className="service-section" aria-labelledby="related-services">
        <h2 id="related-services">Découvrez aussi nos autres outils</h2>
        <ul className="service-benefits">{relatedServices.map((item) => <li key={item.href}><span aria-hidden="true">↗</span><Link href={item.href}>{item.label}</Link></li>)}</ul>
      </section>
      <section className="service-bottom">
        <h2>Prêt à commencer avec Myteck Docs ?</h2>
        <p>Accédez à vos outils depuis un navigateur, au Cameroun comme ailleurs.</p>
        <Link href="/studio" className="service-button">Accéder au studio</Link>
      </section>
      <footer className="service-footer">© {new Date().getFullYear()} Myteck Docs · Une solution Myteck</footer>
    </main>
  );
}
