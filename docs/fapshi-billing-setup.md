# Mise en service de Fapshi — Myteck Docs

## Ce que la branche prépare
- Essai Premium Plus de 3 jours pour chaque nouveau compte.
- Exemption permanente pour les deux comptes administrateurs configurés dans la migration.
- Formules Classique, VIP, Premium et Premium Plus.
- Paiement hébergé Fapshi (Initiate Pay), confirmation par webhook et vérification serveur du statut.
- Les paiements réels restent désactivés tant que les secrets de production ne sont pas configurés.

## Secrets Cloudflare requis
Ajouter les secrets suivants au Worker `myteck-docs` (ne jamais les committer) :
- `SUPABASE_SERVICE_ROLE_KEY` — clé service role du projet Supabase myteck-docs.
- `FAPSHI_API_USER` — API user du service Fapshi.
- `FAPSHI_API_KEY` — clé API Fapshi.
- `FAPSHI_WEBHOOK_SECRET` — secret webhook défini dans le tableau de bord Fapshi.

Ajouter la variable Worker non secrète :
- `FAPSHI_ENV=sandbox` pour les tests; utiliser `live` uniquement après validation.

Le code utilise `https://sandbox.fapshi.com` par défaut et `https://live.fapshi.com` uniquement si `FAPSHI_ENV=live`.

## Configuration du service Fapshi
1. Créer un service Fapshi pour Myteck Docs.
2. Récupérer les identifiants Sandbox et commencer les tests.
3. Définir un secret webhook et configurer l’URL :
   `https://myteck-docs.cherel-ongouda.workers.dev/api/billing/webhook`
4. Tester une transaction Sandbox de bout en bout.
5. Demander l’activation Live à Fapshi et basculer `FAPSHI_ENV` à `live` seulement après validation.

## Déploiement
1. Appliquer la migration SQL `supabase/migrations/20261205090000_fapshi_subscriptions.sql` sur le projet `myteck-docs`.
2. Configurer les secrets/variables du Worker Cloudflare.
3. Déployer par le flux Cloudflare Workers prévu pour le dépôt.
4. Effectuer un paiement Sandbox, vérifier le webhook et confirmer que l’abonnement n’est activé qu'après le statut fournisseur `SUCCESSFUL`.

Aucun secret, compte marchand ou contrat Fapshi n'est créé automatiquement par cette intégration.
