# Sécurité — Myteck Docs

## Règle absolue sur les secrets

- Ne jamais committer `.env.local`, `.env.production`, un fichier de credentials, une clé privée ou un export de compte.
- Les valeurs `NEXT_PUBLIC_*` sont publiques par conception et sont intégrées au navigateur. Elles ne doivent contenir que des informations réellement publiables, comme l'URL Supabase et la clé publishable.
- Une clé Supabase `service_role`, une clé secrète de fournisseur, un secret de webhook, un mot de passe ou un jeton privé ne doit jamais porter le préfixe `NEXT_PUBLIC_`.
- En local, enregistrer les valeurs privées dans `.env.local`, à la racine du projet. Ce fichier est ignoré par Git.
- En production, enregistrer les variables privées dans les paramètres Environment Variables du projet Vercel, puis redéployer.
- `.env.example` ne contient que des noms de variables et des valeurs fictives. Ne jamais y copier une vraie clé.

## Configuration locale

Copier `.env.example` vers `.env.local`, puis remplacer les valeurs fictives par les variables nécessaires au développement local. Ne pas envoyer `.env.local) sur GitHub.

## Contrôles de sécurité attendus

- RLS activé sur chaque table exposée dans le schéma public.
- Les politiques de données privées vérifient l'identité propriétaire avec `auth.uid()`.
- Le bucket `user-documents` reste privé et limite les chemins au dossier de l'utilisateur connecté.
- Les rôles `anon` et `authenticated` ne reçoivent pas les privilèges SQL `TRUNCATE`, `REFERENCES` ou `TRIGGER`.
- Les tables de paiement restent inaccessibles aux clients tant que les paiements ne sont pas implémentés côté serveur.
- Toute API sensible vérifie la session côté serveur, valide strictement les entrées et ne fait jamais confiance aux données du navigateur.

## Après toute suspicion de fuite

1. Révoquer immédiatement la clé concernée chez son fournisseur.
2. Générer une nouvelle clé.
3. Mettre à jour les variables d'environnement Vercel et les environnements locaux autorisés.
4. Redéployer et vérifier les journaux.
5. Supprimer la valeur du dépôt et traiter l'historique Git si elle a déjà été publiée. Supprimer le fichier du dernier commit ne suffit pas à invalider une clé compromise.
