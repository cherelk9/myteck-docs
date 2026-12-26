import type { Metadata } from "next";
import ServiceLanding from "../ServiceLanding";
import "../services.css";

export const metadata: Metadata = {
  title: "Créer des documents et tableurs | Myteck Docs",
  description: "Créez vos documents et tableurs en ligne, utilisez des formules simples et exportez vos feuilles de calcul en CSV.",
  alternates: { canonical: "/services/documents-et-tableurs" },
  openGraph: { title: "Documents et tableurs en ligne | Myteck Docs", description: "Créez, modifiez et organisez vos documents et feuilles de calcul.", url: "/services/documents-et-tableurs", type: "website", images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }] }
};

export default function DocumentsPage() {
  return <ServiceLanding eyebrow="Espace documentaire" title="Créez et organisez vos documents et tableurs." description="Myteck Docs propose un espace personnel pour créer des documents, modifier leur contenu et travailler sur des feuilles de calcul avec des formules simples." intro="Des outils pour vos travaux quotidiens" benefits={["Création et modification de documents personnels.","Enregistrement des documents dans votre espace utilisateur.","Création de feuilles de calcul avec cellules modifiables.","Formules prises en charge : SUM, AVERAGE, MIN, MAX, COUNT et opérations arithmétiques.","Export des feuilles de calcul au format CSV."]} steps={["Connectez-vous à votre espace Myteck Docs.","Créez un document ou un tableur depuis le tableau de bord.","Modifiez le contenu, enregistrez vos changements et exportez vos données si nécessaire."]} faqs={[{question:"Mes documents sont-ils publics ?",answer:"Non. Les documents sont associés à votre compte et l’éditeur vérifie l’identité de l’utilisateur avant de charger un document."},{question:"Puis-je exporter un tableur ?",answer:"Oui. Les feuilles de calcul peuvent être exportées au format CSV."},{question:"Quelles formules sont prises en charge ?",answer:"La version actuelle prend notamment en charge SUM, AVERAGE, MIN, MAX, COUNT et les opérations arithmétiques avec références de cellules."}]} />;
}
