import type { Metadata } from "next";
import ServiceLanding from "../ServiceLanding";
import "../services.css";

export const metadata: Metadata = {
  title: "Créer un CV professionnel en ligne | Myteck Docs",
  description: "Créez un CV avec vos compétences, expériences et formations. Importez un PDF et préparez une version imprimable.",
  alternates: { canonical: "/services/cv" },
  openGraph: { title: "Créateur de CV en ligne | Myteck Docs", description: "Préparez, prévisualisez et imprimez un CV structuré avec Myteck Docs.", url: "/services/cv", type: "website", images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }] }
};

export default function CvPage() {
  return <ServiceLanding eyebrow="CV professionnel" title="Créez et préparez votre CV professionnel en ligne." description="Rassemblez vos coordonnées, votre profil, vos compétences, vos expériences et votre formation dans une présentation claire, puis imprimez ou enregistrez le résultat en PDF." intro="Un créateur de CV simple et accessible" benefits={["Formulaire pour les informations personnelles et professionnelles.","Rubriques dédiées au profil, aux compétences, aux expériences et à la formation.","Import d’un CV PDF pour tenter d’extraire automatiquement les informations reconnues.","Aperçu du CV avant export.","Impression depuis le navigateur ou enregistrement au format PDF."]} steps={["Ouvrez le studio et sélectionnez Créateur de CV.","Saisissez vos informations ou importez un CV PDF pour préremplir certains champs.","Vérifiez chaque rubrique, prévisualisez votre CV, puis imprimez-le ou enregistrez-le en PDF."]} faqs={[{question:"Puis-je créer un CV sans modèle existant ?",answer:"Oui. Vous pouvez remplir les champs proposés directement dans le studio."},{question:"Puis-je importer mon ancien CV ?",answer:"Oui. Le studio tente d’extraire les coordonnées et les rubriques reconnues depuis un fichier PDF. Vérifiez les informations extraites avant de les utiliser."},{question:"Comment obtenir le CV en PDF ?",answer:"Utilisez la fonction Imprimer / enregistrer en PDF de votre navigateur et choisissez l’option d’enregistrement en PDF."},{question:"Le studio rédige-t-il automatiquement mon CV avec une IA ?",answer:"Non. La version actuelle fournit un formulaire, un aperçu et une extraction de texte ; elle ne prétend pas générer automatiquement le contenu par IA."}]} />;
}
