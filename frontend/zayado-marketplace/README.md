# zayado-marketplace — vitrine marketplace Zayado

Vitrine publique de la marketplace Zayado, construite sur le template **Martfury React 3.0**
(Nouthemes, ThemeForest — sources d'origine dans `templete/`).
Next.js 15 (App Router) · React 19 · Ant Design 6 · Redux Toolkit · SCSS.

## Ce que fait la vitrine

| Parcours | Pages | API Zayado |
|---|---|---|
| Catalogue, rayons, boutiques, recherche | `/`, `/shop`, `/category/[slug]`, `/product/[pid]`, `/stores`, `/store/[slug]`, `/search` | `GET /api/catalogue/…` (`marketplace_ext.py`, public, lecture seule) |
| Compte (mêmes comptes que l'application) | `/account/login`, `/account/register`, `/account/user-information` | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me` |
| Panier, favoris, comparateur | `/account/shopping-cart`, `/account/wishlist`, `/account/compare` | prix et stock relus à chaque affichage (`/api/catalogue/produits?ids=…`) |
| Commande et paiement multi-vendeurs | `/account/checkout`, `/account/payment-success` | `POST /api/marketplace/commandes`, `POST /api/marketplace/commandes/{id}/verifier` |
| Suivi des commandes | `/account/orders`, `/account/orders/[id]` | `GET /api/marketplace/commandes[/{id}]` |
| Vendre sur Zayado | `/vendor/become-a-vendor`, `/vendor/onboarding` | `POST /api/marketplace/vendeur/demande` |
| Espace client (profil CLIENT) | `/espace-client` (tableau de bord), `/account/*` | commandes, rendez-vous, messages (`/api/marketplace/*`) |
| Espace vendeur (profil VENDEUR, déplacé de Zayado App) | `/espace-vendeur?onglet=…` | `/api/vendeur/*` |
| Espace administrateur (ADMIN Marketplace) | `/espace-admin` | `/api/admin/marketplace/*` |

Les trois espaces sont gardés par `src/zayado/GardeEspace.jsx` (droits lus dans `GET /api/marketplace/moi` → `tableaux_de_bord` ;
sans session : connexion puis retour ; sans droit : accueil) et chaque API revérifie le profil côté serveur.
Les espaces pro (`src/espace-pro`) utilisent Tailwind 4, confiné à l'élément `.zy-pro` par `postcss/portee-zy-pro.js` :
la vitrine Martfury n'en reçoit aucun style.
| Nouveautés par e-mail | toutes les pages | `POST /api/leads` (source `marketplace-newsletter`) |

**Commande** (`marketplace_commandes_ext.py`) : le serveur relit chaque produit (en ligne, vendeur actif, stock),
recalcule prix et frais de port, crée UNE commande (`commerce_orders`, kind `marketplace`) et une ligne par produit
(`marketplace_lignes`, vendeur, prix payé). Le paiement passe par le fournisseur actif (Mollie ou Stripe, Admin ›
Paiements). Au paiement confirmé (webhook, ou relecture au retour) : stock décrémenté, commission figée, cloche et
e-mail à chaque vendeur, e-mail de confirmation à l'acheteur. Les ventes entrent dans le bilan et les reversements
des vendeurs ; chaque vendeur voit ses commandes (avec l'adresse de livraison) dans l'onglet **Commandes** de son
espace vendeur et y renseigne l'expédition (transporteur, numéro), visible par l'acheteur.

Aucune donnée fictive : avis clients, marques, promotions, bannières et blog du template ne sont pas affichés tant
que le backend ne les gère pas.

## Lancer en local

### Avec Docker (toute la plateforme)

```powershell
# Windows : script prêt à l'emploi (choisit les ports libres, crée .env)
powershell -ExecutionPolicy Bypass -File infrastructure_securite/docker/demarrer-local.ps1 -Reconstruire
```
ou
```bash
docker compose -f infrastructure_securite/docker/compose.dev.yml up --build
```
Marketplace : http://localhost:8083 (port `PORT_MARKETPLACE`). Sans clé Mollie/Stripe dans
`infrastructure_securite/docker/.env`, le paiement est **simulé** (`MARKETPLACE_PAIEMENT_SIMULE=1`, jamais en
production) : la commande passe directement à « Payée ». Avec une clé **de test** (`MOLLIE_API_KEY=test_…`), la vraie
page de paiement Mollie s'ouvre ; au retour, la vitrine relit le paiement chez Mollie (pas besoin de webhook en local).

### Sans Docker (développement de la vitrine)

API locale sur le port 8001 (Docker ci-dessus, ou `uvicorn`), puis :
```bash
cd frontend/zayado-marketplace
cp .env.example .env.local      # BACKEND_URL=http://127.0.0.1:8001
npm ci
npm run dev                     # http://localhost:3000
```
Pour que le retour de paiement revienne sur ce serveur : `MARKETPLACE_URL=http://localhost:3000` côté API.

### Vérification bout en bout

`verification/seed.py` remplit une base SQLite **jetable** (2 boutiques, 6 produits) et `verification/parcours.py`
(Playwright) rejoue 56 vérifications : catalogue, filtres, fiche, compte, panier, commande, paiement simulé,
stock, suivi, mobile. Voir l'en-tête de chaque script.

## Production (Railway)

Service : Root Directory vide, Dockerfile Path `frontend/zayado-marketplace/Dockerfile`, `PORT=8080`,
`BACKEND_URL=http://${{Backend.RAILWAY_PRIVATE_DOMAIN}}:8001`, healthcheck `/`.
Variables de build : `NEXT_PUBLIC_SITE_URL` (adresse publique de la vitrine), `NEXT_PUBLIC_URL_APP`.
Côté API (Backend **et** worker) : `MARKETPLACE_URL` (adresse publique de la vitrine), `MARKETPLACE_FRAIS_PORT`,
`MARKETPLACE_FRANCO`. Ne jamais poser `MARKETPLACE_PAIEMENT_SIMULE` en production.
