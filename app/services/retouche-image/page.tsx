import type { Metadata } from "next";
import ServiceLanding from "../ServiceLanding";
import "../services.css";

export const metadata: Metadata = {
  title: "Retouche d’image en ligne | Myteck Docs",
  description: "Retouchez vos images en ligne : réglez luminosité, contraste et saturation, puis exportez le résultat en PNG.",
  alternates: { canonical: "/services/retouche-image" },
  openGraph: { title: "Retouche d’image en ligne | Myteck Docs", description: "Ajustez vos images dans votre navigateur avec Myteck Docs.", url: "/services/retouche-image", type: "website", images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Logo Myteck Docs" }] }
};

export default function ImageEditingPage() {
  return <ServiceLanding eyebrow="Retouche d’image" title="Ajustez vos images directement dans votre navigateur." description="Importez une image, modifiez sa luminosité, son contraste et sa saturation, puis exportez une nouvelle image au format PNG." intro="Les réglages essentiels pour améliorer une image" benefits={["Import de fichiers image depuis votre appareil.","Réglage de la luminosité.","Réglage du contraste.","Réglage de la saturation des couleurs.","Export du résultat au format PNG."]} steps={["Ouvrez le studio Myteck Docs et choisissez Retouche d’image.","Importez une image puis ajustez les curseurs selon le résultat souhaité.","Exportez l’image retouchée au format PNG."]} faqs={[{question:"Mes images sont-elles envoyées sur un serveur ?",answer:"Les réglages et l’export de cette fonction sont réalisés localement dans votre navigateur."},{question:"Quels réglages sont disponibles ?",answer:"La version actuelle permet d’ajuster la luminosité, le contraste et la saturation."},{question:"Puis-je supprimer l’arrière-plan avec cet outil ?",answer:"Non. La suppression d’arrière-plan et la retouche générative ne font pas partie des fonctions actuelles."}]} />;
}
