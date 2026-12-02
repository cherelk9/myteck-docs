# Myteck Docs

Plateforme premium de création, d'organisation et de gestion de documents.

## Stack
- Next.js 15 / React 19 / TypeScript
- Supabase Auth, PostgreSQL et Storage privé
- Architecture prête pour les outils PDF et les paiements Campay

## Démarrage local
1. Installer Node.js 20 ou supérieur.
2. Copier `.env.example` vers `.env.local`.
3. Renseigner l'URL Supabase et la clé publishable du projet.
4. Installer et démarrer :

```bash
npm install
npm run dev
```

## Variables
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Ne jamais placer une clé `service_role` ou `sb_secret_*` dans les variables publiques du navigateur.

## Fonctionnalités en cours
- Authentification par e-mail et mot de passe
- Tableau de bord utilisateur
- Création et liste de documents personnels
- Stockage privé des fichiers
- Préparation des modules de modèles, PDF et paiements
