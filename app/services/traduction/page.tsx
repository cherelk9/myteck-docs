import type { Metadata } from "next";
import ServiceLanding from "../ServiceLanding";
import "../services.css";

export const metadata: Metadata = {
  title: "Traduction de textes et PDF | Myteck Docs",
  description: "Traduisez vos textes et PDF en français, anglais, espagnol, allemand, portugais ou chinois avec Myteck Docs.",
  alternates: { canonical: "/services/traduction" },
  openGraph: { title: "Traduction de textes et PDF | Myteck Docs", description: "Traduisez des textes et extrayez le contenu de PDF avec Myteck Docs.", url: "/services/traduction", type: "website", images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }] }
};

export default function TranslationPage() {
  return <ServiceLanding eyebrow="Traduction en ligne" title="Traduisez vos textes et documents PDF avec Myteck Docs." description="Préparez une traduction entre six langues prises en charge. Collez votre texte ou importez un PDF : le texte est extrait avant d’être envoyé au service de traduction." intro="Un outil de traduction pratique pour vos contenus" benefits={["Langues disponibles : français, anglais, espagnol, allemand, portugais et chinois.","Import d’un PDF et extraction du texte page par page.","Reconnaissance OCR pour certaines pages PDF scannées.","Téléchargement du résultat au format texte.","Aucun compte Myteck Docs requis pour ouvrir le studio."]} steps={["Ouvrez le studio Myteck Docs et choisissez l’outil Traduction.","Sélectionnez les langues source et cible, puis collez un texte ou importez un PDF.","Lancez la traduction, relisez le résultat et téléchargez le texte."]} faqs={[{question:"Quelles langues sont disponibles ?",answer:"Le studio propose le français, l’anglais, l’espagnol, l’allemand, le portugais et le chinois."},{question:"Puis-je traduire un PDF ?",answer:"Oui. Le studio extrait le texte du PDF, y compris avec OCR pour certaines pages scannées, puis le transmet au service de traduction."},{question:"La traduction est-elle garantie parfaite ?",answer:"Non. Le service tiers peut appliquer des quotas ou interrompre les longs traitements. Relisez toujours le résultat, surtout pour les documents officiels, juridiques ou professionnels."},{question:"Puis-je traduire des documents confidentiels ?",answer:"Évitez d’envoyer des informations confidentielles ou sensibles : le texte est transmis à un service de traduction tiers."}]} />;
}
