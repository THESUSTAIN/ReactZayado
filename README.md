# Zayado — plateforme SaaS (Zayado + VisionAct)

Plateforme SaaS pour entrepreneurs : **VisionAct** (l'application des entrepreneurs : pilotage, Vision Board,
Copilote IA, Radar, bien-être, Ma Foi, agents IA, « Ton entreprise ») et les activités commerciales de
**Zayado** (abonnements, paiements, marketplace de vendeurs reliée à Shopify, tunnels de vente, accompagnement à
la reprise d'entreprise, console d'administration).

> **État du dossier documenté (audit du 2026-11-27)**
>
> - Ce README décrit le **dossier de travail local** `ReactZayado/`, pas un dépôt distant : aucun accès à
>   GitHub, Railway ou Hostinger n'a été utilisé pour le rédiger.
> - La **restructuration en blocs** (`frontend/`, `backend/zayado-backend/`, `services_partages/`, …) n'est
>   **pas encore enregistrée dans Git** : le dernier commit (`6b658f0`) contient encore l'ancienne arborescence
>   (`backend/`, `frontend/`, `WhatsApp-service/` à la racine, fichiers `railway.json`). D'après
>   `docs/infrastructure-securite/README.md`, c'est cette ancienne arborescence qui tourne en production sur
>   Railway. Ce point n'est pas vérifiable depuis le dossier (aucun accès au compte Railway).
> - **Échéance Railway** : la documentation officielle de Railway indique que les fichiers `railway.json` /
>   `railway.toml` ne sont plus lus à partir du **2026-12-01**. Voir [§9.1](#91-railway).

## Sommaire

1. [Arborescence du projet](#1-arborescence-du-projet)
2. [Technologies, frameworks et dépendances](#2-technologies-frameworks-et-dépendances)
3. [Architecture effective de l'application](#3-architecture-effective-de-lapplication)
4. [Modules et responsabilités](#4-modules-et-responsabilités)
5. [Fonctionnalités de l'application](#5-fonctionnalités-de-lapplication)
6. [Services et intégrations](#6-services-et-intégrations)
7. [Stratégie des domaines et sous-domaines](#7-stratégie-des-domaines-et-sous-domaines)
8. [Installation, configuration et utilisation](#8-installation-configuration-et-utilisation)
9. [Déploiement et exploitation](#9-déploiement-et-exploitation)
10. [Maintenance et recommandations techniques](#10-maintenance-et-recommandations-techniques)
11. [Documentation détaillée](#11-documentation-détaillée)

---

## 1. Arborescence du projet

Arborescence **générée depuis le dossier réel** le 2026-11-27 (script de lecture seule, aucun fichier modifié).

**Légende**

| Marque | Signification (vérifiée avec `git ls-files` et `git status --ignored`) |
|---|---|
| `✔` | dossier ou fichier **enregistré dans Git** (présent dans le dernier commit) |
| `＊` | dossier ou fichier **présent dans le dossier mais pas encore enregistré dans Git** (restructuration non commitée) |
| `⊘` | **local uniquement**, ignoré par Git (`.gitignore`) : contenu non détaillé (secrets, exports de base, caches, sauvegardes) |
| *(sans marque)* | même statut que le dossier parent ; un dossier sans marque mélange des éléments `✔` et `＊` |

Non détaillés car générés ou installés : `node_modules/`, `dist/`, `__pycache__/`, `.pytest_cache/`,
`.ruff_cache/`, `test-results/`, `.git/`.

### 1.1 Racine

```text
ReactZayado/
├── .emergent/   ✔
├── .github/   ＊
├── .idea/   ⊘
├── .railway/   ＊
├── .sauvegardes/   ⊘
├── archives/
├── backend/   ＊
├── bases_de_donnees/   ＊
├── Claude outputs/   ＊
├── docs/
├── frontend/   ＊
├── infrastructure_securite/   ＊
├── memory/   ✔
├── outils_dev/
├── plan/   ✔
├── services_externes/   ＊
├── services_partages/   ＊
├── test_reports/   ✔
├── tests/
├── .dockerignore   ＊
├── .gitattributes   ＊
├── .gitconfig   ✔
├── .gitignore   ✔
├── design_guidelines.json   ✔
├── p4.png   ＊
└── README.md   ✔
```

### 1.2 Détail par dossier

Chaque bloc se déplie ; l'ensemble couvre **tous** les fichiers du dossier (hors éléments générés listés ci-dessus).

<details>
<summary><code>.emergent/</code> — 9 fichiers</summary>

```text
.emergent/   ✔
├── markers/
│   ├── .bootstrap-complete
│   └── .restore-complete
├── testing/
│   └── browser_runs/
│       ├── br-5ef4eafc/
│       │   ├── result.json
│       │   └── state.json
│       ├── br-66e392bb/
│       │   ├── result.json
│       │   └── state.json
│       └── br-a854da42/
│           ├── result.json
│           └── state.json
└── emergent.yml
```

</details>

<details>
<summary><code>.github/</code> — 1 fichier</summary>

```text
.github/   ＊
└── workflows/
    └── validation.yml
```

</details>

<details>
<summary><code>.railway/</code> — 1 fichier</summary>

```text
.railway/   ＊
└── railway.ts
```

</details>

<details>
<summary><code>archives/</code> — 23 fichiers</summary>

```text
archives/
├── backend-orphelins/   ＊
│   ├── kairosApi.js
│   └── LISEZMOI.md
├── bases_de_donnees-dangereux/   ＊
│   ├── LISEZMOI.md
│   └── nettoyage_hostinger.sql
├── deploiement-ancien/   ＊
│   ├── backend.Dockerfile
│   ├── backend.railway.json
│   ├── frontend.Dockerfile
│   ├── frontend.railway.json
│   ├── whatsapp.Dockerfile
│   └── whatsapp.railway.json
└── frontend-doublons/
    ├── src-features-thesustain/   ✔
    │   ├── MaFoiApp.jsx
    │   ├── MaFoiHub.jsx
    │   ├── MemoireAide.jsx
    │   ├── memoireLogic.js
    │   ├── memoireLogic.test.js
    │   ├── MemoirePage.jsx
    │   ├── memoireStore.js
    │   ├── store.js
    │   └── thesustainData.js
    ├── App.public.tsx   ＊
    ├── App.racine.tsx   ✔
    ├── index.racine.css   ✔
    └── LISEZMOI.md   ✔
```

</details>

<details>
<summary><code>backend/</code> — 184 fichiers</summary>

```text
backend/   ＊
└── zayado-backend/
    ├── assets/
    │   ├── boutique/
    │   │   ├── confidentialite-shopify.html
    │   │   ├── produits-zayado.csv
    │   │   └── textes-a-coller.md
    │   ├── rh/
    │   │   ├── prive.xlsx
    │   │   └── reference.xlsx
    │   └── teams/
    │       ├── color.png
    │       └── outline.png
    ├── lib/
    │   ├── __init__.py
    │   ├── dates.py
    │   ├── db.py
    │   ├── fec.py
    │   ├── notifs.py
    │   ├── tunnels_modeles.py
    │   └── utilisateur.py
    ├── models/
    │   ├── __init__.py
    │   ├── copilote.py
    │   ├── pilotage.py
    │   ├── plan.py
    │   ├── radar.py
    │   ├── vision.py
    │   └── workspace.py
    ├── routers/
    │   ├── __init__.py
    │   ├── admin_tunnels.py
    │   ├── cercle.py
    │   ├── copilote.py
    │   ├── paiements_tunnels.py
    │   ├── partenaires_financement.py
    │   ├── pilotage.py
    │   ├── plan.py
    │   ├── radar.py
    │   ├── tunnels_douleurs.py
    │   ├── tunnels_publics.py
    │   └── vision.py
    ├── tests/
    │   ├── archive_serveur_distant/
    │   │   ├── backend_test.py
    │   │   ├── LISEZMOI.md
    │   │   ├── test_iter7_uploads.py
    │   │   ├── test_iteration3.py
    │   │   ├── test_iteration4.py
    │   │   ├── test_iteration5.py
    │   │   ├── test_kairos_auth_admin.py
    │   │   ├── test_leads_aimants.py
    │   │   ├── test_tscheck_admin_diagnostics.py
    │   │   ├── test_tscheck_admin_notifications.py
    │   │   ├── test_tscheck_agent_business_tester.py
    │   │   ├── test_tscheck_copilote_bienvenue.py
    │   │   ├── test_tscheck_cors_401_and_200.py
    │   │   ├── test_tscheck_db_sanitized_password_rotated.py
    │   │   ├── test_tscheck_dev_proxy_same_origin.py
    │   │   ├── test_tscheck_git_purge_script.py
    │   │   ├── test_tscheck_git_secrets_untracked.py
    │   │   ├── test_tscheck_ia_statut.py
    │   │   ├── test_tscheck_pilotage_imports.py
    │   │   ├── test_tscheck_radar_entreprise_validation.py
    │   │   ├── test_tscheck_radar_vision_endpoints.py
    │   │   ├── test_vision.py
    │   │   ├── test_zayado_iter2.py
    │   │   └── test_zayado_iter3.py
    │   ├── __init__.py
    │   ├── conftest.py
    │   ├── test_abonnement_auto.py
    │   ├── test_actu_cache_admin.py
    │   ├── test_actualite.py
    │   ├── test_admin.py
    │   ├── test_agent_business.py
    │   ├── test_agent_missions.py
    │   ├── test_architecture.py
    │   ├── test_auth_securite.py
    │   ├── test_boutique_installation.py
    │   ├── test_cession.py
    │   ├── test_compte_demo.py
    │   ├── test_compte_offre.py
    │   ├── test_connexions_whatsapp_telegram.py
    │   ├── test_crm_liaisons.py
    │   ├── test_diagnostic_fernet.py
    │   ├── test_emails_ia.py
    │   ├── test_entreprise.py
    │   ├── test_entreprise_chrono.py
    │   ├── test_entreprise_decompte.py
    │   ├── test_entreprise_drive.py
    │   ├── test_entreprise_installation.py
    │   ├── test_entreprise_source.py
    │   ├── test_essai.py
    │   ├── test_foi_cles.py
    │   ├── test_hygiene_git.py
    │   ├── test_inventaire_reference.py
    │   ├── test_marketplace.py
    │   ├── test_marque.py
    │   ├── test_migrations.py
    │   ├── test_mindset.py
    │   ├── test_offre_equipe_limite.py
    │   ├── test_paiements_config.py
    │   ├── test_pilotage.py
    │   ├── test_plan_action.py
    │   ├── test_prix_journal.py
    │   ├── test_processus_demandes.py
    │   ├── test_question_integrations.py
    │   ├── test_radar.py
    │   ├── test_relances.py
    │   ├── test_rituels.py
    │   ├── test_sauvegardes.py
    │   ├── test_schema.py
    │   ├── test_sessions_domaines.py
    │   ├── test_shopify_ext.py
    │   ├── test_stockage_et_bac_a_sable.py
    │   ├── test_suppression_groupe.py
    │   ├── test_teams_pack.py
    │   ├── test_thesustain_code.py
    │   ├── test_tunnel_zayado_iter3.py
    │   └── test_vision_partage_membres.py
    ├── actualite_ext.py
    ├── admin_plus_ext.py
    ├── agent_business_ext.py
    ├── agent_missions_ext.py
    ├── agents_perso_ext.py
    ├── apollo_ext.py
    ├── app_logs_ext.py
    ├── boutique_installation_ext.py
    ├── canaux_ext.py
    ├── carrousel_ext.py
    ├── cession_ext.py
    ├── commerce_ext.py
    ├── compte_demo_ext.py
    ├── comptes_admin_ext.py
    ├── conftest.py
    ├── connexions_vault_ext.py
    ├── crm_ext.py
    ├── demandes_collaborateur_ext.py
    ├── demarrer.py
    ├── diagnostic_ext.py
    ├── diagnostics_ext.py
    ├── Dockerfile
    ├── documents_ext.py
    ├── emails_ia_ext.py
    ├── entreprise_assistant_ext.py
    ├── entreprise_decompte.py
    ├── entreprise_excel.py
    ├── entreprise_ext.py
    ├── entreprise_installation_ext.py
    ├── entreprise_sheet_ext.py
    ├── entreprise_source_ext.py
    ├── equipe_collab_ext.py
    ├── espace_pro_ext.py
    ├── foi_ext.py
    ├── foi_pratique.py
    ├── fournisseurs_sheet.py
    ├── gamification_ext.py
    ├── heygen_routes.py
    ├── journal_ext.py
    ├── juridique_ext.py
    ├── llm_mammouth.py
    ├── marque_ext.py
    ├── mindset_contenus.py
    ├── mindset_ext.py
    ├── modules_registre.py
    ├── newsletters_ext.py
    ├── notifications_ext.py
    ├── onboarding_ext.py
    ├── organisation_ext.py
    ├── paiements_ext.py
    ├── part2_ext.py
    ├── pilotage_ext.py
    ├── prix_ext.py
    ├── processus_ext.py
    ├── push_ext.py
    ├── pytest.ini
    ├── radar_signaux.py
    ├── rappels_ext.py
    ├── relances_ext.py
    ├── reprise_conseil_ext.py
    ├── requirements.txt
    ├── revue_auto_ext.py
    ├── rituels_ext.py
    ├── server.py
    ├── sessions_domaines_ext.py
    ├── shopify_auth.py
    ├── shopify_ext.py
    ├── sso_ext.py
    ├── teams_ext.py
    ├── trello_ext.py
    ├── tunnel_zayado_ext.py
    ├── uploads_ext.py
    ├── vendeur_dokan_ext.py
    ├── victoires_ext.py
    └── vision_plus.py
```

</details>

<details>
<summary><code>bases_de_donnees/</code> — 10 fichiers</summary>

```text
bases_de_donnees/   ＊
├── outils/
│   ├── cartographie.py
│   └── dump_schema.py
├── sauvegardes/
│   ├── __init__.py
│   ├── Dockerfile
│   └── sauvegarde.py
├── schemas/
│   ├── archives/   ⊘
│   ├── historique/
│   │   ├── LISEZMOI.md
│   │   └── schema_reference_2026-10_43_tables.sql
│   └── zayado_schema_mysql.sql
├── seeds/
│   └── comptes_demo.py
└── migrer.py
```

</details>

<details>
<summary><code>Claude outputs/</code> — 8 fichiers</summary>

```text
Claude outputs/   ＊
├── connexion-lien-par-email.png
├── connexion-mobile.png
├── connexion-ordinateur.png
├── inscription-erreurs.png
├── inscription-mobile.png
├── inscription-ordinateur.png
├── parcours-entreprise.txt
└── parcours-navigateur.txt
```

</details>

<details>
<summary><code>docs/</code> — 28 fichiers</summary>

```text
docs/
├── architecture/
│   ├── ADR-001-modular-monolith.md   ＊
│   ├── ARCHITECTURE-CIBLE.md   ＊
│   ├── ARCHITECTURE.md   ✔
│   ├── AUDIT-ARBORESCENCE-PHYSIQUE.md   ＊
│   ├── INVENTAIRE-ENTREPRISE-PRO.md   ＊
│   └── SEPARATION-FRONTENDS.md   ＊
├── backend-zayado/   ＊
│   ├── FONCTIONNALITES-PAR-OFFRE.md
│   ├── PAIEMENTS-CONFIGURATION.md
│   ├── PAIEMENTS-DIAGNOSTIC.md
│   └── README.md
├── bases-de-donnees/   ＊
│   ├── INVENTAIRE-TABLES.md
│   └── README.md
├── frontend/   ＊
│   └── README.md
├── historique/   ＊
│   ├── CHANGES-verification-13-10.md
│   └── Guide_audit_refonte_architecture_Zayado.md
├── infrastructure-securite/   ＊
│   ├── CHECKLIST-DEPLOIEMENT-RAILWAY.md
│   ├── DEPLOIEMENT-HOSTINGER.md
│   ├── DEPLOIEMENT-RAILWAY.md
│   ├── DIAGNOSTIC-FERNET.md
│   ├── LOCAL-DOCKER-DESKTOP.md
│   ├── MIGRATION-RAILWAY-HOSTINGER.md
│   └── README.md
├── services-externes/   ＊
│   └── README.md
├── services-partages/   ＊
│   ├── NOTIFICATIONS.md
│   └── README.md
├── visionact/   ＊
│   ├── GUIDE-ESPACE-ENTREPRISE.md
│   └── README.md
└── AUDIT-REFONTE-2026-06.md   ✔
```

</details>

<details>
<summary><code>frontend/</code> — 1179 fichiers</summary>

```text
frontend/   ＊
├── paquets/
│   ├── noyau-api/
│   │   ├── src/
│   │   │   ├── api.test.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── noyau-session/
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   └── session.test.ts
│   │   └── package.json
│   └── README.md
├── shopify/
│   ├── aimants/
│   │   ├── lumiere.html
│   │   ├── rituel.html
│   │   ├── style.css
│   │   └── tresorerie.html
│   ├── apercu/
│   │   ├── journal-article.html
│   │   ├── journal-liste.html
│   │   ├── page-besoins.html
│   │   ├── page-cockpit.html
│   │   ├── page-liens.html
│   │   ├── page-maison.html
│   │   └── section-douleurs.html
│   ├── journal/
│   │   └── textes-a-coller.md
│   ├── outils/
│   │   ├── creer_theme_preparation.py
│   │   ├── creer_vendeur_ocushield.py
│   │   ├── generer_journal.py
│   │   ├── generer_produits.py
│   │   ├── installer_boutique.py
│   │   ├── mega_menu.py
│   │   ├── pages_hero_ocushield.py
│   │   ├── pages_vitrine.py
│   │   ├── pousser_preparation.py
│   │   ├── pousser_theme_v2.py
│   │   └── seo_collections.py
│   ├── produits/
│   │   └── produits-zayado.csv
│   ├── theme/
│   │   ├── assets/
│   │   │   ├── zayado-caveat-600.woff2
│   │   │   ├── zayado-poppins-400.woff2
│   │   │   ├── zayado-poppins-500.woff2
│   │   │   ├── zayado-poppins-600.woff2
│   │   │   ├── zayado-poppins-700.woff2
│   │   │   └── zayado.css
│   │   ├── layout/
│   │   │   └── zayado-liens.liquid
│   │   ├── sections/
│   │   │   ├── zayado-bandeau.liquid
│   │   │   ├── zayado-cartes.liquid
│   │   │   ├── zayado-contact.liquid
│   │   │   ├── zayado-douleurs.liquid
│   │   │   ├── zayado-entete.liquid
│   │   │   ├── zayado-faq.liquid
│   │   │   ├── zayado-fiche-produit.liquid
│   │   │   ├── zayado-grille-produits.liquid
│   │   │   ├── zayado-hero.liquid
│   │   │   ├── zayado-journal-article.liquid
│   │   │   ├── zayado-journal-liste.liquid
│   │   │   ├── zayado-liens.liquid
│   │   │   ├── zayado-services.liquid
│   │   │   ├── zayado-tarifs.liquid
│   │   │   └── zayado-univers.liquid
│   │   ├── snippets/
│   │   │   ├── zayado-carte-journal.liquid
│   │   │   ├── zayado-carte-produit.liquid
│   │   │   ├── zayado-date.liquid
│   │   │   └── zayado-icone.liquid
│   │   └── templates/
│   │       ├── article.journal.json
│   │       ├── blog.journal.json
│   │       ├── collection.zayado.json
│   │       ├── page.zayado-accueil.json
│   │       ├── page.zayado-besoins.json
│   │       ├── page.zayado-boutique.json
│   │       ├── page.zayado-box.json
│   │       ├── page.zayado-cockpit.json
│   │       ├── page.zayado-contact.json
│   │       ├── page.zayado-liens.json
│   │       ├── page.zayado-maison.json
│   │       ├── page.zayado-parcours.json
│   │       ├── page.zayado-services.json
│   │       ├── page.zayado-vision.json
│   │       └── product.zayado.json
│   ├── theme-v2/
│   │   ├── assets/
│   │   │   ├── animations.js
│   │   │   ├── base.css
│   │   │   ├── cart-disclosure-modal.js
│   │   │   ├── cart-disclosure-tooltip.js
│   │   │   ├── cart-drawer.js
│   │   │   ├── cart-notification.js
│   │   │   ├── cart.js
│   │   │   ├── collage.css
│   │   │   ├── collapsible-content.css
│   │   │   ├── component-accordion.css
│   │   │   ├── component-article-card.css
│   │   │   ├── component-card.css
│   │   │   ├── component-cart-drawer.css
│   │   │   ├── component-cart-items.css
│   │   │   ├── component-cart-notification.css
│   │   │   ├── component-cart.css
│   │   │   ├── component-collection-hero.css
│   │   │   ├── component-complementary-products.css
│   │   │   ├── component-deferred-media.css
│   │   │   ├── component-disclosures.css
│   │   │   ├── component-discounts.css
│   │   │   ├── component-facets.css
│   │   │   ├── component-image-with-text.css
│   │   │   ├── component-list-menu.css
│   │   │   ├── component-list-payment.css
│   │   │   ├── component-list-social.css
│   │   │   ├── component-localization-form.css
│   │   │   ├── component-mega-menu.css
│   │   │   ├── component-menu-drawer.css
│   │   │   ├── component-modal-video.css
│   │   │   ├── component-model-viewer-ui.css
│   │   │   ├── component-newsletter.css
│   │   │   ├── component-pagination.css
│   │   │   ├── component-pickup-availability.css
│   │   │   ├── component-predictive-search.css
│   │   │   ├── component-price.css
│   │   │   ├── component-product-model.css
│   │   │   ├── component-product-variant-picker.css
│   │   │   ├── component-progress-bar.css
│   │   │   ├── component-rating.css
│   │   │   ├── component-search.css
│   │   │   ├── component-show-more.css
│   │   │   ├── component-slider.css
│   │   │   ├── component-slideshow.css
│   │   │   ├── component-swatch-input.css
│   │   │   ├── component-swatch.css
│   │   │   ├── component-totals.css
│   │   │   ├── component-volume-pricing.css
│   │   │   ├── constants.js
│   │   │   ├── customer.js
│   │   │   ├── details-disclosure.js
│   │   │   ├── details-modal.js
│   │   │   ├── disclosures.js
│   │   │   ├── email-signup-banner-background-mobile.svg
│   │   │   ├── email-signup-banner-background.svg
│   │   │   ├── facets.js
│   │   │   ├── global.js
│   │   │   ├── icon-3d-model.svg
│   │   │   ├── icon-account.svg
│   │   │   ├── icon-apple.svg
│   │   │   ├── icon-arrow.svg
│   │   │   ├── icon-banana.svg
│   │   │   ├── icon-bottle.svg
│   │   │   ├── icon-box.svg
│   │   │   ├── icon-caret.svg
│   │   │   ├── icon-carrot.svg
│   │   │   ├── icon-cart-empty.svg
│   │   │   ├── icon-cart.svg
│   │   │   ├── icon-chat-bubble.svg
│   │   │   ├── icon-check-mark.svg
│   │   │   ├── icon-checkmark.svg
│   │   │   ├── icon-clipboard.svg
│   │   │   ├── icon-close-small.svg
│   │   │   ├── icon-close.svg
│   │   │   ├── icon-copy.svg
│   │   │   ├── icon-dairy-free.svg
│   │   │   ├── icon-dairy.svg
│   │   │   ├── icon-discount.svg
│   │   │   ├── icon-dryer.svg
│   │   │   ├── icon-error.svg
│   │   │   ├── icon-eye.svg
│   │   │   ├── icon-facebook.svg
│   │   │   ├── icon-filter.svg
│   │   │   ├── icon-fire.svg
│   │   │   ├── icon-gluten-free.svg
│   │   │   ├── icon-hamburger.svg
│   │   │   ├── icon-heart.svg
│   │   │   ├── icon-info.svg
│   │   │   ├── icon-instagram.svg
│   │   │   ├── icon-inventory-status.svg
│   │   │   ├── icon-iron.svg
│   │   │   ├── icon-leaf.svg
│   │   │   ├── icon-leather.svg
│   │   │   ├── icon-lightning-bolt.svg
│   │   │   ├── icon-lipstick.svg
│   │   │   ├── icon-lock.svg
│   │   │   ├── icon-map-pin.svg
│   │   │   ├── icon-minus.svg
│   │   │   ├── icon-nut-free.svg
│   │   │   ├── icon-padlock.svg
│   │   │   ├── icon-pants.svg
│   │   │   ├── icon-pause.svg
│   │   │   ├── icon-paw-print.svg
│   │   │   ├── icon-pepper.svg
│   │   │   ├── icon-perfume.svg
│   │   │   ├── icon-pinterest.svg
│   │   │   ├── icon-plane.svg
│   │   │   ├── icon-plant.svg
│   │   │   ├── icon-play.svg
│   │   │   ├── icon-plus.svg
│   │   │   ├── icon-price-tag.svg
│   │   │   ├── icon-question-mark.svg
│   │   │   ├── icon-recycle.svg
│   │   │   ├── icon-remove.svg
│   │   │   ├── icon-reset.svg
│   │   │   ├── icon-return.svg
│   │   │   ├── icon-ruler.svg
│   │   │   ├── icon-search.svg
│   │   │   ├── icon-serving-dish.svg
│   │   │   ├── icon-share.svg
│   │   │   ├── icon-shirt.svg
│   │   │   ├── icon-shoe.svg
│   │   │   ├── icon-shopify.svg
│   │   │   ├── icon-silhouette.svg
│   │   │   ├── icon-snapchat.svg
│   │   │   ├── icon-snowflake.svg
│   │   │   ├── icon-star.svg
│   │   │   ├── icon-stopwatch.svg
│   │   │   ├── icon-success.svg
│   │   │   ├── icon-tick.svg
│   │   │   ├── icon-tiktok.svg
│   │   │   ├── icon-truck.svg
│   │   │   ├── icon-tumblr.svg
│   │   │   ├── icon-twitter.svg
│   │   │   ├── icon-unavailable.svg
│   │   │   ├── icon-vimeo.svg
│   │   │   ├── icon-warning.svg
│   │   │   ├── icon-washing.svg
│   │   │   ├── icon-youtube.svg
│   │   │   ├── icon-zoom.svg
│   │   │   ├── loading-spinner.svg
│   │   │   ├── localization-form.js
│   │   │   ├── magnify.js
│   │   │   ├── main-search.js
│   │   │   ├── mask-arch.svg
│   │   │   ├── mask-blobs.css
│   │   │   ├── media-gallery.js
│   │   │   ├── newsletter-section.css
│   │   │   ├── password-modal.js
│   │   │   ├── pickup-availability.js
│   │   │   ├── predictive-search.js
│   │   │   ├── price-per-item.js
│   │   │   ├── product-form.js
│   │   │   ├── product-info.js
│   │   │   ├── product-modal.js
│   │   │   ├── product-model.js
│   │   │   ├── pubsub.js
│   │   │   ├── quantity-popover.css
│   │   │   ├── quantity-popover.js
│   │   │   ├── quick-add-bulk.js
│   │   │   ├── quick-add.css
│   │   │   ├── quick-add.js
│   │   │   ├── quick-order-list.css
│   │   │   ├── quick-order-list.js
│   │   │   ├── recipient-form.js
│   │   │   ├── search-form.js
│   │   │   ├── section-blog-post.css
│   │   │   ├── section-collection-list.css
│   │   │   ├── section-contact-form.css
│   │   │   ├── section-email-signup-banner.css
│   │   │   ├── section-featured-blog.css
│   │   │   ├── section-featured-product.css
│   │   │   ├── section-footer.css
│   │   │   ├── section-image-banner.css
│   │   │   ├── section-main-blog.css
│   │   │   ├── section-main-page.css
│   │   │   ├── section-main-product.css
│   │   │   ├── section-multicolumn.css
│   │   │   ├── section-password.css
│   │   │   ├── section-related-products.css
│   │   │   ├── section-rich-text.css
│   │   │   ├── share.js
│   │   │   ├── show-more.js
│   │   │   ├── sparkle.gif
│   │   │   ├── square.svg
│   │   │   ├── standard-actions-override.js
│   │   │   ├── template-collection.css
│   │   │   ├── template-giftcard.css
│   │   │   ├── theme-editor.js
│   │   │   ├── video-section.css
│   │   │   ├── zayado-aimant-lumiere.pdf
│   │   │   ├── zayado-aimant-rituel.pdf
│   │   │   ├── zayado-aimant-tresorerie.pdf
│   │   │   ├── zayado-caveat-600.woff2
│   │   │   ├── zayado-favoris.js
│   │   │   ├── zayado-poppins-400.woff2
│   │   │   ├── zayado-poppins-500.woff2
│   │   │   ├── zayado-poppins-600.woff2
│   │   │   ├── zayado-poppins-700.woff2
│   │   │   └── zayado.css
│   │   ├── config/
│   │   │   ├── settings_data.json
│   │   │   └── settings_schema.json
│   │   ├── layout/
│   │   │   ├── password.liquid
│   │   │   ├── theme.liquid
│   │   │   └── zayado-liens.liquid
│   │   ├── locales/
│   │   │   ├── bg.json
│   │   │   ├── cs.json
│   │   │   ├── cs.schema.json
│   │   │   ├── da.json
│   │   │   ├── da.schema.json
│   │   │   ├── de.json
│   │   │   ├── de.schema.json
│   │   │   ├── el.json
│   │   │   ├── en.default.json
│   │   │   ├── en.default.schema.json
│   │   │   ├── es.json
│   │   │   ├── es.schema.json
│   │   │   ├── fi.json
│   │   │   ├── fi.schema.json
│   │   │   ├── fr.json
│   │   │   ├── fr.schema.json
│   │   │   ├── hr.json
│   │   │   ├── hu.json
│   │   │   ├── id.json
│   │   │   ├── it.json
│   │   │   ├── it.schema.json
│   │   │   ├── ja.json
│   │   │   ├── ja.schema.json
│   │   │   ├── ko.json
│   │   │   ├── ko.schema.json
│   │   │   ├── lt.json
│   │   │   ├── nb.json
│   │   │   ├── nb.schema.json
│   │   │   ├── nl.json
│   │   │   ├── nl.schema.json
│   │   │   ├── pl.json
│   │   │   ├── pl.schema.json
│   │   │   ├── pt-BR.json
│   │   │   ├── pt-BR.schema.json
│   │   │   ├── pt-PT.json
│   │   │   ├── pt-PT.schema.json
│   │   │   ├── ro.json
│   │   │   ├── ru.json
│   │   │   ├── sk.json
│   │   │   ├── sl.json
│   │   │   ├── sv.json
│   │   │   ├── sv.schema.json
│   │   │   ├── th.json
│   │   │   ├── th.schema.json
│   │   │   ├── tr.json
│   │   │   ├── tr.schema.json
│   │   │   ├── vi.json
│   │   │   ├── zh-CN.json
│   │   │   ├── zh-CN.schema.json
│   │   │   ├── zh-TW.json
│   │   │   └── zh-TW.schema.json
│   │   ├── sections/
│   │   │   ├── announcement-bar.liquid
│   │   │   ├── apps.liquid
│   │   │   ├── bulk-quick-order-list.liquid
│   │   │   ├── cart-drawer.liquid
│   │   │   ├── cart-icon-bubble.liquid
│   │   │   ├── cart-live-region-text.liquid
│   │   │   ├── cart-notification-button.liquid
│   │   │   ├── cart-notification-product.liquid
│   │   │   ├── collage.liquid
│   │   │   ├── collapsible-content.liquid
│   │   │   ├── collection-list.liquid
│   │   │   ├── contact-form.liquid
│   │   │   ├── custom-liquid.liquid
│   │   │   ├── disclosures.liquid
│   │   │   ├── email-signup-banner.liquid
│   │   │   ├── featured-blog.liquid
│   │   │   ├── featured-collection.liquid
│   │   │   ├── featured-product.liquid
│   │   │   ├── footer-group.json
│   │   │   ├── footer.liquid
│   │   │   ├── header-group.json
│   │   │   ├── header.liquid
│   │   │   ├── image-banner.liquid
│   │   │   ├── image-with-text.liquid
│   │   │   ├── main-404.liquid
│   │   │   ├── main-article.liquid
│   │   │   ├── main-blog.liquid
│   │   │   ├── main-cart-footer.liquid
│   │   │   ├── main-cart-items.liquid
│   │   │   ├── main-collection-banner.liquid
│   │   │   ├── main-collection-product-grid.liquid
│   │   │   ├── main-list-collections.liquid
│   │   │   ├── main-page.liquid
│   │   │   ├── main-password-footer.liquid
│   │   │   ├── main-password-header.liquid
│   │   │   ├── main-product.liquid
│   │   │   ├── main-search.liquid
│   │   │   ├── multicolumn.liquid
│   │   │   ├── multirow.liquid
│   │   │   ├── newsletter.liquid
│   │   │   ├── page.liquid
│   │   │   ├── pickup-availability.liquid
│   │   │   ├── predictive-search.liquid
│   │   │   ├── quick-order-list.liquid
│   │   │   ├── related-products.liquid
│   │   │   ├── rich-text.liquid
│   │   │   ├── slideshow.liquid
│   │   │   ├── video.liquid
│   │   │   ├── zayado-bandeau.liquid
│   │   │   ├── zayado-box-v1.liquid
│   │   │   ├── zayado-cartes.liquid
│   │   │   ├── zayado-collection-seo.liquid
│   │   │   ├── zayado-coming-soon.liquid
│   │   │   ├── zayado-communaute.liquid
│   │   │   ├── zayado-contact.liquid
│   │   │   ├── zayado-douleurs.liquid
│   │   │   ├── zayado-entete.liquid
│   │   │   ├── zayado-faq.liquid
│   │   │   ├── zayado-favoris.liquid
│   │   │   ├── zayado-fiche-produit.liquid
│   │   │   ├── zayado-garanties.liquid
│   │   │   ├── zayado-grille-produits.liquid
│   │   │   ├── zayado-hero-aiguillage.liquid
│   │   │   ├── zayado-hero-anime.liquid
│   │   │   ├── zayado-hero-choix.liquid
│   │   │   ├── zayado-hero.liquid
│   │   │   ├── zayado-journal-article.liquid
│   │   │   ├── zayado-journal-liste.liquid
│   │   │   ├── zayado-liens.liquid
│   │   │   ├── zayado-marquee.liquid
│   │   │   ├── zayado-meme-style.liquid
│   │   │   ├── zayado-pied.liquid
│   │   │   ├── zayado-recherche.liquid
│   │   │   ├── zayado-services.liquid
│   │   │   ├── zayado-tarifs.liquid
│   │   │   ├── zayado-tunnel.liquid
│   │   │   └── zayado-univers.liquid
│   │   ├── snippets/
│   │   │   ├── article-card.liquid
│   │   │   ├── buy-buttons.liquid
│   │   │   ├── card-collection.liquid
│   │   │   ├── card-product.liquid
│   │   │   ├── cart-disclosure-indicator.liquid
│   │   │   ├── cart-drawer.liquid
│   │   │   ├── cart-notification.liquid
│   │   │   ├── country-localization.liquid
│   │   │   ├── facets.liquid
│   │   │   ├── gift-card-recipient-form.liquid
│   │   │   ├── header-drawer.liquid
│   │   │   ├── header-dropdown-menu.liquid
│   │   │   ├── header-mega-menu.liquid
│   │   │   ├── header-search.liquid
│   │   │   ├── icon-accordion.liquid
│   │   │   ├── icon-with-text.liquid
│   │   │   ├── language-localization.liquid
│   │   │   ├── loading-spinner.liquid
│   │   │   ├── meta-tags.liquid
│   │   │   ├── pagination.liquid
│   │   │   ├── price-facet.liquid
│   │   │   ├── price.liquid
│   │   │   ├── product-disclosures.liquid
│   │   │   ├── product-media-gallery.liquid
│   │   │   ├── product-media-modal.liquid
│   │   │   ├── product-media.liquid
│   │   │   ├── product-thumbnail.liquid
│   │   │   ├── product-variant-options.liquid
│   │   │   ├── product-variant-picker.liquid
│   │   │   ├── progress-bar.liquid
│   │   │   ├── quantity-input.liquid
│   │   │   ├── quick-order-list-row.liquid
│   │   │   ├── quick-order-list.liquid
│   │   │   ├── quick-order-product-row.liquid
│   │   │   ├── share-button.liquid
│   │   │   ├── social-icons.liquid
│   │   │   ├── swatch-input.liquid
│   │   │   ├── swatch.liquid
│   │   │   ├── unit-price.liquid
│   │   │   ├── zayado-aimant.liquid
│   │   │   ├── zayado-carte-journal.liquid
│   │   │   ├── zayado-carte-produit.liquid
│   │   │   ├── zayado-date.liquid
│   │   │   └── zayado-icone.liquid
│   │   ├── templates/
│   │   │   ├── 404.json
│   │   │   ├── article.journal.json
│   │   │   ├── article.json
│   │   │   ├── blog.journal.json
│   │   │   ├── blog.json
│   │   │   ├── cart.json
│   │   │   ├── collection.json
│   │   │   ├── collection.zayado.json
│   │   │   ├── gift_card.liquid
│   │   │   ├── index.json
│   │   │   ├── list-collections.json
│   │   │   ├── page.contact.json
│   │   │   ├── page.json
│   │   │   ├── page.zayado-accueil.json
│   │   │   ├── page.zayado-besoins.json
│   │   │   ├── page.zayado-box-v1.json
│   │   │   ├── page.zayado-cockpit.json
│   │   │   ├── page.zayado-coming-soon.json
│   │   │   ├── page.zayado-contact.json
│   │   │   ├── page.zayado-diagnostic.json
│   │   │   ├── page.zayado-favoris.json
│   │   │   ├── page.zayado-hero-choix.json
│   │   │   ├── page.zayado-liens.json
│   │   │   ├── page.zayado-maison.json
│   │   │   ├── page.zayado-reprise.json
│   │   │   ├── password.json
│   │   │   ├── product.json
│   │   │   ├── product.zayado.json
│   │   │   └── search.json
│   │   └── THEME_PREPARATION.txt
│   └── README.md
├── vitrine-entreprise/
│   ├── plugins/
│   │   └── health-check/
│   │       ├── health-endpoints.js
│   │       └── webpack-health-plugin.js
│   ├── public/
│   │   ├── favicon.svg
│   │   └── index.html
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   │   ├── accordion.jsx
│   │   │   │   ├── alert-dialog.jsx
│   │   │   │   ├── alert.jsx
│   │   │   │   ├── aspect-ratio.jsx
│   │   │   │   ├── avatar.jsx
│   │   │   │   ├── badge.jsx
│   │   │   │   ├── breadcrumb.jsx
│   │   │   │   ├── button.jsx
│   │   │   │   ├── calendar.jsx
│   │   │   │   ├── card.jsx
│   │   │   │   ├── carousel.jsx
│   │   │   │   ├── checkbox.jsx
│   │   │   │   ├── collapsible.jsx
│   │   │   │   ├── command.jsx
│   │   │   │   ├── context-menu.jsx
│   │   │   │   ├── dialog.jsx
│   │   │   │   ├── drawer.jsx
│   │   │   │   ├── dropdown-menu.jsx
│   │   │   │   ├── form.jsx
│   │   │   │   ├── hover-card.jsx
│   │   │   │   ├── input-otp.jsx
│   │   │   │   ├── input.jsx
│   │   │   │   ├── label.jsx
│   │   │   │   ├── menubar.jsx
│   │   │   │   ├── navigation-menu.jsx
│   │   │   │   ├── pagination.jsx
│   │   │   │   ├── popover.jsx
│   │   │   │   ├── progress.jsx
│   │   │   │   ├── radio-group.jsx
│   │   │   │   ├── resizable.jsx
│   │   │   │   ├── scroll-area.jsx
│   │   │   │   ├── select.jsx
│   │   │   │   ├── separator.jsx
│   │   │   │   ├── sheet.jsx
│   │   │   │   ├── skeleton.jsx
│   │   │   │   ├── slider.jsx
│   │   │   │   ├── sonner.jsx
│   │   │   │   ├── switch.jsx
│   │   │   │   ├── table.jsx
│   │   │   │   ├── tabs.jsx
│   │   │   │   ├── textarea.jsx
│   │   │   │   ├── toast.jsx
│   │   │   │   ├── toaster.jsx
│   │   │   │   ├── toggle-group.jsx
│   │   │   │   ├── toggle.jsx
│   │   │   │   └── tooltip.jsx
│   │   │   ├── AppHeader.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── FunnelHeader.jsx
│   │   │   ├── Logo.jsx
│   │   │   ├── MarketCard.jsx
│   │   │   ├── Marquee.jsx
│   │   │   ├── Nav.jsx
│   │   │   ├── Reveal.jsx
│   │   │   └── ServiceForm.jsx
│   │   ├── constants/
│   │   │   └── testIds/
│   │   │       ├── auth.js
│   │   │       ├── home.js
│   │   │       └── index.js
│   │   ├── context/
│   │   │   └── CartContext.jsx
│   │   ├── data/
│   │   │   ├── catalogue.js
│   │   │   ├── content.js
│   │   │   ├── diagnosticLib.js
│   │   │   ├── images.js
│   │   │   └── quiz.js
│   │   ├── hooks/
│   │   │   ├── use-toast.js
│   │   │   └── usePageMeta.js
│   │   ├── lib/
│   │   │   ├── api.js
│   │   │   └── utils.js
│   │   ├── pages/
│   │   │   ├── Besoins.jsx
│   │   │   ├── BoxPage.jsx
│   │   │   ├── BoxPreco.jsx
│   │   │   ├── Checkout.jsx
│   │   │   ├── Cockpit.jsx
│   │   │   ├── ComingSoon.jsx
│   │   │   ├── Diagnostic.jsx
│   │   │   ├── Favoris.jsx
│   │   │   ├── FichePage.jsx
│   │   │   ├── HeroChoix.jsx
│   │   │   ├── Home.jsx
│   │   │   ├── Journal.jsx
│   │   │   ├── JournalArticle.jsx
│   │   │   ├── MaisonPage.jsx
│   │   │   ├── Marketplace.jsx
│   │   │   ├── Merci.jsx
│   │   │   ├── Panier.jsx
│   │   │   ├── PaymentResult.jsx
│   │   │   ├── Services.jsx
│   │   │   ├── TunnelHome.jsx
│   │   │   ├── TunnelPage.jsx
│   │   │   └── Vision.jsx
│   │   ├── App.css
│   │   ├── App.js
│   │   ├── index.css
│   │   └── index.js
│   ├── .gitignore
│   ├── components.json
│   ├── craco.config.js
│   ├── jsconfig.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── README.md
│   └── tailwind.config.js
├── zayado-admin/
│   ├── docker-entrypoint.d/
│   │   ├── 05-backend-default.envsh
│   │   └── 10-config.envsh
│   ├── public/
│   │   ├── apple-touch-icon.png
│   │   ├── config.js
│   │   ├── favicon-16x16.png
│   │   ├── favicon-32x32.png
│   │   ├── favicon.ico
│   │   ├── favicon.png
│   │   ├── favicon.svg
│   │   ├── logo-app.png
│   │   └── logo.png
│   ├── src/
│   │   ├── composants/
│   │   │   ├── GlassCard.jsx
│   │   │   ├── IntegrationsSection.jsx
│   │   │   ├── Ok.jsx
│   │   │   ├── RadarAction.jsx
│   │   │   └── RadarSignaux.jsx
│   │   ├── ecrans/
│   │   │   ├── AdminAppLogs.jsx
│   │   │   ├── AdminArticles.jsx
│   │   │   ├── AdminBranchements.jsx
│   │   │   ├── AdminConnexions.jsx
│   │   │   ├── AdminEquipe.jsx
│   │   │   ├── AdminGestion.jsx
│   │   │   ├── AdminMarque.jsx
│   │   │   ├── AdminNewsletters.jsx
│   │   │   ├── AdminPagesPubliques.jsx
│   │   │   ├── AdminPaiements.jsx
│   │   │   ├── AdminPartenaires.tsx
│   │   │   ├── AdminPrix.jsx
│   │   │   ├── AdminRetention.jsx
│   │   │   ├── AdminTemoignages.jsx
│   │   │   ├── AdminTunnels.tsx
│   │   │   ├── blocsCode.ts
│   │   │   ├── CarrouselLoginAdmin.jsx
│   │   │   ├── DeploiementBoutique.jsx
│   │   │   └── VendeurDokan.jsx
│   │   ├── layout/
│   │   │   ├── EcranSession.tsx
│   │   │   ├── MenuAdmin.jsx
│   │   │   └── Notifications.tsx
│   │   ├── lib/
│   │   │   ├── acces.js
│   │   │   ├── api.ts
│   │   │   ├── droits.js
│   │   │   ├── kairosApi.js
│   │   │   ├── lucide-react.tsx
│   │   │   ├── marque.js
│   │   │   ├── part2Api.js
│   │   │   ├── plans.js
│   │   │   ├── themePro.js
│   │   │   ├── translations.js
│   │   │   ├── utils.js
│   │   │   ├── zayadoApi.ts
│   │   │   └── zayadoTypes.ts
│   │   ├── pages/
│   │   │   └── Administration.jsx
│   │   ├── session/
│   │   │   ├── GardeAdmin.tsx
│   │   │   ├── RetourTransfert.tsx
│   │   │   └── session.ts
│   │   ├── styles/
│   │   │   ├── copilote.css
│   │   │   ├── index.css
│   │   │   └── zayado.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .dockerignore
│   ├── .oxlintrc.json
│   ├── CARTE-MIGRATION.txt
│   ├── components.json
│   ├── Dockerfile
│   ├── index.html
│   ├── nginx.conf
│   ├── package.json
│   ├── README.md
│   ├── tsconfig.app.json
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   └── vite.config.ts
├── zayado-entreprise/
│   ├── docker-entrypoint.d/
│   │   ├── 05-backend-default.envsh
│   │   └── 10-config.envsh
│   ├── public/
│   │   ├── apple-touch-icon.png
│   │   ├── config.js
│   │   ├── favicon-16x16.png
│   │   ├── favicon-32x32.png
│   │   ├── favicon.ico
│   │   ├── favicon.png
│   │   ├── favicon.svg
│   │   ├── logo-app.png
│   │   └── logo.png
│   ├── src/
│   │   ├── composants/
│   │   │   ├── agents/
│   │   │   │   ├── AgentParDefaut.jsx
│   │   │   │   ├── MesAgents.jsx
│   │   │   │   └── MissionsAgent.jsx
│   │   │   ├── ideas/
│   │   │   │   ├── CaptureBar.jsx
│   │   │   │   ├── constants.js
│   │   │   │   ├── IdeaDrawer.jsx
│   │   │   │   └── IdeesEquipe.jsx
│   │   │   ├── kairos/
│   │   │   │   ├── AccesGate.jsx
│   │   │   │   ├── AiFallbackBanner.jsx
│   │   │   │   ├── BoutonDernierMessage.jsx
│   │   │   │   ├── CanauxCopilote.jsx
│   │   │   │   ├── ChatAssistant.jsx
│   │   │   │   ├── CollaborateurModal.jsx
│   │   │   │   ├── EnergyCheckin.jsx
│   │   │   │   ├── GlobalChat.jsx
│   │   │   │   ├── GuidedTour.jsx
│   │   │   │   ├── Header.jsx
│   │   │   │   ├── NotifsAppareil.jsx
│   │   │   │   ├── Ok.jsx
│   │   │   │   └── WhatsAppStatut.jsx
│   │   │   ├── ui/
│   │   │   │   ├── button.tsx
│   │   │   │   ├── dialog.tsx
│   │   │   │   ├── dropdown-menu.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   ├── label.tsx
│   │   │   │   ├── sheet.tsx
│   │   │   │   └── tabs.tsx
│   │   │   ├── ui-zy/
│   │   │   │   ├── dialog.jsx
│   │   │   │   ├── dropdown-menu.jsx
│   │   │   │   ├── slider.jsx
│   │   │   │   └── TexteIA.jsx
│   │   │   ├── vision/
│   │   │   │   ├── atomes.tsx
│   │   │   │   ├── EnTete.tsx
│   │   │   │   └── menus.tsx
│   │   │   ├── vues/
│   │   │   │   ├── CalendarView.tsx
│   │   │   │   ├── CardsView.tsx
│   │   │   │   ├── ChronoView.tsx
│   │   │   │   ├── DashboardView.tsx
│   │   │   │   ├── FormView.tsx
│   │   │   │   ├── KanbanView.tsx
│   │   │   │   ├── TableView.tsx
│   │   │   │   └── TimelineView.tsx
│   │   │   ├── Commentaires.tsx
│   │   │   ├── ConfigEditor.tsx
│   │   │   ├── ConnectSource.tsx
│   │   │   ├── RowFields.tsx
│   │   │   ├── StatusPill.tsx
│   │   │   └── ViewRenderer.tsx
│   │   ├── contexte/
│   │   │   └── KairosContext.jsx
│   │   ├── hooks/
│   │   │   └── useChatScroll.js
│   │   ├── i18n/
│   │   │   ├── index.jsx
│   │   │   └── translations.js
│   │   ├── layout/
│   │   │   ├── CoqueEntreprise.jsx
│   │   │   ├── EcranSession.tsx
│   │   │   ├── MenuEntreprise.jsx
│   │   │   ├── menuPro.jsx
│   │   │   └── Notifications.tsx
│   │   ├── lib/
│   │   │   ├── base/
│   │   │   │   ├── api.ts
│   │   │   │   ├── format.ts
│   │   │   │   ├── hooks.ts
│   │   │   │   ├── lucide-react.tsx
│   │   │   │   ├── queryClient.ts
│   │   │   │   ├── recharts.tsx
│   │   │   │   ├── types.ts
│   │   │   │   └── utils.ts
│   │   │   ├── mock/
│   │   │   │   └── data.js
│   │   │   ├── types/
│   │   │   │   ├── plan.ts
│   │   │   │   └── vision.ts
│   │   │   ├── acces.js
│   │   │   ├── actuCache.js
│   │   │   ├── alertes.js
│   │   │   ├── analyseIdee.js
│   │   │   ├── diagnostic.js
│   │   │   ├── droits.js
│   │   │   ├── espace.js
│   │   │   ├── invitationEquipe.js
│   │   │   ├── kairosApi.js
│   │   │   ├── noindex.js
│   │   │   ├── plans.js
│   │   │   ├── push.js
│   │   │   ├── sectionsEntreprise.js
│   │   │   ├── theme.js
│   │   │   ├── themePro.js
│   │   │   ├── utils.js
│   │   │   ├── zayadoApi.ts
│   │   │   └── zayadoTypes.ts
│   │   ├── pages/
│   │   │   ├── entreprise/
│   │   │   │   ├── DemarrageEntreprise.tsx
│   │   │   │   ├── EspaceBases.tsx
│   │   │   │   ├── EspaceKpis.tsx
│   │   │   │   └── EspacePage.tsx
│   │   │   ├── pro/
│   │   │   │   ├── Agents.jsx
│   │   │   │   ├── ChatbotB2B.jsx
│   │   │   │   ├── Ideas.jsx
│   │   │   │   ├── PlanAction.tsx
│   │   │   │   ├── Processus.jsx
│   │   │   │   └── Sources.jsx
│   │   │   ├── Entreprise.jsx
│   │   │   └── EntrepriseRejoindre.jsx
│   │   ├── session/
│   │   │   ├── GardeEntreprise.tsx
│   │   │   ├── RetourTransfert.tsx
│   │   │   └── session.ts
│   │   ├── styles/
│   │   │   ├── copilote.css
│   │   │   ├── index.css
│   │   │   └── zayado.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .dockerignore
│   ├── CARTE-MIGRATION.txt
│   ├── Dockerfile
│   ├── index.html
│   ├── nginx.conf
│   ├── package-lock.json
│   ├── package.json
│   ├── README.md
│   ├── tsconfig.app.json
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   └── vite.config.ts
└── zayado-frontend/
    ├── docker-entrypoint.d/
    │   ├── 05-backend-default.envsh
    │   └── 05-backend-default.sh
    ├── public/
    │   ├── aimants/
    │   │   ├── zayado-aimant-lumiere.pdf
    │   │   ├── zayado-aimant-rituel.pdf
    │   │   └── zayado-aimant-tresorerie.pdf
    │   ├── apercu/
    │   │   ├── app-accueil.png
    │   │   ├── app-acheter.png
    │   │   ├── app-activer.png
    │   │   ├── app-compte.png
    │   │   ├── app-connexion-externe.png
    │   │   ├── app-diagnostic.png
    │   │   ├── app-embed-confidentialite.png
    │   │   ├── app-embed-tarifs.png
    │   │   ├── app-entreprise-rejoindre.png
    │   │   ├── app-legal-cgu.png
    │   │   ├── app-legal-cgv.png
    │   │   ├── app-legal-confidentialite.png
    │   │   ├── app-legal-mentions.png
    │   │   ├── app-login.png
    │   │   ├── app-mon-espace.png
    │   │   ├── app-onboarding.png
    │   │   ├── app-partenaires.png
    │   │   ├── app-pricing.png
    │   │   ├── app-reprise-rdv.png
    │   │   ├── app-reprise.png
    │   │   ├── app-tunnel-fast-track.png
    │   │   ├── app-tunnel-kit.png
    │   │   ├── app-tunnel-merci.png
    │   │   ├── app-tunnel.png
    │   │   ├── index.html
    │   │   ├── shop-accueil.png
    │   │   ├── shop-besoins.png
    │   │   ├── shop-boutique.png
    │   │   ├── shop-box.png
    │   │   ├── shop-cgu.png
    │   │   ├── shop-cgv.png
    │   │   ├── shop-cockpit.png
    │   │   ├── shop-confidentialite.png
    │   │   ├── shop-contact.png
    │   │   ├── shop-journal.png
    │   │   ├── shop-liens.png
    │   │   ├── shop-maison.png
    │   │   ├── shop-mentions.png
    │   │   ├── shop-outils.png
    │   │   ├── shop-panier.png
    │   │   ├── shop-parcours.png
    │   │   ├── shop-recherche.png
    │   │   ├── shop-ressources.png
    │   │   ├── shop-services.png
    │   │   └── shop-vision.png
    │   ├── kits/
    │   │   ├── google/
    │   │   │   ├── Installation-ZayadoRH-Google.xlsx
    │   │   │   └── Installer-ZayadoRH-Google.gs
    │   │   └── microsoft/
    │   │       ├── Install-ZayadoRH.ps1
    │   │       └── Installation-ZayadoRH.xlsx
    │   ├── legal/
    │   │   ├── confidentialite-shopify.html
    │   │   └── confidentialite.html
    │   ├── og/
    │   │   ├── cession.png
    │   │   ├── diagnostic.png
    │   │   └── reprise.png
    │   ├── public/
    │   │   └── entreprise/
    │   │       ├── favicon.svg
    │   │       └── index.html
    │   ├── apple-touch-icon.png
    │   ├── favicon-16x16.png
    │   ├── favicon-32x32.png
    │   ├── favicon.ico
    │   ├── favicon.png
    │   ├── favicon.svg
    │   ├── icon-zayado-192.png
    │   ├── icon-zayado-512.png
    │   ├── icon-zayado-maskable-512.png
    │   ├── icons.svg
    │   ├── logo-app.png
    │   ├── logo.png
    │   ├── logo192.png
    │   ├── logo512.png
    │   ├── manifest.json
    │   ├── notif-badge.png
    │   ├── notif-icon.png
    │   ├── og-zayado.png
    │   ├── presentation-poster.jpg
    │   ├── robots.txt
    │   ├── shopify-espace-vendeur.html
    │   ├── sitemap.xml
    │   └── sw.js
    ├── src/
    │   ├── components/
    │   │   ├── ui/
    │   │   │   ├── badge.tsx
    │   │   │   ├── button.tsx
    │   │   │   ├── calendar.tsx
    │   │   │   ├── card.tsx
    │   │   │   ├── checkbox.tsx
    │   │   │   ├── dialog.tsx
    │   │   │   ├── dropdown-menu.tsx
    │   │   │   ├── input.tsx
    │   │   │   ├── label.tsx
    │   │   │   ├── popover.tsx
    │   │   │   ├── select.tsx
    │   │   │   ├── sheet.tsx
    │   │   │   ├── sonner.tsx
    │   │   │   ├── table.tsx
    │   │   │   ├── tabs.tsx
    │   │   │   └── textarea.tsx
    │   │   ├── views/
    │   │   │   ├── CalendarView.tsx
    │   │   │   ├── CardsView.tsx
    │   │   │   ├── ChronoView.tsx
    │   │   │   ├── DashboardView.tsx
    │   │   │   ├── FormView.tsx
    │   │   │   ├── KanbanView.tsx
    │   │   │   ├── TableView.tsx
    │   │   │   └── TimelineView.tsx
    │   │   ├── vision/
    │   │   │   ├── atomes.tsx
    │   │   │   ├── CarrouselBoard.tsx
    │   │   │   ├── Cercle.tsx
    │   │   │   ├── chrome.tsx
    │   │   │   ├── EnTete.tsx
    │   │   │   ├── graphiques.tsx
    │   │   │   ├── menus.tsx
    │   │   │   └── VerifEntreprise.tsx
    │   │   ├── Commentaires.tsx
    │   │   ├── ConfigEditor.tsx
    │   │   ├── ConnectSource.tsx
    │   │   ├── RowFields.tsx
    │   │   ├── StatusPill.tsx
    │   │   └── ViewRenderer.tsx
    │   ├── lib/
    │   │   ├── api.ts
    │   │   ├── format.ts
    │   │   ├── hooks.ts
    │   │   ├── lucide-react.tsx
    │   │   ├── queryClient.ts
    │   │   ├── recharts.tsx
    │   │   ├── session.ts
    │   │   ├── types.ts
    │   │   └── utils.ts
    │   ├── pages/
    │   │   ├── auth/
    │   │   │   ├── AncienEspace.tsx
    │   │   │   ├── AncienneAdmin.tsx
    │   │   │   └── VersEspace.tsx
    │   │   ├── copilote/
    │   │   │   ├── Pilotage.tsx
    │   │   │   ├── PlanAction.tsx
    │   │   │   ├── Radar.tsx
    │   │   │   └── VisionGlobale.tsx
    │   │   ├── entreprise/
    │   │   │   ├── DemarrageEntreprise.tsx
    │   │   │   ├── EspaceBases.tsx
    │   │   │   ├── EspaceKpis.tsx
    │   │   │   └── EspacePage.tsx
    │   │   ├── tunnel/
    │   │   │   ├── AimantSortie.tsx
    │   │   │   ├── CodeTunnel.tsx
    │   │   │   ├── TunnelPublic.tsx
    │   │   │   ├── TunnelReprise.tsx
    │   │   │   ├── TunnelZayado.tsx
    │   │   │   └── types.ts
    │   │   └── zayado/
    │   │       ├── AdminPartenaires.tsx
    │   │       ├── AdminTunnels.tsx
    │   │       ├── blocsCode.ts
    │   │       ├── TunnelPaiements.tsx
    │   │       ├── TunnelPublication.tsx
    │   │       └── Tunnels.tsx
    │   ├── styles/
    │   │   └── copilote.css
    │   ├── types/
    │   │   ├── pilotage.ts
    │   │   ├── plan.ts
    │   │   ├── radar.ts
    │   │   └── vision.ts
    │   ├── zayado/
    │   │   ├── api.ts
    │   │   ├── droits.ts
    │   │   ├── Shell.tsx
    │   │   ├── types.ts
    │   │   └── ui.tsx
    │   ├── zy/
    │   │   ├── components/
    │   │   │   ├── admin/
    │   │   │   │   ├── AdminAppLogs.jsx
    │   │   │   │   ├── AdminArticles.jsx
    │   │   │   │   ├── AdminBranchements.jsx
    │   │   │   │   ├── AdminConnexions.jsx
    │   │   │   │   ├── AdminEquipe.jsx
    │   │   │   │   ├── AdminGestion.jsx
    │   │   │   │   ├── AdminMarque.jsx
    │   │   │   │   ├── AdminNewsletters.jsx
    │   │   │   │   ├── AdminPagesPubliques.jsx
    │   │   │   │   ├── AdminPrix.jsx
    │   │   │   │   ├── AdminRetention.jsx
    │   │   │   │   ├── AdminTemoignages.jsx
    │   │   │   │   ├── CarrouselLoginAdmin.jsx
    │   │   │   │   └── DeploiementBoutique.jsx
    │   │   │   ├── agents/
    │   │   │   │   ├── AgentParDefaut.jsx
    │   │   │   │   ├── MesAgents.jsx
    │   │   │   │   └── MissionsAgent.jsx
    │   │   │   ├── ideas/
    │   │   │   │   ├── CaptureBar.jsx
    │   │   │   │   ├── constants.js
    │   │   │   │   ├── IdeaDrawer.jsx
    │   │   │   │   └── IdeesEquipe.jsx
    │   │   │   ├── kairos/
    │   │   │   │   ├── AccesGate.jsx
    │   │   │   │   ├── AiFallbackBanner.jsx
    │   │   │   │   ├── AutoPush.jsx
    │   │   │   │   ├── BottomNav.jsx
    │   │   │   │   ├── BoutonDernierMessage.jsx
    │   │   │   │   ├── BreathingSession.jsx
    │   │   │   │   ├── CanauxCopilote.jsx
    │   │   │   │   ├── CarteApplication.jsx
    │   │   │   │   ├── CarteContacts.jsx
    │   │   │   │   ├── ChatAssistant.jsx
    │   │   │   │   ├── ChoixPays.jsx
    │   │   │   │   ├── CollaborateurModal.jsx
    │   │   │   │   ├── EnergyCheckin.jsx
    │   │   │   │   ├── GlassCard.jsx
    │   │   │   │   ├── GlobalChat.jsx
    │   │   │   │   ├── GuidedTour.jsx
    │   │   │   │   ├── Header.jsx
    │   │   │   │   ├── InstallBanner.jsx
    │   │   │   │   ├── IntegrationsSection.jsx
    │   │   │   │   ├── LanguageSwitcher.jsx
    │   │   │   │   ├── NotifsAppareil.jsx
    │   │   │   │   ├── Ok.jsx
    │   │   │   │   ├── PoulsQonto.jsx
    │   │   │   │   ├── RadarAction.jsx
    │   │   │   │   ├── RadarSignaux.jsx
    │   │   │   │   ├── SensEquilibre.jsx
    │   │   │   │   ├── Sidebar.jsx
    │   │   │   │   ├── TheSustainInfo.jsx
    │   │   │   │   └── WhatsAppStatut.jsx
    │   │   │   ├── legal/
    │   │   │   │   └── ConfidentialiteContenu.jsx
    │   │   │   ├── marketing/
    │   │   │   │   └── MarketingLayout.jsx
    │   │   │   ├── mindset/
    │   │   │   │   ├── Exercice.jsx
    │   │   │   │   ├── MindsetAujourdhui.jsx
    │   │   │   │   ├── MindsetCarnet.jsx
    │   │   │   │   └── MindsetParcours.jsx
    │   │   │   ├── pricing/
    │   │   │   │   ├── Economies.jsx
    │   │   │   │   └── GrilleTarifs.jsx
    │   │   │   ├── pro/
    │   │   │   │   ├── PhotosProduit.jsx
    │   │   │   │   └── SideMenuPro.jsx
    │   │   │   ├── reprise/
    │   │   │   │   ├── rdvreprise
    │   │   │   │   └── SimulationReprise.jsx
    │   │   │   ├── ui/
    │   │   │   │   ├── accordion.jsx
    │   │   │   │   ├── alert-dialog.jsx
    │   │   │   │   ├── alert.jsx
    │   │   │   │   ├── aspect-ratio.jsx
    │   │   │   │   ├── avatar.jsx
    │   │   │   │   ├── badge.jsx
    │   │   │   │   ├── breadcrumb.jsx
    │   │   │   │   ├── button.jsx
    │   │   │   │   ├── calendar.jsx
    │   │   │   │   ├── card.jsx
    │   │   │   │   ├── carousel.jsx
    │   │   │   │   ├── checkbox.jsx
    │   │   │   │   ├── collapsible.jsx
    │   │   │   │   ├── command.jsx
    │   │   │   │   ├── context-menu.jsx
    │   │   │   │   ├── dialog.jsx
    │   │   │   │   ├── drawer.jsx
    │   │   │   │   ├── dropdown-menu.jsx
    │   │   │   │   ├── form.jsx
    │   │   │   │   ├── hover-card.jsx
    │   │   │   │   ├── input-otp.jsx
    │   │   │   │   ├── input.jsx
    │   │   │   │   ├── label.jsx
    │   │   │   │   ├── menubar.jsx
    │   │   │   │   ├── navigation-menu.jsx
    │   │   │   │   ├── pagination.jsx
    │   │   │   │   ├── popover.jsx
    │   │   │   │   ├── progress.jsx
    │   │   │   │   ├── radio-group.jsx
    │   │   │   │   ├── resizable.jsx
    │   │   │   │   ├── scroll-area.jsx
    │   │   │   │   ├── select.jsx
    │   │   │   │   ├── separator.jsx
    │   │   │   │   ├── sheet.jsx
    │   │   │   │   ├── skeleton.jsx
    │   │   │   │   ├── slider.jsx
    │   │   │   │   ├── sonner.jsx
    │   │   │   │   ├── switch.jsx
    │   │   │   │   ├── table.jsx
    │   │   │   │   ├── tabs.jsx
    │   │   │   │   ├── textarea.jsx
    │   │   │   │   ├── TexteIA.jsx
    │   │   │   │   ├── toast.jsx
    │   │   │   │   ├── toaster.jsx
    │   │   │   │   ├── toggle-group.jsx
    │   │   │   │   ├── toggle.jsx
    │   │   │   │   └── tooltip.jsx
    │   │   │   ├── vendeur/
    │   │   │   │   └── VendeurDokan.jsx
    │   │   │   └── vision/
    │   │   │       ├── AiImageRow.jsx
    │   │   │       ├── AnalyserProjet.jsx
    │   │   │       ├── BoardListe.jsx
    │   │   │       ├── BoardSwitcher.jsx
    │   │   │       ├── CardStyleMenu.jsx
    │   │   │       ├── CardToolbar.jsx
    │   │   │       ├── cockpitTemplate.js
    │   │   │       ├── ElanMur.jsx
    │   │   │       ├── ElanPanneau.jsx
    │   │   │       ├── IdeesPanel.jsx
    │   │   │       ├── sf.css
    │   │   │       ├── SfCards.jsx
    │   │   │       ├── VisionCanvas.jsx
    │   │   │       └── VoiceCapture.jsx
    │   │   ├── constants/
    │   │   │   └── testIds/
    │   │   │       ├── auth.js
    │   │   │       ├── home.js
    │   │   │       └── index.js
    │   │   ├── context/
    │   │   │   └── KairosContext.jsx
    │   │   ├── features/
    │   │   │   ├── auth/
    │   │   │   │   └── communAuth.jsx
    │   │   │   └── thesustain/
    │   │   │       ├── MaFoiApp.jsx
    │   │   │       ├── MaFoiHub.jsx
    │   │   │       ├── MemoireAide.jsx
    │   │   │       ├── memoireLogic.js
    │   │   │       ├── memoireLogic.test.js
    │   │   │       ├── MemoirePage.jsx
    │   │   │       ├── memoireStore.js
    │   │   │       ├── store.js
    │   │   │       └── thesustainData.js
    │   │   ├── hooks/
    │   │   │   ├── use-toast.js
    │   │   │   └── useChatScroll.js
    │   │   ├── i18n/
    │   │   │   ├── index.jsx
    │   │   │   └── translations.js
    │   │   ├── lib/
    │   │   │   ├── acces.js
    │   │   │   ├── actuCache.js
    │   │   │   ├── alertes.js
    │   │   │   ├── ambiance.js
    │   │   │   ├── analyseIdee.js
    │   │   │   ├── bilanPdf.js
    │   │   │   ├── carteMentale.js
    │   │   │   ├── charge.js
    │   │   │   ├── checkout.js
    │   │   │   ├── diagnostic.js
    │   │   │   ├── droits.js
    │   │   │   ├── droits.test.js
    │   │   │   ├── espace.js
    │   │   │   ├── installPwa.js
    │   │   │   ├── invitationEquipe.js
    │   │   │   ├── kairosApi.js
    │   │   │   ├── marches.js
    │   │   │   ├── marque.js
    │   │   │   ├── noindex.js
    │   │   │   ├── part2Api.js
    │   │   │   ├── plans.js
    │   │   │   ├── push.js
    │   │   │   ├── sectionsEntreprise.js
    │   │   │   ├── texteSimple.js
    │   │   │   ├── theme.js
    │   │   │   ├── themePro.js
    │   │   │   ├── useSeo.js
    │   │   │   └── utils.js
    │   │   ├── mock/
    │   │   │   └── data.js
    │   │   ├── pages/
    │   │   │   ├── Achat.jsx
    │   │   │   ├── Activer.jsx
    │   │   │   ├── Admin.jsx
    │   │   │   ├── Agents.jsx
    │   │   │   ├── BienEtre.jsx
    │   │   │   ├── ChatbotB2B.jsx
    │   │   │   ├── Collaborateur.jsx
    │   │   │   ├── Confidentialite.jsx
    │   │   │   ├── ConfidentialiteEmbed.jsx
    │   │   │   ├── ConnexionExterne.jsx
    │   │   │   ├── Debloquer.jsx
    │   │   │   ├── Diagnostic.jsx
    │   │   │   ├── Elan.jsx
    │   │   │   ├── Entreprise.jsx
    │   │   │   ├── EntrepriseRejoindre.jsx
    │   │   │   ├── ExerciceEmbed.jsx
    │   │   │   ├── Ideas.jsx
    │   │   │   ├── Inscription.jsx
    │   │   │   ├── Legal.jsx
    │   │   │   ├── LiaisonCompte.jsx
    │   │   │   ├── Login.jsx
    │   │   │   ├── MaFoi.jsx
    │   │   │   ├── Marketplace.jsx
    │   │   │   ├── MonCompte.jsx
    │   │   │   ├── Onboarding.jsx
    │   │   │   ├── Parametres.jsx
    │   │   │   ├── Partager.jsx
    │   │   │   ├── PartenariatTheSustain.jsx
    │   │   │   ├── Pricing.jsx
    │   │   │   ├── PricingSuccess.jsx
    │   │   │   ├── Processus.jsx
    │   │   │   ├── Programmes.jsx
    │   │   │   ├── PublicVision.jsx
    │   │   │   ├── Sources.jsx
    │   │   │   ├── TarifsEmbed.jsx
    │   │   │   ├── TemoignagePublic.jsx
    │   │   │   ├── TestezProjet.jsx
    │   │   │   ├── TestezProjetPublic.jsx
    │   │   │   ├── VisionBoard.jsx
    │   │   │   └── WeeklyReview.jsx
    │   │   └── zayado.css
    │   ├── App.tsx
    │   ├── index.css
    │   └── main.tsx
    ├── .dockerignore
    ├── .gitignore
    ├── .oxlintrc.json
    ├── components.json
    ├── Dockerfile
    ├── index.html
    ├── nginx.conf
    ├── package.json
    ├── tsconfig.app.json
    ├── tsconfig.json
    ├── tsconfig.node.json
    └── vite.config.ts
```

</details>

<details>
<summary><code>infrastructure_securite/</code> — 14 fichiers</summary>

```text
infrastructure_securite/   ＊
├── ci/
│   ├── demarrage.sh
│   ├── verifier_images.sh
│   └── verifier_local.sh
├── deploiement/
│   └── deployer.sh
├── docker/
│   ├── .env   ⊘
│   ├── .env.example
│   ├── .env.production.example
│   ├── Caddyfile
│   ├── compose.dev.yml
│   ├── compose.dump-local.yml
│   ├── compose.prod.yml
│   └── demarrer-local.ps1
└── securite/
    ├── diagnostic_fernet.py
    └── generer_cles_vapid.py
```

</details>

<details>
<summary><code>memory/</code> — 3 fichiers</summary>

```text
memory/   ✔
├── .gitkeep
├── PRD.md
└── SPEC.md
```

</details>

<details>
<summary><code>outils_dev/</code> — 4 fichiers</summary>

```text
outils_dev/
├── .transfert/   ⊘
├── couplage.py   ✔
├── routes_snapshot.py   ✔
├── snap_diag.py   ✔
└── verifier_frontends.mjs   ＊
```

</details>

<details>
<summary><code>plan/</code> — 1 fichier</summary>

```text
plan/   ✔
└── plan.md
```

</details>

<details>
<summary><code>services_externes/</code> — 13 fichiers</summary>

```text
services_externes/   ＊
├── paiement/
│   ├── __init__.py
│   ├── chiffrement.py
│   ├── contrat.py
│   ├── gestionnaire.py
│   ├── identifiants.py
│   ├── mollie.py
│   └── stripe.py
└── whatsapp/
    └── service/
        ├── .gitignore
        ├── Dockerfile
        ├── eslint.config.mjs
        ├── package.json
        ├── README.md
        └── server.js
```

</details>

<details>
<summary><code>services_partages/</code> — 7 fichiers</summary>

```text
services_partages/   ＊
└── socle/
    ├── __init__.py
    ├── bac_a_sable.py
    ├── config.py
    ├── contexte.py
    ├── db.py
    ├── stockage.py
    └── temps.py
```

</details>

<details>
<summary><code>test_reports/</code> — 15 fichiers</summary>

```text
test_reports/   ✔
├── pytest/
│   ├── .gitkeep
│   ├── leads_aimants.xml
│   └── tunnel_iter3.xml
├── .gitkeep
├── iteration_1.json
├── iteration_10.json
├── iteration_11.json
├── iteration_2.json
├── iteration_3.json
├── iteration_4.json
├── iteration_5.json
├── iteration_6.json
├── iteration_7.json
├── iteration_8.json
└── iteration_9.json
```

</details>

<details>
<summary><code>tests/</code> — 14 fichiers</summary>

```text
tests/
├── e2e/   ✔
│   └── .gitkeep
├── fixtures/   ✔
│   ├── releves/
│   │   ├── credit-agricole.csv
│   │   ├── FEC-exemple-6-mois.txt
│   │   ├── invalide.csv
│   │   └── qonto.csv
│   └── helpers.ts
├── reference/   ＊
│   ├── integrations.json
│   ├── inventaire.py
│   ├── modules.json
│   ├── routes.json
│   └── tables.json
├── __init__.py   ✔
├── package.json   ✔
└── playwright.config.ts   ✔
```

</details>


### 1.3 Rôle des dossiers

| Dossier | Rôle | Statut |
|---|---|---|
| `frontend/zayado-frontend/` | Application principale VisionAct / Zayado (React + Vite, servie par nginx) : `app.<domaine>` | en place, déployée (ancienne arborescence) |
| `frontend/zayado-admin/` | Console d'administration séparée : `admin.<domaine>` | développée et testée en local, **non déployée** |
| `frontend/zayado-entreprise/` | « Ton entreprise » + fonctionnalités Pro version entreprise : `entreprise.<domaine>` | développée et testée en local, **non déployée** |
| `frontend/zayado-marketplace/` | Vitrine marketplace (template Martfury, Next.js) : catalogue, boutiques, compte, panier, commande et paiement multi-vendeurs, suivi : `marketplace.<domaine>` | développée et testée en local (56 vérifications bout en bout), **non déployée** |
| `frontend/paquets/` | `@zayado/noyau-api` et `@zayado/noyau-session` : code commun sans interface (appels API, transfert de session) | en place |
| `frontend/shopify/` | Thème, produits et scripts de la boutique Shopify (vitrine `zayado.net`) | en place (hébergée par Shopify, hors de cette pile) |
| `frontend/vitrine-entreprise/` | Ancienne vitrine (Create React App + craco) | non déployée (aucun service ne la référence) |
| `backend/zayado-backend/` | API FastAPI (monolithe modulaire) : `server.py`, 60 modules métier, 11 routeurs, `tests/` | en place |
| `services_partages/socle/` | Socle importé par tous les modules : configuration, base, contexte de requête, temps, stockage, bac à sable | en place |
| `services_externes/paiement/` | Fournisseurs de paiement Mollie / Stripe derrière un contrat commun | développé et testé en local, **non déployé** |
| `services_externes/whatsapp/service/` | Service Node indépendant (whatsapp-web.js + Chromium) | en place (déployé sous l'ancien chemin `WhatsApp-service/`) |
| `bases_de_donnees/` | Migrations (`migrer.py`), sauvegardes/restauration, schémas de référence, outils, seeds | en place |
| `infrastructure_securite/` | Docker Compose (dev, prod), Caddy, scripts CI, déploiement VPS, outils de sécurité | en place ; production VPS **préparée, non exécutée** |
| `tests/` | Inventaire de référence (routes, tables, modules, variables), configuration Playwright | en place ; `tests/e2e/` **vide** |
| `outils_dev/` | Outils d'analyse (couplage, routes) et vérificateur de séparation des frontends | en place |
| `docs/` | Documentation technique détaillée | en place |
| `archives/` | Fichiers retirés, avec leur justification (`LISEZMOI.md`) | archives |
| `.railway/railway.ts` | Infrastructure as Code Railway de la nouvelle arborescence | préparé, **non appliqué** |
| `.github/workflows/validation.yml` | Intégration continue | prêt, jamais exécuté (non commité) |
| `memory/`, `plan/`, `test_reports/`, `.emergent/` | Spécifications et rapports hérités de l'environnement de développement Emergent | historique |
| `Claude outputs/`, `p4.png` | Captures et notes produites pendant les sessions de travail | sans rôle dans l'application (voir §10) |

---

## 2. Technologies, frameworks et dépendances

Versions lues dans les fichiers du dossier. **Exacte** = version figée (`==` ou sans préfixe) ;
**plage** = contrainte (`^`, `>=`) ; **image** = tag d'image Docker.

| Technologie | Rôle dans le projet | Version configurée | Source de vérification |
|---|---|---|---|
| Python | Langage du backend et des outils de base de données | 3.11 (image) | `backend/zayado-backend/Dockerfile` (`python:3.11-slim`), `validation.yml` |
| FastAPI | Framework de l'API | 0.110.1 (exacte) | `backend/zayado-backend/requirements.txt` |
| Starlette | Socle ASGI de FastAPI (middlewares, CORS) | 0.37.2 (exacte) | `requirements.txt` |
| Uvicorn | Serveur ASGI de l'API | 0.25.0 (exacte) | `requirements.txt`, `demarrer.py` |
| Pydantic | Validation des entrées / sorties | 2.13.5 (exacte) | `requirements.txt` |
| SQLAlchemy (async) | ORM | 2.0.54 (exacte) | `requirements.txt` |
| aiomysql / PyMySQL | Pilotes MariaDB / MySQL | 0.2.0 / 1.1.1 (exactes) | `requirements.txt` |
| aiosqlite | Base SQLite des tests et du repli local | 0.22.1 (exacte) | `requirements.txt`, `tests/conftest.py` |
| MariaDB | Base de données (dev, sauvegardes, CI) | 11.8 (image) | `compose.dev.yml`, `bases_de_donnees/sauvegardes/Dockerfile` |
| MySQL (Railway) | Base prévue par l'IaC Railway | non précisée | `.railway/railway.ts` (`mysql("MySQL")`) |
| Redis | Cache prévu (profil `cache`) — **aucun code ne l'utilise** | 7-alpine (image) | `compose.dev.yml`, `compose.prod.yml`, `railway.ts` |
| PyJWT / bcrypt | Jetons de session (HS256, 30 jours) / mots de passe | 2.14.0 / 4.1.3 (exactes) | `requirements.txt`, `server.py` |
| cryptography (Fernet) | Chiffrement des secrets en base (`FERNET_KEY`) | 50.0.1 (exacte) | `requirements.txt` |
| httpx / requests | Appels HTTP sortants | 0.28.1 / 2.34.2 (exactes) | `requirements.txt` |
| openai | Client compatible OpenAI (Mammouth AI) | 1.99.9 (exacte) | `requirements.txt`, `llm_mammouth.py` |
| emergentintegrations | Intégrations Emergent (index privé `--extra-index-url`) | 0.2.0 (exacte) | `requirements.txt`, Dockerfile |
| stripe | Présent dans les dépendances ; **le code appelle l'API Stripe en HTTP direct** (httpx) | 14.4.1 (exacte) | `requirements.txt`, `services_externes/paiement/stripe.py` |
| boto3 | Copie des sauvegardes vers un stockage S3 | 1.43.98 (exacte) ; `python3-boto3` (paquet Debian) dans l'image de sauvegarde | `requirements.txt`, `sauvegardes/Dockerfile` |
| pywebpush | Notifications Web Push (VAPID) | 2.0.3 (exacte) | `requirements.txt` |
| pandas / openpyxl | Imports FEC / CSV / Excel, exports Excel | 3.0.6 / 3.1.5 (exactes) | `requirements.txt` |
| pytest / pytest-xdist | Tests backend (2 processus, `-n 2 --dist loadscope`) | 9.1.1 / 3.8.0 (exactes) | `requirements.txt`, `pytest.ini` |
| Node.js | Build des frontends, service WhatsApp | 20 (image `node:20-bookworm-slim`) ; WhatsApp : `>=18` (plage) | Dockerfiles, `services_externes/whatsapp/service/package.json` |
| React / React DOM | Interfaces (3 applications) | 19.2.8 (exacte) | `package.json` des 3 frontends |
| React Router | Routage des interfaces | 7.18.4 (exacte) | `package.json` |
| TypeScript | Typage des interfaces | 7.0.2 (exacte) | `package.json` |
| Vite / @vitejs/plugin-react | Build des interfaces | 8.1.5 / 6.0.4 (exactes) | `package.json` |
| Tailwind CSS | Styles | 4.3.3 (exacte) | `package.json` |
| TanStack Query | Cache des appels API côté interface | 5.101.4 (exacte) | `package.json` |
| framer-motion | Animations | 12.43.0 (exacte, `zayado-entreprise`) ; présent dans `zayado-frontend` | `package.json` |
| Radix UI, sonner, lucide-react, recharts | Composants, notifications, icônes, graphiques | 1.1.11 (dialog), 2.0.7, 1.27.0, 3.10.1 (exactes) | `package.json` |
| Vitest | Tests des interfaces et des paquets communs | 4.1.11 (exacte) | `package.json` |
| oxlint | Lint des interfaces | 1.76.0 (exacte) | `package.json` |
| Yarn / npm | Gestionnaires de paquets : Yarn pour `zayado-frontend`, npm (`--legacy-peer-deps`) pour admin / entreprise | version non figée ; **aucun fichier de verrouillage** dans ces 3 dossiers | Dockerfiles, `validation.yml` |
| nginx | Serveur des interfaces + proxy `/api` | 1.27-alpine (image) | Dockerfiles des frontends, `nginx.conf` |
| whatsapp-web.js / Express / axios / qrcode | Service WhatsApp | 1.34.7 (exacte) / ^5.1.0 / ^1.11.0 / ^1.5.4 (plages) | `services_externes/whatsapp/service/package.json` |
| Chromium | Navigateur piloté par whatsapp-web.js | paquet Debian (non figé) | `services_externes/whatsapp/service/Dockerfile` |
| Playwright | Tests de bout en bout (configuration seule, aucun test) | 1.62.0 (exacte) | `tests/package.json`, `tests/playwright.config.ts` |
| Docker / Docker Compose | Exécution locale et serveur | non figée | `infrastructure_securite/docker/*.yml` |
| Caddy | Reverse proxy HTTPS du déploiement VPS | 2-alpine (image) | `compose.prod.yml`, `Caddyfile` |
| Mailpit | Capture des e-mails en développement | v1.21 (image) | `compose.dev.yml` |
| Railway IaC (`railway/iac`) | Description de l'infrastructure Railway | non figée (aucun `package.json` ne l'installe) | `.railway/railway.ts` |
| GitHub Actions + gitleaks | Intégration continue, recherche de secrets | `actions/*@v4/@v5`, Python 3.11, Node 20 | `.github/workflows/validation.yml` |

---

## 3. Architecture effective de l'application

### 3.1 Modèle général

**Monolithe modulaire** (décision documentée dans `docs/architecture/ADR-001-modular-monolith.md`) :

- **une seule API Python** (`backend/zayado-backend/server.py`) qui installe 60 modules métier dans l'ordre du
  registre `modules_registre.py`, plus 11 routeurs `routers/*.py` (préfixe `/api/copilote` et routes publiques
  des tunnels) et le routeur HeyGen ;
- chaque module appartient à un **contexte métier** (14 contextes : identité et accès, offres et facturation,
  pilotage personnel, organisation entreprise, marketplace, acquisition, notifications, intégrations…), et
  `tests/test_architecture.py` interdit toute nouvelle dépendance entre contextes ;
- **la même image** sert deux rôles, choisis par variables d'environnement : **api** (`RUN_CRONS=0`,
  `RAPPELS_ABONNEMENT=0`, `VISION_WEEKLY_EMAIL=0`) et **worker** (tâches de fond : relances, actualité du matin,
  rappels, journal, missions d'agents, rappels d'abonnement) ;
- **trois interfaces web statiques** (React + Vite) servies par nginx, qui relaient `/api` vers l'API
  privée : les navigateurs ne parlent qu'à leur propre domaine ;
- un **service WhatsApp** Node indépendant, joint par l'API sur le réseau privé ;
- une **base MariaDB / MySQL** unique (119 tables d'après l'inventaire de référence).

Inventaire de référence (`tests/reference/`, vérifié par `python tests/reference/inventaire.py --verifier`) :
**696 routes HTTP, 119 tables, 65 modules métier**, 164 variables d'environnement lues par le
backend, 7 par le frontend principal, 8 par le service WhatsApp.

### 3.2 Diagramme (architecture constatée dans les fichiers)

```mermaid
flowchart LR
  U["Navigateur / PWA<br/>(entrepreneur, admin, salarié)"]
  T["Onglet Microsoft Teams"]
  SH["Boutique Shopify<br/>(vitrine, hors pile)"]

  subgraph Interfaces["Interfaces web (nginx 1.27, fichiers statiques)"]
    FA["zayado-frontend<br/>app.(domaine)"]
    FB["zayado-admin<br/>admin.(domaine)<br/>(non déployée)"]
    FC["zayado-entreprise<br/>entreprise.(domaine)<br/>(non déployée)"]
  end

  subgraph Prive["Réseau privé"]
    API["zayado-api<br/>FastAPI · RUN_CRONS=0"]
    WK["zayado-worker<br/>même image · RUN_CRONS=1"]
    WA["whatsapp<br/>Node + Chromium<br/>volume /data"]
    DB[("MariaDB / MySQL<br/>119 tables")]
    BK["sauvegardes<br/>mariadb-dump → disque / S3"]
  end

  EXT["Services externes<br/>Mollie · Stripe · Brevo · Mammouth AI · Emergent<br/>Shopify · Google · Microsoft Graph · Telegram<br/>Apollo · DataForSEO · HeyGen · Trello · HubSpot"]

  U -->|HTTPS| FA & FB & FC
  T -->|iframe| FA & FC
  FA & FB & FC -->|"/api (proxy nginx)"| API
  API --> DB
  WK --> DB
  API -->|"HTTP privé :3000"| WA
  WA -->|"HTTP privé"| API
  API & WK --> EXT
  EXT -->|"webhooks via app.(domaine)/api/…"| FA
  BK --> DB
  SH -->|"liens, iframes /embed"| FA
```

### 3.3 Composants

| Composant | Point d'entrée | Démarrage |
|---|---|---|
| API | `backend/zayado-backend/demarrer.py` → `uvicorn server:app` | un seul socket IPv4 + IPv6 sur `$PORT` (8001 par défaut) |
| Worker | même image, `RUN_CRONS=1` | identique à l'API ; ses boucles de fond démarrent sur l'événement `startup` |
| Migrations | `python -m bases_de_donnees.migrer` (depuis la racine, `PYTHONPATH` racine + backend) | une fois avant le trafic : `create_all`, réparation idempotente du schéma, ajout des colonnes récentes, vérification des tables |
| Frontend principal | `frontend/zayado-frontend/src/main.tsx` → `App.tsx` | build `tsc -b && vite build`, servi par nginx (`nginx.conf`, modèle `envsubst` : `PORT`, `BACKEND_URL`, `NGINX_RESOLVER`) |
| Admin / Entreprise | `frontend/zayado-admin/src/main.tsx`, `frontend/zayado-entreprise/src/main.tsx` | idem + `config.js` écrit au démarrage par `docker-entrypoint.d/10-config.envsh` (`URL_ESPACE_APP`) |
| WhatsApp | `services_externes/whatsapp/service/server.js` | `node server.js` (port 3000, session sur `/data/.wwebjs_auth`) |
| Sauvegardes | `python3 -m bases_de_donnees.sauvegardes.sauvegarde planifier` | boucle quotidienne (`HEURE_SAUVEGARDE`, UTC) |

### 3.4 Communication et flux de données

- **Navigateur → interface → API** : chaque interface appelle `/api/...` sur son propre domaine ; nginx relaie
  vers `BACKEND_URL` (adresse privée de l'API), résolue à chaque requête (`resolver`), délai de lecture 90 s.
- **Flux en continu** : le chat du Copilote et deux autres routes répondent en `text/event-stream` (SSE) ; aucun
  WebSocket entrant n'est exposé par l'application (le paquet `websockets` est une dépendance, sans route WebSocket).
- **API ↔ WhatsApp** : `WA_SERVICE_URL` (API → service) et `BACKEND_URL` (service → API), secret partagé
  `WA_SERVICE_SECRET`.
- **Webhooks entrants** (tous sous `/api/` du domaine de l'application) : Mollie (`/api/mollie/webhook`,
  `/api/public/t-paiement/webhook`), Stripe (`/api/stripe/webhook`), Shopify (`/api/webhooks/shopify…`), Brevo
  (`/api/webhooks/newsletters/inbound-brevo`, `/api/webhooks/emails-ia…`), Telegram
  (`/api/webhooks/telegram-zayado`).
- **Fichiers téléversés** : stockage objet Emergent en production (`STOCKAGE_FICHIERS` absent), disque local
  (`STOCKAGE_FICHIERS=local`, volume) en développement — `services_partages/socle/stockage.py`.
- **Développement** : le bac à sable (`services_partages/socle/bac_a_sable.py`, `ENV=dev`) intercepte Brevo,
  Telegram et le push ; les e-mails arrivent dans Mailpit.

### 3.5 Authentification et sécurité (constatées dans le code)

| Mécanisme | Où | Détail |
|---|---|---|
| Session | `server.py` | jeton JWT HS256 signé par `JWT_SECRET`, valable 30 jours, stocké par le navigateur (`kairos_access_token`) ; **l'API refuse de démarrer sans `JWT_SECRET`** hors `ENV=dev/local` |
| Contrôle des requêtes | `server.py` (`_AuthMiddleware`) | jeton vérifié à chaque requête ; routes publiques listées explicitement ; `REQUIRE_AUTH` |
| Mots de passe | `server.py` | bcrypt ; limitation des tentatives de connexion (5 échecs / 15 min) |
| Connexion | `server.py`, `sso_ext.py` | e-mail + mot de passe, lien magique (`/api/connexion/lien`), Google, Microsoft, TheSustain (OIDC, si configuré) ; Zayado fournisseur d'identité pour des applications séparées (`ZAYADO_SSO_CLIENTS`) |
| Rôles | `server.py` (`exiger_role`) | `client`, `vendeur`, `admin` ; rôle relu en base pour les routes protégées |
| Comptes | `comptes_admin_ext.py` | suspension, réactivation, suppression |
| Multi-domaines | `sessions_domaines_ext.py` | code à usage unique (60 s, empreinte SHA-256, lié au compte et à l'origine) transmis dans le fragment d'URL ; déconnexion globale par version de session |
| Espaces | `espace_pro_ext.py` | Perso / Pro : l'identifiant de travail devient celui de l'organisation sur les préfixes Pro |
| Secrets en base | `server.py`, `services_externes/paiement/chiffrement.py` | Fernet (`FERNET_KEY`) ; chiffrement **strict** (sans repli en clair) pour les clés de paiement |
| Paiements | `commerce_ext.py`, `services_externes/paiement/` | Mollie : paiement relu chez Mollie ; Stripe : signature `Stripe-Signature` vérifiée ; montant contrôlé |
| En-têtes | `nginx.conf` des interfaces | `frame-ancestors` : Teams / Microsoft 365 pour app et entreprise, `'none'` pour admin |
| CORS | `server.py` | `CORS_ORIGINS` (défaut `http://localhost:3000`) |
| Journal admin | `admin_plus_ext.py` | écritures `/api/admin/*` tracées, secrets filtrés à tous les niveaux |
| CI | `validation.yml`, `ci/verifier_images.sh` | gitleaks, aucun `.env` ni secret dans les images |

---

## 4. Modules et responsabilités

### 4.1 Modules métier du backend (`backend/zayado-backend/`, ordre du registre)

« Dépendances » = variables d'environnement lues par le fichier (services externes et réglages) ;
« Interactions » = préfixes des routes HTTP exposées (inventaire de référence) et nombre de routes.

| Module | Emplacement | Responsabilité | Dépendances | Interactions |
|---|---|---|---|---|
| `part2_ext` | `backend/zayado-backend/part2_ext.py` — contexte *marketplace* | Zayado — Partie 2 : extensions branchées sur server.py sans le réécrire. | `ADMIN_EMAILS`, `EMERGENT_IMAGE_MODEL`, `IMAGE_API_KEY`, `IMAGE_BASE_URL`, `IMAGE_DAILY_LIMIT`, `IMAGE_DAILY_LIMIT_REVEUR`, `IMAGE_MODEL`, `MAMMOTH_API_KEY`, `MAMMOTH_BASE_URL`, `MAMMOTH_IMAGE_MODEL`, `MAMMOUTH_API_KEY`, `OPENAI_API_KEY`, `PUBLIC_FRONTEND_URL`, `REQUIRE_AUTH`, `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_API_VERSION`, `SHOPIFY_PRODUCT_STATUS`, `SHOPIFY_PUBLICATION_ID`, `SHOPIFY_SHOP_DOMAIN`, `ZAYADO_PRODUCT_URL_BASE` | 20 route(s) : `/api/vendeur`, `/api/connections`, `/api/vision`, `/api/admin/commerce`, `/api/cockpit` |
| `commerce_ext` | `backend/zayado-backend/commerce_ext.py` — contexte *offres_facturation* | Commerce Zayado : commandes, paiements (Mollie ou Stripe, via services_externes.paiement) et accès privés. | `ESSAI_ACTIF`, `ESSAI_JOURS`, `ESSAI_PLAN`, `ESSAI_PLANS`, `ESSAI_PRIX`, `ESSAI_REVEUR_JOURS`, `FONDATEUR_ACTIF`, `FONDATEUR_FIN`, `FONDATEUR_PLACES`, `PUBLIC_FRONTEND_URL`, `RAPPELS_ABONNEMENT`, `THESUSTAIN_REMISE_PCT`, `ZAYADO_SERVICE_OFFERS` | 26 route(s) : `/api/admin/commerce`, `/api/commerce`, `/api/abonnement`, `/api/equipe`, `/api/checkout`, `/api/essai-reveur` |
| `paiements_ext` | `backend/zayado-backend/paiements_ext.py` — contexte *offres_facturation* | Admin › Paramètres › Configuration des paiements (Mollie, Stripe). | — | 5 route(s) : `/api/admin/paiements` |
| `tunnel_zayado_ext` | `backend/zayado-backend/tunnel_zayado_ext.py` — contexte *acquisition_marketing* | Tunnel Zayado — capture → merci + tripwire (Kit Diagnostic Flash) → upsell Fast-Track en un clic → confirmation. | `ESSAI_JOURS`, `PUBLIC_FRONTEND_URL`, `REPRISE_GUIDE_URL`, `TUNNEL_RDV_URL` | 12 route(s) : `/api/tunnel-zayado`, `/api/admin/tunnel-zayado` |
| `shopify_ext` | `backend/zayado-backend/shopify_ext.py` — contexte *marketplace* | Zayado — Shopify × vendeurs : commandes par boutique, suivi de statut. | `PUBLIC_FRONTEND_URL`, `RAILWAY_PUBLIC_DOMAIN`, `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_API_SECRET`, `SHOPIFY_API_VERSION`, `SHOPIFY_SHOP_DOMAIN`, `SHOPIFY_WEBHOOK_BASE_URL`, `SHOPIFY_WEBHOOK_SECRET` | 11 route(s) : `/api/admin/shopify`, `/api/shopify`, `/api/vendeur`, `/api/webhooks/shopify` |
| `vendeur_dokan_ext` | `backend/zayado-backend/vendeur_dokan_ext.py` — contexte *marketplace* | Espace vendeur façon Dokan : tableau de bord, commission, suivi de commande, actions produit (dupliquer, pause, stock bas), IBAN chiffré, reversements validés par l'admin (pas de virement automatique : l'admin vire puis  | — | 16 route(s) : `/api/vendeur`, `/api/admin/vendeurs` |
| `vision_plus` | `backend/zayado-backend/vision_plus.py` — contexte *pilotage_perso* | Vision+ — extensions du Vision Board branchées sur server.py sans le réécrire. | `FRONTEND_PUBLIC_URL`, `PUBLIC_FRONTEND_URL`, `VISION_WEEKLY_EMAIL` | 19 route(s) : `/api/vision`, `/api/public/vision`, `/api/victoires` |
| `apollo_ext` | `backend/zayado-backend/apollo_ext.py` — contexte *radar* | Apollo.io → Radar : de vrais prospects chaque jour (compte Apollo de Zayado). | `APOLLO_API_KEY`, `APOLLO_BASE_URL`, `APOLLO_QUOTA_ESSAI`, `APOLLO_QUOTA_INTERNE` | 2 route(s) : `/api/radar` |
| `radar_signaux` | `backend/zayado-backend/radar_signaux.py` — contexte *radar* | Radar « signaux » — ce qui se passe VRAIMENT autour de l'entrepreneur. | `APOLLO_API_KEY`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, `DVF_API_URL`, `GEO_API_URL`, `MAMMOTH_API_KEY`, `MAMMOUTH_API_KEY` | 3 route(s) : `/api/radar` |
| `mindset_ext` | `backend/zayado-backend/mindset_ext.py` — contexte *bien_etre* | Bien-être & Mindset : carte du jour, parcours de 7 jours, carnet privé, recadrage d'une pensée qui bloque, déclencheurs au bon moment, et mini-exercice public intégrable dans les articles du Journal Shopify. | — | 15 route(s) : `/api/mindset`, `/api/public/mindset`, `/api/vision` |
| `rituels_ext` | `backend/zayado-backend/rituels_ext.py` — contexte *bien_etre* | Bien-être : rituels cochés (persistants), série de jours et courbe d'énergie actionnable. | — | 4 route(s) : `/api/rituels`, `/api/bien-etre`, `/api/serie` |
| `uploads_ext` | `backend/zayado-backend/uploads_ext.py` — contexte *pilotage_perso* | Téléversement de fichiers (photos du mur d'Élan) vers le stockage de fichiers (services_partages/socle/stockage.py : Emergent en production, disque local en développement) — chemin namespacé par utilisateur, référence ga | — | 3 route(s) : `/api/files`, `/api/uploads` |
| `emails_ia_ext` | `backend/zayado-backend/emails_ia_ext.py` — contexte *acquisition_marketing* | Emails IA (admin) — brouillon rédigé par l'IA → validation → envoi Brevo. | `BACKEND_PUBLIC_URL`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `EMAILS_IA_CONTEXTE`, `EMAILS_IA_EDITEUR`, `EMAILS_IA_MARQUE`, `EMAILS_IA_SITE_URL` | 9 route(s) : `/api/admin/emails-ia`, `/api/webhooks/emails-ia` |
| `carrousel_ext` | `backend/zayado-backend/carrousel_ext.py` — contexte *acquisition_marketing* | Carrousel de la page login — administrable depuis la console admin. | — | 4 route(s) : `/api/admin/contenu`, `/api/admin/medias`, `/api/contenu`, `/api/medias` |
| `shopify_auth` | `backend/zayado-backend/shopify_auth.py` — contexte *integrations* | Jeton Shopify pour les applications du Dev Dashboard (créées depuis 2026). | `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_API_SECRET`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_SHOP_DOMAIN`, `SHOPIFY_WEBHOOK_SECRET` | aucune route (tâche de fond ou fonctions utilisées par d'autres modules) |
| `boutique_installation_ext` | `backend/zayado-backend/boutique_installation_ext.py` — contexte *marketplace* | Installer la boutique Shopify en un clic (Admin › Marketplace › Commandes › « Installer la boutique »). | `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_BOUTIQUE_API_VERSION`, `SHOPIFY_SHOP_DOMAIN` | 2 route(s) : `/api/admin/shopify` |
| `marque_ext` | `backend/zayado-backend/marque_ext.py` — contexte *acquisition_marketing* | Marque administrable — nom, logos (appli + e-mails), pieds de page, contact. | `EMAIL_FROM_NAME`, `EMAIL_LOGO_URL` | 4 route(s) : `/api/admin/marque`, `/api/marque` |
| `foi_ext` | `backend/zayado-backend/foi_ext.py` — contexte *ma_foi* | Ma Foi (TheSustain) — vraies données côté serveur. | — | 12 route(s) : `/api/foi`, `/api/admin/foi` |
| `canaux_ext` | `backend/zayado-backend/canaux_ext.py` — contexte *notifications* | Canaux du Copilote : parler à Zayado depuis WhatsApp ou Telegram, PAR UTILISATEUR. | `BACKEND_PUBLIC_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | 5 route(s) : `/api/canaux`, `/api/webhooks/telegram-zayado` |
| `push_ext` | `backend/zayado-backend/push_ext.py` — contexte *notifications* | Notifications Web Push (VAPID) — abonnements par utilisateur + envoi. | `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | 6 route(s) : `/api/push` |
| `notifications_ext` | `backend/zayado-backend/notifications_ext.py` — contexte *notifications* | Boîte de notifications intégrée à l'app (la cloche) + helper `notifier`. | `RUN_CRONS` | 5 route(s) : `/api/notifications`, `/api/admin/notifications` |
| `gamification_ext` | `backend/zayado-backend/gamification_ext.py` — contexte *pilotage_perso* | Gamification : séries (streaks), badges et progression Vision. | — | 1 route(s) : `/api/gamification` |
| `diagnostic_ext` | `backend/zayado-backend/diagnostic_ext.py` — contexte *bien_etre* | Diagnostic d'équilibre (vie pro / vie perso / vie spirituelle). | — | 2 route(s) : `/api/diagnostic` |
| `onboarding_ext` | `backend/zayado-backend/onboarding_ext.py` — contexte *notifications* | Relance douce de l'onboarding interrompu. | `RELANCE_ONBOARDING`, `RUN_CRONS` | aucune route (tâche de fond ou fonctions utilisées par d'autres modules) |
| `teams_ext` | `backend/zayado-backend/teams_ext.py` — contexte *integrations* | Pack de l'application Microsoft Teams, généré à la volée. | `TEAMS_APP_HOST`, `URL_ESPACE_ENTREPRISE` | 2 route(s) : `/api/public/teams` |
| `sso_ext` | `backend/zayado-backend/sso_ext.py` — contexte *identite_acces* | « Se connecter avec Zayado » : Zayado sert de fournisseur d'identité à des applications SÉPARÉES (ex. | `ZAYADO_SSO_CLIENTS` | 3 route(s) : `/api/connexion`, `/api/sso` |
| `newsletters_ext` | `backend/zayado-backend/newsletters_ext.py` — contexte *acquisition_marketing* | Newsletters (admin, marque Zayado) — porté depuis app-main/backend/routes/newsletters.py. | `BREVO_API_KEY`, `BREVO_INBOUND_SECRET`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `EMAILS_IA_CONTEXTE`, `EMAILS_IA_MARQUE`, `NEWSLETTER_CONTEXTE`, `NEWSLETTER_MARQUE` | 7 route(s) : `/api/admin/newsletters`, `/api/webhooks/newsletters` |
| `connexions_vault_ext` | `backend/zayado-backend/connexions_vault_ext.py` — contexte *integrations* | Connexions (coffre-fort personnel) — porté depuis app-main/backend/routes/connections.py. | — | 5 route(s) : `/api/connections`, `/api/admin/connections` |
| `app_logs_ext` | `backend/zayado-backend/app_logs_ext.py` — contexte *administration* | Logs applicatifs — porté depuis app-main/backend/routes/app_logs.py. | — | 3 route(s) : `/api/app-logs` |
| `admin_plus_ext` | `backend/zayado-backend/admin_plus_ext.py` — contexte *administration* | Console admin : équipe Zayado, fiche 360°, « à traiter », journal, actions en groupe. | — | 8 route(s) : `/api/admin/equipe`, `/api/admin/utilisateurs`, `/api/admin/a-traiter`, `/api/admin/journal` |
| `prix_ext` | `backend/zayado-backend/prix_ext.py` — contexte *offres_facturation* | Admin › Prix : un seul endroit pour changer les prix. | — | 5 route(s) : `/api/admin/prix`, `/api/tarifs` |
| `journal_ext` | `backend/zayado-backend/journal_ext.py` — contexte *acquisition_marketing* | Journal Zayado : articles préparés par l'IA et témoignages clients demandés automatiquement. | `JOURNAL_AUTEUR`, `PUBLIC_FRONTEND_URL`, `RUN_CRONS` | 15 route(s) : `/api/admin/temoignages`, `/api/admin/articles`, `/api/public/temoignage` |
| `rappels_ext` | `backend/zayado-backend/rappels_ext.py` — contexte *bien_etre* | Bloquer un vrai créneau de pause (Bien-être). | `RUN_CRONS` | 1 route(s) : `/api/bien-etre` |
| `victoires_ext` | `backend/zayado-backend/victoires_ext.py` — contexte *pilotage_perso* | Victoires — côté serveur. | — | 4 route(s) : `/api/victoires` |
| `revue_auto_ext` | `backend/zayado-backend/revue_auto_ext.py` — contexte *pilotage_perso* | Revue de la semaine proposée par le Copilote (plus de raccourci à cliquer). | — | aucune route (tâche de fond ou fonctions utilisées par d'autres modules) |
| `relances_ext` | `backend/zayado-backend/relances_ext.py` — contexte *notifications* | Moteur de relances : le push existait, mais rien ne le déclenchait. | `RUN_CRONS` | 2 route(s) : `/api/relances` |
| `actualite_ext` | `backend/zayado-backend/actualite_ext.py` — contexte *notifications* | Actualité : relance du matin (email + notification PWA), résumés IA, contexte web du chat. | `APP_URL`, `BREVO_API_KEY`, `FRONTEND_PUBLIC_URL`, `FRONTEND_URL`, `RUN_CRONS`, `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY` | 5 route(s) : `/api/copilote`, `/api/admin/actualite` |
| `organisation_ext` | `backend/zayado-backend/organisation_ext.py` — contexte *organisation_entreprise* | Organisation : l'entreprise du client (nom, SIRET, pays, activité). | — | 4 route(s) : `/api/organisation` |
| `reprise_conseil_ext` | `backend/zayado-backend/reprise_conseil_ext.py` — contexte *reprise_cession* | Reprise + Conseil des 5 + modèle du chat selon l'offre. | — | 13 route(s) : `/api/reprise`, `/api/public/reprise`, `/api/idees`, `/api/vision` |
| `processus_ext` | `backend/zayado-backend/processus_ext.py` — contexte *pilotage_perso* | Processus (page /app/processus) : liste de processus par utilisateur, côté serveur. | — | 2 route(s) : `/api/processus` |
| `demandes_collaborateur_ext` | `backend/zayado-backend/demandes_collaborateur_ext.py` — contexte *organisation_entreprise* | Demandes Collaborateurs (page /app/collaborateurs) : envoi, suivi utilisateur, traitement admin. | `NOTIF_EMAIL` | 4 route(s) : `/api/admin/demandes-collaborateur`, `/api/demandes-collaborateur`, `/api/growth` |
| `compte_demo_ext` | `backend/zayado-backend/compte_demo_ext.py` — contexte *identite_acces* | Récupération des données du compte démo : avant le verrou d'authentification, les requêtes sans jeton étaient rangées dans le compte DEMO_USER_ID. | — | 2 route(s) : `/api/admin/compte-demo` |
| `agent_business_ext` | `backend/zayado-backend/agent_business_ext.py` — contexte *agents_ia* | Agent Business : chatbot client à la marque de l'utilisateur (configuration + test réel par l'IA). | — | 5 route(s) : `/api/agent-business` |
| `diagnostics_ext` | `backend/zayado-backend/diagnostics_ext.py` — contexte *administration* | État de l'IA et des branchements : /ia/statut (tout connecté) et /admin/diagnostics (admin). | `BREVO_API_KEY`, `FERNET_KEY`, `HEYGEN_API_KEY`, `REQUIRE_AUTH`, `TELEGRAM_BOT_TOKEN`, `WA_SERVICE_SECRET` | 2 route(s) : `/api/admin/diagnostics`, `/api/ia` |
| `trello_ext` | `backend/zayado-backend/trello_ext.py` — contexte *integrations* | Plan d'action ↔ Trello (compte Trello de l'utilisateur). | — | 6 route(s) : `/api/plan-action`, `/api/actions` |
| `equipe_collab_ext` | `backend/zayado-backend/equipe_collab_ext.py` — contexte *organisation_entreprise* | Travail d'équipe : partager des idées, les commenter, et « prendre » une idée en action. | — | 6 route(s) : `/api/equipe`, `/api/idees` |
| `pilotage_ext` | `backend/zayado-backend/pilotage_ext.py` — contexte *pilotage_perso* | Pilotage : cache des réponses IA, charge de travail, lien Make (Teams / Trello / agenda). | — | 3 route(s) : `/api/plan-action`, `/api/charge-travail` |
| `crm_ext` | `backend/zayado-backend/crm_ext.py` — contexte *integrations* | Où vont mes contacts : Zayado relie, il ne stocke pas. | — | 3 route(s) : `/api/crm` |
| `documents_ext` | `backend/zayado-backend/documents_ext.py` — contexte *pilotage_perso* | Documents créés par l'IA : Word, Excel, Markdown, CSV, texte, et images. | — | 6 route(s) : `/api/documents` |
| `espace_pro_ext` | `backend/zayado-backend/espace_pro_ext.py` — contexte *identite_acces* | Espace Pro : un seul compte, deux espaces (Perso / Entreprise). | — | 5 route(s) : `/api/admin/entreprise`, `/api/admin/email`, `/api/espace` |
| `entreprise_ext` | `backend/zayado-backend/entreprise_ext.py` — contexte *organisation_entreprise* | « Ton entreprise by Zayado » : l'équipe dans l'app principale, en SQL (ex-Zayado RH, qui utilisait Mongo / SharePoint). | `EQUIPE_MAX_PERSONNES`, `PUBLIC_FRONTEND_URL` | 61 route(s) : `/api/entreprise`, `/api/public/entreprise` |
| `comptes_admin_ext` | `backend/zayado-backend/comptes_admin_ext.py` — contexte *identite_acces* | Admin : suspendre / réactiver / supprimer un compte. | — | 3 route(s) : `/api/admin/utilisateurs` |
| `sessions_domaines_ext` | `backend/zayado-backend/sessions_domaines_ext.py` — contexte *identite_acces* | Session commune aux trois frontends (app., admin., entreprise.) et déconnexion globale. | `BASCULE_ESPACES`, `PUBLIC_FRONTEND_URL`, `URL_ESPACE_ADMIN`, `URL_ESPACE_APP`, `URL_ESPACE_ENTREPRISE` | 5 route(s) : `/api/auth` |
| `agents_perso_ext` | `backend/zayado-backend/agents_perso_ext.py` — contexte *agents_ia* | « Mes agents » : des agents IA personnalisés, créés par l'utilisateur (inspiré de l'app-main). | `BACKEND_PUBLIC_URL`, `RUN_CRONS` | 15 route(s) : `/api/agents-perso`, `/api/agent-business`, `/api/public/chatbot` |
| `agent_missions_ext` | `backend/zayado-backend/agent_missions_ext.py` — contexte *agents_ia* | Missions d'agent : un agent de « Mes agents » ne fait plus seulement la conversation, il AGIT. | `AGENT_NAVIGATEUR` | 6 route(s) : `/api/agents-perso`, `/api/missions` |
| `cession_ext` | `backend/zayado-backend/cession_ext.py` — contexte *reprise_cession* | Reprise & cession : suivre un rachat (ou une vente) d'entreprise, de la recherche aux 100 premiers jours. | — | 12 route(s) : `/api/cession` |
| `entreprise_assistant_ext` | `backend/zayado-backend/entreprise_assistant_ext.py` — contexte *organisation_entreprise* | Ton entreprise, suite : chronomètre de travail, assistant de l'entreprise, dossier de reprise partagé. | — | 10 route(s) : `/api/entreprise`, `/api/cession` |
| `entreprise_installation_ext` | `backend/zayado-backend/entreprise_installation_ext.py` — contexte *organisation_entreprise* | Installer la base de l'entreprise EN UN CLIC, depuis l'appli, dans le Drive du dirigeant (Google Drive ou OneDrive). | — | 2 route(s) : `/api/entreprise` |
| `entreprise_source_ext` | `backend/zayado-backend/entreprise_source_ext.py` — contexte *organisation_entreprise* | « J'ai déjà mes fichiers » : le dirigeant relie SON classeur existant (Excel dans OneDrive/SharePoint, ou Google Sheets) au lieu de laisser Zayado tout créer. | — | 6 route(s) : `/api/entreprise` |
| `entreprise_sheet_ext` | `backend/zayado-backend/entreprise_sheet_ext.py` — contexte *organisation_entreprise* | Espace Entreprise unifié avec SheetFlow : les bases de l'entreprise vivent dans SON classeur (Google Sheets ou Excel OneDrive) ou dans SES listes Microsoft ; Zayado n'en garde qu'une copie de lecture (cache 60 s) et écri | `APP_TZ`, `ESPACE_FOURNISSEUR_TEST` | 25 route(s) : `/api/sources`, `/api/espace`, `/api/pages`, `/api/modeles` |

**Routeurs** (`backend/zayado-backend/routers/`, montés par `server.py`)

| Module | Emplacement | Responsabilité | Dépendances | Interactions |
|---|---|---|---|---|
| `routers.admin_tunnels` | `backend/zayado-backend/routers/admin_tunnels.py` | Admin — personnalisation des tunnels des utilisateurs (textes, prix, code complet) et modèles de départ. | — | 6 route(s) : `/api/admin/tunnels`, `/api/admin/tunnels-modeles` |
| `routers.cercle` | `backend/zayado-backend/routers/cercle.py` | Le cercle de Zayado — ce qui relie les modules entre eux, sans saisie de l'utilisateur. | — | 2 route(s) : `/api/copilote` |
| `routers.copilote` | `backend/zayado-backend/routers/copilote.py` | Copilote — Aujourd'hui, Plan d'action, Radar, Tunnels de vente (préfixe /api/copilote). | `INPI_PASSWORD`, `INPI_USERNAME` | 15 route(s) : `/api/copilote` |
| `routers.paiements_tunnels` | `backend/zayado-backend/routers/paiements_tunnels.py` | Paiement en ligne dans les tunnels des utilisateurs (Mollie) + commission Zayado. | `COMMISSION_TUNNELS`, `ENV`, `MOLLIE_CONNECT_REDIRECT`, `PUBLIC_FRONTEND_URL` | 10 route(s) : `/api/copilote`, `/api/admin/paiements-tunnels`, `/api/public/t`, `/api/mollie`, `/api/public/t-paiement` |
| `routers.partenaires_financement` | `backend/zayado-backend/routers/partenaires_financement.py` | Partenaires pour reprendre une entreprise sans apport (annuaire géré par l'admin). | — | 5 route(s) : `/api/admin/partenaires-financement`, `/api/public/partenaires-financement` |
| `routers.pilotage` | `backend/zayado-backend/routers/pilotage.py` | Pilotage financier — les chiffres, et seulement ceux qui viennent d'un fichier. | — | 4 route(s) : `/api/copilote` |
| `routers.plan` | `backend/zayado-backend/routers/plan.py` | Plan d'action — le moyeu. | — | 6 route(s) : `/api/copilote` |
| `routers.radar` | `backend/zayado-backend/routers/radar.py` | Radar — le dehors. Il répond à la question posée par le Pilotage. | — | 11 route(s) : `/api/copilote` |
| `routers.tunnels_douleurs` | `backend/zayado-backend/routers/tunnels_douleurs.py` | Modèles de tunnel « par douleur client » : l'utilisateur choisit la douleur de SES clients, le tunnel (4 pages + option) est rédigé autour de cette douleur. | — | 1 route(s) : `/api/copilote` |
| `routers.tunnels_publics` | `backend/zayado-backend/routers/tunnels_publics.py` | Publication des tunnels de l'utilisateur : adresse publique, référencement, mentions légales. | `PUBLIC_FRONTEND_URL` | 12 route(s) : `/api/copilote`, `/api/public/t`, `/api/public/legal-zayado`, `/api/public/partage`, `/api/public/t-img` |
| `routers.vision` | `backend/zayado-backend/routers/vision.py` | Vision globale — la seule page branchée pour l'instant. | — | 5 route(s) : `/api/copilote` |
| `heygen_routes` | `backend/zayado-backend/heygen_routes.py` | HeyGen — Génération de vidéos avatar IA, pilotée depuis la console /admin. | `HEYGEN_API_KEY`, `JWT_SECRET` | 4 route(s) : `/api/heygen` |

**Contextes métier** (`modules_registre.CONTEXTES`)

| Contexte | Périmètre | Modules |
|---|---|---|
| `identite_acces` | Connexion, SSO, suspension de comptes, espace Perso/Pro (résolution du tenant), compte démo | 5 |
| `organisation_entreprise` | Organisation du client, équipe, collaborateurs, Espace Entreprise (SheetFlow, Drive) | 8 |
| `offres_facturation` | Offres, abonnements, droits d'accès payants, commandes et paiements Mollie, grille de prix | 3 |
| `pilotage_perso` | Cœur produit : Vision Board, Copilote, objectifs, tâches, victoires, revue, documents | 8 |
| `bien_etre` | Mindset, rituels, pauses, diagnostic d'équilibre | 4 |
| `ma_foi` | Ma Foi (TheSustain) : données personnelles, mur de prière, cercle | 1 |
| `reprise_cession` | Accompagnement Zayado à la reprise et à la cession d'entreprise, Conseil des 5 | 2 |
| `radar` | Radar VisionAct : signaux du marché local, prospects (Apollo) | 2 |
| `agents_ia` | Agent Business, « Mes agents », missions d'agents | 3 |
| `marketplace` | Vendeurs, produits, commandes Shopify, espace vendeur, installation de la boutique | 4 |
| `acquisition_marketing` | Tunnel Zayado, newsletters, e-mails IA, Journal, carrousel login, marque | 6 |
| `notifications` | Cloche, Web Push, canaux WhatsApp/Telegram, relances, actualité du matin, relance onboarding | 6 |
| `integrations` | Connexions externes : jeton Shopify, coffre des connexions, Trello, Teams, CRM | 5 |
| `administration` | Console admin, journaux applicatifs, diagnostics de la plateforme | 3 |

### 4.2 Autres composants applicatifs

| Composant | Emplacement | Responsabilité | Dépendances | Interactions |
|---|---|---|---|---|
| Noyau de l'API | `backend/zayado-backend/server.py` | Application FastAPI, middlewares, authentification, Vision Board, Copilote (chat SSE), idées, tâches, codes promo, parrainage, connexions cloud, intégrations | 55 variables (JWT, IA, Brevo, Google, Microsoft, Trello, HubSpot, Jira…) | 127 routes : `/api/vision`, `/api/copilote`, `/api/connexion`, `/api/idees`, `/api/connections`… |
| Registre | `backend/zayado-backend/modules_registre.py` | Liste ordonnée des modules et de leurs contextes | — | appelé par `server.py` |
| Démarrage | `backend/zayado-backend/demarrer.py` | Lance uvicorn sur IPv4 + IPv6 | `PORT` | — |
| Bibliothèques internes | `backend/zayado-backend/lib/` | dates, stockage documentaire, lecture FEC, notifications, modèles de tunnels, utilisateur courant | — | utilisées par les routeurs |
| Contrats | `backend/zayado-backend/models/` | Modèles Pydantic du Copilote, Pilotage, Plan, Radar, Vision, espace Entreprise (miroirs TypeScript) | — | — |
| Fonctions auxiliaires | `entreprise_decompte.py`, `entreprise_excel.py`, `fournisseurs_sheet.py`, `foi_pratique.py`, `mindset_contenus.py`, `juridique_ext.py`, `llm_mammouth.py`, `part2_ext.py` (module), `heygen_routes.py` | décompte et paie estimée, Excel, connecteurs Google Sheets / Excel / Microsoft Lists, pratique Ma Foi, contenus Mindset, support juridique du Copilote, client IA Mammouth, vidéos HeyGen | `MAMMOTH_*`, `EMERGENT_*`, `HEYGEN_API_KEY` | — |
| Socle partagé | `services_partages/socle/` | `config.py`, `db.py` (moteur, sessions, `DB_POOL_SIZE`), `contexte.py` (identifiant et rôle de la requête), `temps.py`, `stockage.py`, `bac_a_sable.py` | `DATABASE_URL`, `STOCKAGE_FICHIERS`, `ENV` | importé par tous les modules |
| Paiements | `services_externes/paiement/` | `identifiants.py` (PaymentCredentialsManager), `gestionnaire.py` (PaymentProviderManager), `mollie.py`, `stripe.py`, `chiffrement.py`, `contrat.py` | `MOLLIE_*`, `STRIPE_*`, `USER_BD_PAIEMENT_KEYS`, `FERNET_KEY` | appelé par commerce, tunnel Zayado, rendez-vous reprise, tunnels créateurs |
| Service WhatsApp | `services_externes/whatsapp/service/server.js` | Session WhatsApp Web (QR), envoi / réception de messages pour le Copilote | `WA_SERVICE_SECRET`, `BACKEND_URL`, `WA_*` | HTTP privé avec l'API |
| Migrations | `bases_de_donnees/migrer.py` | Création et réparation idempotentes du schéma | `DATABASE_URL`, `AUTO_MIGRATION` | importe `server` |
| Sauvegardes | `bases_de_donnees/sauvegardes/sauvegarde.py` | `sauvegarder`, `lister`, `tester`, `planifier`, `restaurer`, `restaurer-production` | `MYSQL_*` ou `DATABASE_URL`, `S3_*`, `SAUVEGARDES_DIR`, `RESTAURATION_*` | mariadb-dump / mariadb |
| Interface principale | `frontend/zayado-frontend/` | VisionAct (accueil, Vision Board, Copilote, Radar, Pilotage, Plan d'action, tunnels, bien-être, Ma Foi, agents, entreprise, compte, offres, pages publiques) | `VITE_SHOP_URL` | `/api` |
| Interface d'administration | `frontend/zayado-admin/` | Console admin (dont Configuration des paiements) | `URL_ESPACE_APP` (au démarrage) | `/api/admin/*`, `/api/auth/*` |
| Interface Entreprise | `frontend/zayado-entreprise/` | « Ton entreprise » + Plan d'action, Idées, Sources, Processus, Agents, Chatbot B2B en version entreprise | `URL_ESPACE_APP` | `/api/*` avec en-tête `x-zayado-espace: pro` |
| Marketplace (vitrine) | `frontend/zayado-marketplace/` | Catalogue public, comptes, panier, commande multi-vendeurs, suivi (Next.js, relais `/api` dans `src/app/api/[...chemin]/route.js`) | `BACKEND_URL` (exécution), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_URL_APP` (build) | `/api/catalogue/*`, `/api/marketplace/*`, `/api/auth/*`, `/api/leads` |
| Paquets communs | `frontend/paquets/noyau-api`, `noyau-session` | Appels API, jeton, transfert de session entre domaines | — | importés par admin et entreprise |

---

## 5. Fonctionnalités de l'application

Inventaire établi à partir des modules, des routes de l'inventaire de référence, des pages déclarées dans les
trois `App.tsx` et des tests. « Testée » = couverte par la suite `backend/zayado-backend/tests` (50 fichiers ;
dernière exécution complète en local : 345 tests réussis, 1 ignoré, SQLite, novembre 2026).

### 5.1 Implémentées (code, routes et interface présents)

| Fonctionnalité | Description | Module(s) responsable(s) | Dépendances |
|---|---|---|---|
| Connexion et création de compte | Pages séparées `/login` et `/inscription` ; e-mail + mot de passe, lien magique, Google, Microsoft | `server.py`, `frontend/zayado-frontend/src/zy/pages/Login.jsx`, `Inscription.jsx` | Brevo (lien), `GOOGLE_*`, `MICROSOFT_*` |
| Comptes et rôles | rôles client / vendeur / admin, suspension, suppression, compte démo (admin) | `server.py`, `comptes_admin_ext`, `compte_demo_ext` | — |
| Espaces Perso / Pro | un compte, deux espaces ; collègues rattachés à l'organisation | `espace_pro_ext`, `organisation_ext` | API Recherche d'entreprises |
| Onboarding et relance | parcours d'accueil, relance douce si interrompu | `server.py`, `onboarding_ext` | tâche de fond |
| Vision Board et Vision+ | vision, objectifs, idées, mur d'Élan, partage public en lecture seule, e-mail du lundi | `server.py`, `vision_plus`, `uploads_ext` | stockage de fichiers |
| Copilote | chat IA en continu, Aujourd'hui, revue de semaine proposée, support juridique | `server.py`, `routers/copilote.py`, `revue_auto_ext`, `juridique_ext.py` | Mammouth AI / Emergent |
| Plan d'action | liste unique des actions, charge de travail, lien Trello | `routers/plan.py`, `pilotage_ext`, `trello_ext` | Trello (option) |
| Pilotage financier | import FEC / CSV / Excel, chiffres sourcés | `routers/pilotage.py`, `lib/fec.py` | — |
| Radar | signaux locaux, prospects, volumes de recherche, ventes immobilières | `routers/radar.py`, `radar_signaux`, `apollo_ext` | Apollo, DataForSEO, DVF, geo.api.gouv.fr |
| Tunnels de vente des utilisateurs | création par douleur client, publication, mentions légales, paiement en ligne + commission | `routers/tunnels_publics.py`, `tunnels_douleurs.py`, `paiements_tunnels.py`, `admin_tunnels.py` | Mollie Connect |
| Tunnel Zayado | capture → Kit Diagnostic Flash → Fast-Track en un clic | `tunnel_zayado_ext` | fournisseur de paiement actif |
| Abonnements et offres | essai, tarif fondateur, prélèvements, résiliation, reprise, changement d'offre, offre Équipe | `commerce_ext`, `prix_ext` | Mollie (production actuelle) |
| Commandes produits / services | paiement puis accès privé | `commerce_ext` | fournisseur de paiement actif |
| Reprise et cession | « Testez votre projet » (sans IA), rendez-vous payant, Conseil des 5, suivi de rachat / vente, partenaires de financement | `reprise_conseil_ext`, `cession_ext`, `routers/partenaires_financement.py` | paiement |
| Bien-être | Mindset (carte du jour, parcours 7 jours, carnet), rituels, série, énergie, pauses, diagnostic d'équilibre, gamification, victoires | `mindset_ext`, `rituels_ext`, `rappels_ext`, `diagnostic_ext`, `gamification_ext`, `victoires_ext` | — |
| Ma Foi (TheSustain) | données personnelles, mur de prière, cercle | `foi_ext`, `foi_pratique.py` | — |
| Agents IA | « Mes agents », missions d'agents, Agent Business (chatbot client public) | `agents_perso_ext`, `agent_missions_ext`, `agent_business_ext` | IA |
| Ton entreprise | équipe, invitations, chronomètre, décompte mensuel et paie **estimée**, Excel, assistant, dossier de reprise partagé | `entreprise_ext`, `entreprise_assistant_ext`, `entreprise_decompte.py`, `entreprise_excel.py` | — |
| Espace Entreprise × SheetFlow | bases dans Google Sheets, Excel OneDrive ou Microsoft Lists ; installation en un clic dans le Drive | `entreprise_sheet_ext`, `entreprise_source_ext`, `entreprise_installation_ext`, `fournisseurs_sheet.py` | Google, Microsoft Graph |
| Travail d'équipe | idées partagées, commentaires, demandes collaborateurs, processus | `equipe_collab_ext`, `demandes_collaborateur_ext`, `processus_ext` | — |
| Documents IA | Word, Excel, Markdown, CSV, images, rangement dans Drive / OneDrive | `documents_ext` | Google, Microsoft |
| Notifications | cloche, Web Push (VAPID), relances, actualité du matin | `notifications_ext`, `push_ext`, `relances_ext`, `actualite_ext` | VAPID, Brevo |
| Canaux du Copilote | Telegram (bot partagé) et WhatsApp, par utilisateur | `canaux_ext`, service WhatsApp | Telegram, WhatsApp |
| Marketplace | espace vendeur (commission, IBAN chiffré, reversements), commandes Shopify, webhooks signés, installation de la boutique | `part2_ext`, `vendeur_dokan_ext`, `shopify_ext`, `shopify_auth`, `boutique_installation_ext` | Shopify |
| Contenus et acquisition | newsletters (réception Brevo, réécriture IA), e-mails IA, Journal (articles, témoignages), carrousel de connexion, marque | `newsletters_ext`, `emails_ia_ext`, `journal_ext`, `carrousel_ext`, `marque_ext` | Brevo, IA |
| Intégrations utilisateur | coffre de connexions, CRM (Brevo, HubSpot, classeur, Make), pack Microsoft Teams | `connexions_vault_ext`, `crm_ext`, `teams_ext` | selon l'outil relié |
| Vidéos IA | génération de vidéos avatar (admin) | `heygen_routes.py` | HeyGen |
| Administration | console (utilisateurs, équipe, à traiter, journal, codes promo, parrainage, prix, diagnostics, logs) | `admin_plus_ext`, `app_logs_ext`, `diagnostics_ext`, `server.py` | — |
| Fournisseur d'identité | « Se connecter avec Zayado » pour des applications séparées | `sso_ext` | `ZAYADO_SSO_CLIENTS` |

### 5.2 Implémentées en local, préparées mais non mises en production

| Fonctionnalité | État vérifiable dans le dossier |
|---|---|
| Interfaces séparées admin et entreprise + session commune | code, tests et images présents ; `railway.ts` : `domains: []` ; bascule pilotée par `BASCULE_ESPACES` (absente) |
| Configuration des paiements Mollie / Stripe (fournisseur actif, clés Railway ou base chiffrée) | code et 20 tests présents, non commité ; `USER_BD_PAIEMENT_KEYS=false` par défaut ; mode base soumis au diagnostic `FERNET_KEY` (`docs/infrastructure-securite/DIAGNOSTIC-FERNET.md`) |
| Déploiement sur VPS Hostinger (Docker Compose + Caddy) | `compose.prod.yml`, `deployer.sh`, `.env.production.example` présents ; aucune trace d'exécution |
| Infrastructure Railway de la nouvelle arborescence | `.railway/railway.ts` présent, marqué « NON APPLIQUÉ » |
| Intégration continue | `validation.yml` présent, non commité |

### 5.3 Partiellement implémentées

| Fonctionnalité | Ce qui manque |
|---|---|
| Connexion TheSustain | code OIDC prêt ; actif seulement si `THESUSTAIN_*` est renseigné ; bouton « S'inscrire avec TheSustain » désactivé tant que non configuré |
| Plan d'action en espace Pro | le Plan d'action passe par `/api/copilote/plan-action`, hors des préfixes Pro : il affiche le plan personnel dans les deux espaces (`docs/architecture/SEPARATION-FRONTENDS.md`) |
| Cache Redis | service déclaré (profil `cache`, `railway.ts`) ; aucun code ne l'utilise : l'API doit rester à **1 instance** |
| Tests de bout en bout | `tests/playwright.config.ts` présent ; `tests/e2e/` vide |
| Production VPS | `compose.prod.yml` ne contient ni `zayado-admin` ni `zayado-entreprise`, et le `Caddyfile` ne sert que `DOMAINE_APP` |

### 5.4 Absentes ou uniquement envisagées

| Élément | Source |
|---|---|
| Dossier `visionact/` (séparation physique de VisionAct) | `docs/architecture/ARCHITECTURE-CIBLE.md` (phase 6) ; dossier absent |
| Migrations versionnées Alembic | `bases_de_donnees/migrer.py` (« lot 9 ») ; absent |
| Stripe Connect pour les tunnels des créateurs | `docs/backend-zayado/PAIEMENTS-DIAGNOSTIC.md` §11-12 ; absent |
| Remboursements et rapprochement des paiements | risques relevés dans `PAIEMENTS-DIAGNOSTIC.md` §3 ; absents |
| Migration du stockage de fichiers hors Emergent | `stockage.py` : seuls « emergent » et « local » existent |

---

## 6. Services et intégrations

| Service | Catégorie | Responsabilité | Mode de communication | Dépendance | Configuration |
|---|---|---|---|---|---|
| MariaDB / MySQL | Base de données | Toutes les données | TCP (aiomysql) | **indispensable**, exécutée séparément | `DATABASE_URL` (`mysql+aiomysql://…`) |
| Service WhatsApp | Service interne | Canal WhatsApp du Copilote | HTTP privé | optionnel, exécuté séparément, volume persistant | `WA_SERVICE_URL`, `WA_SERVICE_SECRET`, `WA_*` |
| Sauvegardes | Service interne | Dumps quotidiens, test de restauration | mariadb-dump, S3 | recommandé, exécuté séparément | `MYSQL_*`, `S3_*`, `RETENTION_JOURS`, `HEURE_SAUVEGARDE` |
| Mammouth AI | IA (prestataire) | Texte : Copilote, Radar, agents, contenus | HTTPS (API compatible OpenAI) | optionnel (repli générique sans clé) | `MAMMOTH_API_KEY`, `MAMMOTH_MODEL`, `MAMMOTH_BASE_URL` |
| Emergent | IA + stockage (prestataire) | Clé LLM, **stockage objet des fichiers en production**, images | HTTPS | indispensable en production pour les fichiers (sauf `STOCKAGE_FICHIERS=local`) | `EMERGENT_LLM_KEY`, `INTEGRATION_PROXY_URL` |
| Mollie | Paiement (prestataire) | Paiements, abonnements, mandats ; Mollie Connect des créateurs | HTTPS + webhook | indispensable pour encaisser (fournisseur par défaut) | `MOLLIE_API_KEY`, `MOLLIE_PROFILE_ID`, `MOLLIE_TESTMODE`, `MOLLIE_CONNECT_REDIRECT`, `COMMISSION_TUNNELS` |
| Stripe | Paiement (prestataire) | Alternative à Mollie (même périmètre, hors créateurs) | HTTPS + webhook signé | optionnel, non déployé | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Brevo | E-mail (prestataire) | Envoi (lien magique, rappels…), réception de newsletters, campagnes | HTTPS + webhook entrant | indispensable pour les e-mails | `BREVO_API_KEY`, `BREVO_SENDER_*`, `BREVO_INBOUND_SECRET` |
| Shopify | Commerce (prestataire) | Vitrine, produits des vendeurs, commandes | Admin API + webhooks signés | optionnel (marketplace) | `SHOPIFY_*` |
| Google | Identité, Drive, Sheets | Connexion, bases et documents de l'utilisateur | OAuth 2 + API | optionnel | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft | Identité, Graph, Teams | Connexion, OneDrive / SharePoint / Lists, Planner, onglet Teams | OAuth 2 + Graph | optionnel | `MICROSOFT_*`, `MS_*`, `TEAMS_APP_HOST` |
| TheSustain | Identité (partenaire) | SSO des membres, remise | OIDC / OAuth 2 | optionnel | `THESUSTAIN_*` |
| Telegram | Messagerie | Bot du Copilote | Bot API + webhook | optionnel | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` |
| Web Push | Notifications | Notifications PWA | protocole Web Push (VAPID) | optionnel | `VAPID_*` (`infrastructure_securite/securite/generer_cles_vapid.py`) |
| Apollo | Prospection | Prospects du Radar | HTTPS | optionnel | `APOLLO_*` |
| DataForSEO | Données marché | Volumes de recherche | HTTPS | optionnel | `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` |
| DVF (Cerema), geo.api.gouv.fr, Recherche d'entreprises, INPI | Données publiques | Ventes immobilières, communes, sociétés, marques | HTTPS | optionnels | `DVF_API_URL`, `GEO_API_URL`, `INPI_*` |
| HeyGen | Vidéo IA | Vidéos avatar | HTTPS | optionnel | `HEYGEN_API_KEY` |
| Unsplash, API d'images | Images | Visuels | HTTPS | optionnels | `UNSPLASH_ACCESS_KEY`, `IMAGE_*` |
| Trello, Jira, HubSpot, Make | Productivité / CRM | Synchronisation des actions et des contacts | HTTPS / webhooks sortants | optionnels | `TRELLO_*`, `JIRA_*`, `HUBSPOT_ACCESS_TOKEN`, URL Make saisie par l'utilisateur |
| Stockage S3 | Stockage objet | Copie hors serveur des sauvegardes | S3 | recommandé | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_PREFIXE` |
| Redis | Cache | Prévu, **non utilisé** | — | aucune | profil `cache` |
| Mailpit | Développement | Capture des e-mails | SMTP local | développement uniquement | `compose.dev.yml` |

La liste complète des variables (sans valeurs) est dans `infrastructure_securite/docker/.env.example` et
`.env.production.example` ; l'inventaire exact de celles lues par le code est `tests/reference/integrations.json`.

---

## 7. Stratégie des domaines et sous-domaines

**Ce que le dossier permet de savoir** : le code et la configuration **font référence** à `app.zayado.net`
(domaine de `zayado-frontend` dans `railway.ts`, valeur par défaut de `PUBLIC_FRONTEND_URL`),
`admin.zayado.net` et `entreprise.zayado.net` (commentaires de `railway.ts`, `teams_ext.py`), `zayado.net`
(boutique Shopify, `VITE_SHOP_URL`), `rh.zayado.net` (exemple d'application cliente dans `sso_ext.py`) et
`inbox.zayado.net` (exemple d'adresse de réception dans `newsletters_ext.py`).
**Ce qu'il ne permet pas de savoir** : quels domaines sont achetés, quels enregistrements DNS existent, quelles
cibles fournissent Railway ou Hostinger. Les noms ci-dessous sont donc des **exemples** ; `<domaine>` désigne
votre domaine principal.

### 7.A Nombre minimum nécessaire : **1 sous-domaine applicatif**

Un seul nom suffit au fonctionnement actuel : **`app.<domaine>` → `zayado-frontend`**.

- l'API **n'a pas besoin de son propre nom** : chaque interface relaie `/api` vers l'API privée (nginx). Les
  adresses de webhook sont construites à partir de `PUBLIC_FRONTEND_URL` (Mollie, Stripe, Shopify par défaut),
  `SHOPIFY_WEBHOOK_BASE_URL` et `BACKEND_PUBLIC_URL` (Telegram, e-mails IA, chatbot public) suivis de `/api/…` :
  ces trois variables peuvent toutes valoir `https://app.<domaine>` puisque `/api` y est relayé ;
- l'ancienne console `/admin` et l'espace `/entreprise` restent servis par l'interface principale tant que
  `BASCULE_ESPACES` n'est pas défini ;
- la base de données, le worker, WhatsApp et les sauvegardes restent **privés**.

Le domaine racine (`<domaine>` / `www`) n'est **pas** utilisé par cette pile : il héberge la boutique Shopify
(hors dépôt). S'il n'existe pas de boutique, l'application fonctionne quand même, mais les liens vers
`VITE_SHOP_URL` (pages légales, vitrine) pointeraient dans le vide.

### 7.B Configuration recommandée : **3 sous-domaines applicatifs**

`app.`, `admin.` et `entreprise.` — dès que les interfaces séparées sont mises en service.

- elles sont construites pour la **racine** d'une origine (routes `/`, `/auth/retour`, `config.js`) : les servir
  sous un chemin (`app.<domaine>/admin-v2/`) exigerait de modifier leur code ;
- leurs règles de sécurité diffèrent : admin interdit tout affichage en iframe (`frame-ancestors 'none'`),
  entreprise et app l'autorisent pour Teams ;
- la session commune vérifie l'**origine** de chaque domaine (`URL_ESPACE_*`) : des origines distinctes isolent
  les jetons (stockage navigateur propre à chaque domaine).

Différence avec le minimum : deux noms de plus, deux services nginx de plus, et la variable `BASCULE_ESPACES`
pour rediriger les anciennes adresses `/admin` et `/entreprise`.

### 7.C Éléments facultatifs

| Nom (exemple) | Utilité | Condition |
|---|---|---|
| `inbox.<domaine>` | réception des newsletters externes par Brevo Inbound (`/api/webhooks/newsletters/inbound-brevo`) | seulement si cette fonctionnalité est utilisée |
| `rh.<domaine>` (ou autre) | application cliente du fournisseur d'identité Zayado (`ZAYADO_SSO_CLIENTS`) | application **hors de ce dépôt** |
| `staging-app.<domaine>` | recette avant production | si un environnement de recette est créé (`railway.ts` prévoit un environnement `staging`, sans domaine) |

### 7.D Tableau de décision DNS

| Domaine / Sous-domaine (exemple) | Composant | Fonction | Exposition | Nécessité | Justification |
|---|---|---|---|---|---|
| `app.<domaine>` | `zayado-frontend` (+ API via `/api`) | Application VisionAct, PWA, webhooks, pages publiques et intégrables (`/t/…`, `/embed/…`, `/v/…`) | public (pages publiques) et authentifié | **minimum nécessaire** | point d'entrée unique ; PWA, notifications push et sessions liées à ce nom (`railway.ts`) ; reçoit les webhooks si `PUBLIC_FRONTEND_URL`, `BACKEND_PUBLIC_URL` et `SHOPIFY_WEBHOOK_BASE_URL` pointent dessus |
| `admin.<domaine>` | `zayado-admin` | Console d'administration | authentifié (rôle admin revérifié par l'API) | **recommandé** | interface séparée, en-têtes plus stricts ; sinon `/admin` sur `app.` |
| `entreprise.<domaine>` | `zayado-entreprise` | Ton entreprise + Pro entreprise, onglet Teams | authentifié | **recommandé** | interface séparée, déclarée dans le pack Teams ; sinon `/entreprise` sur `app.` |
| `marketplace.<domaine>` | `zayado-marketplace` | Vitrine marketplace : catalogue, panier, commande | public (compte pour commander) | **recommandé** si la marketplace Zayado remplace la vente sur Shopify | `MARKETPLACE_URL` côté API = cette adresse (retour de paiement, e-mails) |
| `<domaine>` et `www.<domaine>` | boutique Shopify | Vitrine, pages légales | public | hors pile (géré chez Shopify) | référencé par `VITE_SHOP_URL` ; aucun service de ce dépôt n'y répond |
| `api.<domaine>` | API | — | — | **inutile** | l'API est relayée par `/api` ; un nom dédié imposerait CORS et changerait toutes les adresses de webhooks |
| `docs.<domaine>` | — | — | — | **inutile** | aucune documentation publiée ; l'API expose déjà `/docs`, `/redoc`, `/openapi.json` (à restreindre, §10) |
| `whatsapp.`, `db.`, `redis.`, `worker.`, `backup.`, `mail.` | services internes | — | **privé** | **inutile (à ne pas créer)** | ne doivent pas être joignables depuis Internet |
| `inbox.<domaine>` | Brevo Inbound | Réception de newsletters | MX vers Brevo | facultatif | seulement pour la fonctionnalité newsletters |

**Accessible par chemin plutôt que par sous-domaine** : l'API (`/api/…`), les webhooks (`/api/…`), les pages
publiques (`/login`, `/inscription`, `/t/<slug>`, `/v/<jeton>`, `/embed/…`, `/legal/…`, `/pricing`), la
documentation de l'API (`/docs`), l'ancienne console (`/admin`) et l'ancien espace entreprise (`/entreprise`).

### 7.E Configuration DNS et hébergement

Aucune adresse IP ni cible n'est donnée ici : elles se récupèrent dans les interfaces des hébergeurs.

| Enregistrement | Railway | Hostinger Web / Cloud | Hostinger VPS / serveur Linux |
|---|---|---|---|
| **A** | non utilisé pour un sous-domaine | géré par Hostinger si le DNS est chez Hostinger | `app`, `admin`, `entreprise` → **IPv4 du serveur** (hPanel › VPS › Aperçu, ou fournisseur) |
| **AAAA** | non utilisé | — | même chose avec l'**IPv6** du serveur, si elle existe |
| **CNAME** | `app` (et `admin`, `entreprise`) → **cible `….up.railway.app` affichée par Railway** lors de l'ajout du domaine personnalisé | selon l'assistant de domaine de hPanel | facultatif (`admin` → `app.<domaine>` si même serveur) |
| **TXT** | **`_railway-verify.<sous-domaine>`** avec le jeton affiché par Railway (sans lui, le domaine répond 404 et aucun certificat n'est émis) | selon hPanel | SPF / DKIM / DMARC de l'expéditeur Brevo (valeurs dans Brevo › Expéditeurs et domaines) |
| **MX** | — | — | `inbox.<domaine>` → serveurs Brevo Inbound, **uniquement** si les newsletters entrantes sont utilisées |

**HTTPS** : Railway émet les certificats des domaines personnalisés après vérification ; sur VPS, Caddy
(`compose.prod.yml`) obtient et renouvelle automatiquement le certificat de `DOMAINE_APP` (ports 80 et 443
ouverts) — le `Caddyfile` actuel ne déclare **que ce domaine** ; sur Hostinger Web / Cloud, le certificat est géré
par hPanel. Les e-mails d'expédition Brevo s'authentifient par TXT, indépendamment de l'hébergement de l'application.

**Variables à aligner sur les noms retenus** : `PUBLIC_FRONTEND_URL`, `APP_URL`, `FRONTEND_URL`,
`FRONTEND_PUBLIC_URL`, `BACKEND_PUBLIC_URL`, `CORS_ORIGINS`, `PRODUCTION_HOSTS`, `URL_ESPACE_APP`,
`URL_ESPACE_ADMIN`, `URL_ESPACE_ENTREPRISE`, `BASCULE_ESPACES`, `SHOPIFY_WEBHOOK_BASE_URL`,
`MOLLIE_CONNECT_REDIRECT`, `TEAMS_APP_HOST`, `DOMAINE_APP` (VPS) — et les adresses de retour OAuth déclarées chez
Google, Microsoft et TheSustain (`https://app.<domaine>/login`).

---

## 8. Installation, configuration et utilisation

Toutes les commandes ci-dessous figurent dans les fichiers du dossier (scripts, Dockerfiles, CI, `package.json`).

### 8.1 Prérequis

| Pour | Il faut |
|---|---|
| Développement local (recommandé) | Docker avec Docker Compose ; sous Windows, Docker Desktop et PowerShell |
| Tests backend hors Docker | Python 3.11 ; accès à l'index privé `https://d33sy5i8bnduwe.cloudfront.net/simple/` (paquet `emergentintegrations`) |
| Interfaces hors Docker | Node.js 20 ; Yarn (`zayado-frontend`) ; npm (`zayado-admin`, `zayado-entreprise`) |
| Service WhatsApp hors Docker | Node.js ≥ 18 et Chromium |

### 8.2 Variables d'environnement

```bash
cp infrastructure_securite/docker/.env.example infrastructure_securite/docker/.env   # puis compléter
```

- **Obligatoires** : `JWT_SECRET` (sinon l'API refuse de démarrer hors `ENV=dev`), `DATABASE_URL`
  (fourni par Compose en développement), `FERNET_KEY` (secrets chiffrés en base).
- `FERNET_KEY` ne doit **jamais** être régénérée en production : les secrets déjà chiffrés deviendraient
  illisibles (`docs/infrastructure-securite/DIAGNOSTIC-FERNET.md`). En développement, une clé propre au poste suffit.
- Les autres variables activent des intégrations facultatives (§6). Le fichier `.env` est ignoré par Git.

### 8.3 Lancement en développement

**Windows (Docker Desktop)** — crée `.env` s'il manque, choisit des ports libres, importe l'export de la base au
premier démarrage s'il est présent, puis ouvre l'application :

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1
powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1 -Reconstruire   # après modification du code des interfaces ou des dépendances
powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1 -SansImport     # base vide
```

**Linux / macOS** :

```bash
docker compose -f infrastructure_securite/docker/compose.dev.yml up --build
# avec import de l'export de la base (fichier local bases_de_donnees/schemas/archives/u143413726_zayado_ai.sql, ignoré par Git) :
docker compose -f infrastructure_securite/docker/compose.dev.yml -f infrastructure_securite/docker/compose.dump-local.yml up --build
# services facultatifs :
docker compose -f infrastructure_securite/docker/compose.dev.yml --profile whatsapp --profile cache up --build
```

| Adresse locale (ports par défaut, modifiables dans `.env`) | Service |
|---|---|
| `http://localhost:8080` (`PORT_APP`) | application principale |
| `http://localhost:8081` (`PORT_ADMIN`) | administration |
| `http://localhost:8082` (`PORT_ENTREPRISE`) | entreprise |
| `http://localhost:8001/api/` (`PORT_API`) | API (code monté, rechargement automatique) |
| `http://localhost:8025` (`PORT_MAIL`) | Mailpit (e-mails capturés) |
| `127.0.0.1:3306` | MariaDB de développement |

### 8.4 Tests et vérifications

```bash
bash infrastructure_securite/ci/verifier_local.sh                 # tests backend + inventaire + Compose (comme la CI)
cd backend/zayado-backend && python -m pytest tests                # tests backend (SQLite jetable)
ZAYADO_TEST_DATABASE_URL=mysql+aiomysql://<utilisateur>:<mot_de_passe>@<hôte>:3306/<base_de_test> python -m pytest tests   # même suite sur MariaDB (base dédiée aux tests)
python tests/reference/inventaire.py --verifier                    # routes, tables, modules, variables inchangés
node outils_dev/verifier_frontends.mjs                             # aucune interface n'importe une autre
bash infrastructure_securite/ci/demarrage.sh                       # démarrage complet Docker et santé
bash infrastructure_securite/ci/verifier_images.sh <image> …       # aucun secret dans les images
```

Interfaces : `yarn typecheck`, `yarn vitest run`, `yarn build` (dans `frontend/zayado-frontend`) ;
`npm run typecheck`, `npm run build`, `npx vitest run --root ../paquets` (dans `frontend/zayado-admin`) ;
`npm run typecheck`, `npm run build` (dans `frontend/zayado-entreprise`) ; `npm run lint` / `yarn lint` (oxlint).

### 8.5 Compilation de production

Les images se construisent **depuis la racine du dépôt** :

```bash
docker build -f backend/zayado-backend/Dockerfile -t zayado-api .
docker build -f frontend/zayado-frontend/Dockerfile -t zayado-frontend .
docker build -f frontend/zayado-admin/Dockerfile -t zayado-admin .
docker build -f frontend/zayado-entreprise/Dockerfile -t zayado-entreprise .
docker build -f services_externes/whatsapp/service/Dockerfile -t zayado-whatsapp .
docker build -f bases_de_donnees/sauvegardes/Dockerfile -t zayado-sauvegardes .
```

### 8.6 Démarrage en production (ordre)

1. `python -m bases_de_donnees.migrer` (une fois, avant le trafic) ;
2. API : `python demarrer.py` dans `backend/zayado-backend` avec `RUN_CRONS=0 RAPPELS_ABONNEMENT=0 VISION_WEEKLY_EMAIL=0` ;
3. **un seul** worker : même commande avec ces variables à `1` ;
4. interfaces (nginx), WhatsApp, sauvegardes.

---

## 9. Déploiement et exploitation

Aucun déploiement n'a été effectué pour rédiger cette section. Les informations propres aux hébergeurs viennent
de leurs documentations officielles consultées le 2026-11-27 (liens en fin de section).

**Contrainte commune** : le backend est en **Python** (FastAPI). Il ne s'exécute ni dans un environnement
« Node.js uniquement », ni sans processus permanent (tâches de fond du worker, service WhatsApp avec Chromium et
session persistante).

### 9.1 Railway

**Compatibilité** : compatible (production actuelle selon la documentation du dépôt).

**État** :
- en production (ancienne arborescence), chaque service est construit par son `Dockerfile` et réglé par un
  `railway.json` (`archives/deploiement-ancien/*.railway.json` en conserve une copie : constructeur `DOCKERFILE`,
  contrôle de santé `/api/` ou `/`, redémarrage `ON_FAILURE` × 10) ;
- **Railway ne lit plus les `railway.json` à partir du 2026-12-01** : avant cette date, vérifier dans le tableau de
  bord de chaque service que le chemin du Dockerfile, le contrôle de santé et la politique de redémarrage y sont
  bien renseignés, ou appliquer l'IaC ;
- `.railway/railway.ts` décrit la nouvelle arborescence ; il n'est **pas appliqué**.

**Services décrits par `railway.ts`**

| Service | Dockerfile (`RAILWAY_DOCKERFILE_PATH`) | Port | Santé | Instances | Domaine |
|---|---|---|---|---|---|
| `zayado-api` | `backend/zayado-backend/Dockerfile` (pré-déploiement : `python -m bases_de_donnees.migrer`) | 8001 | `/api/` | 1 | privé |
| `zayado-worker` | idem, `RUN_CRONS=1` | 8002 | `/api/` | **1 obligatoirement** | privé |
| `zayado-frontend` | `frontend/zayado-frontend/Dockerfile` | variable `PORT` | `/` | — | `app.zayado.net` (production) |
| `zayado-admin` | `frontend/zayado-admin/Dockerfile` | `PORT` | `/` | — | aucun (avant recette) |
| `zayado-entreprise` | `frontend/zayado-entreprise/Dockerfile` | `PORT` | `/` | — | aucun (avant recette) |
| `whatsapp` | `services_externes/whatsapp/service/Dockerfile` | 3000 | `/health` | — | privé, volume `/data` (1 Go) |
| `sauvegardes` | `bases_de_donnees/sauvegardes/Dockerfile` | — | — | tâche planifiée | — |
| `MySQL`, `Redis` | services Railway | — | — | — | privé |

**Commandes (Railway CLI)** : `railway config plan --out railway-plan.json` (aperçu, cité dans `railway.ts`),
puis `railway config apply` **uniquement après validation**.

**Points de configuration**
- **Port** : les interfaces écoutent sur `$PORT` (modèle nginx) ; l'API lit `$PORT` (`demarrer.py`).
- **Réseau privé** : `BACKEND_URL=http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001` ; l'API écoute en
  IPv4 + IPv6 pour le réseau privé.
- **Variables secrètes** : saisies dans Railway (jamais dans `railway.ts`).
- **Domaines** : ajouter le domaine au service, puis créer chez le registraire le **CNAME** et le **TXT**
  `_railway-verify.<sous-domaine>` affichés par Railway.
- **Fichiers persistants** : volume pour WhatsApp seulement ; les fichiers téléversés sont chez Emergent.
- **Base et migrations** : commande de pré-déploiement de `zayado-api`. **Incohérence à trancher** :
  `railway.ts` crée une base MySQL Railway, alors que `docs/infrastructure-securite/` indique que la production
  utilise une base MariaDB Hostinger existante.
- **Tâche planifiée** : planification de `sauvegardes` (`15 2 * * *`, UTC) à régler dans le tableau de bord
  (non couverte par `railway.ts`, d'après son en-tête).
- **Logs / redémarrage** : journaux et redéploiement dans le tableau de bord ou la CLI Railway ; les Dockerfiles
  portent un `HEALTHCHECK`.

### 9.2 Hostinger Web / Cloud (application Node.js)

**Compatibilité : non compatible pour l'application complète. Non recommandé.**

| Besoin du projet | Offre Node.js Web App (documentation Hostinger) | Verdict |
|---|---|---|
| API Python (FastAPI) | frameworks Node.js uniquement ; Python réservé aux VPS | **incompatible** |
| Processus permanents (worker, boucles de fond) | les applications s'arrêtent après une période sans trafic | **incompatible** |
| Service WhatsApp (Chromium, session sur disque) | non documenté | non vérifiable, peu probable |
| Interfaces Vite / React | supportées (sortie statique) | les interfaces appellent l'API par le chemin relatif `/api` (`frontend/paquets/noyau-api`, `kairosApi.js`) et comptent sur le relais nginx ; la documentation Hostinger ne décrit pas de relais `/api` vers une API hébergée ailleurs : **non vérifiable**, et sans ce relais il faudrait modifier le code |
| Base MariaDB | la base mutualisée Hostinger existante peut rester la base du projet (déjà le cas d'après la documentation du dépôt) | compatible comme base, à condition d'autoriser l'accès distant depuis l'hébergeur de l'API |

Plans concernés (si un usage futur le permettait) : Business Web Hosting et Cloud Startup / Professional /
Enterprise / Enterprise Plus ; Node.js 18, 20, 22, 24 ; déploiement depuis GitHub / GitLab, archive ou modèle.

### 9.3 Hostinger VPS (Docker) — procédure préparée dans le dépôt

**Compatibilité** : compatible. C'est la cible documentée dans `docs/infrastructure-securite/DEPLOIEMENT-HOSTINGER.md`
et `MIGRATION-RAILWAY-HOSTINGER.md` (taille conseillée par cette documentation : 2 vCPU / 8 Go).

**Prérequis** : VPS Ubuntu avec Docker et Docker Compose (Hostinger propose un modèle de VPS « Docker » avec
docker-ce et docker-compose préinstallés) ; dépôt cloné sur le serveur ; base MariaDB existante joignable.

**Étapes (commandes du dépôt)**

```bash
cp infrastructure_securite/docker/.env.production.example infrastructure_securite/docker/.env   # chmod 600 ; mêmes valeurs que Railway, même FERNET_KEY
bash infrastructure_securite/deploiement/deployer.sh controler          # pré-contrôles seulement
bash infrastructure_securite/deploiement/deployer.sh demarrer           # contrôles + démarrage SANS tâches de fond
bash infrastructure_securite/deploiement/deployer.sh activer-worker --railway-arrete   # tâches de fond, une seule instance
bash infrastructure_securite/deploiement/deployer.sh etat               # état et santé
bash infrastructure_securite/deploiement/deployer.sh sauvegarder        # sauvegarde immédiate
bash infrastructure_securite/deploiement/deployer.sh mettre-a-jour      # reconstruction + redémarrage
bash infrastructure_securite/deploiement/deployer.sh comparer-variables <fichier>   # variables Railway absentes du .env
```

`deployer.sh` vérifie les variables, les droits du `.env`, l'empreinte de `FERNET_KEY` (comparée à
`EMPREINTE_FERNET_ATTENDUE`) et la lisibilité des secrets chiffrés en base, en lecture seule.

**Ce que fournit `compose.prod.yml`** : Caddy (ports 80 / 443, HTTPS automatique pour `DOMAINE_APP`), API,
worker, `zayado-frontend`, WhatsApp, sauvegardes, serveur MariaDB de **test de restauration**, Redis (profil).
**Manque** : `zayado-admin`, `zayado-entreprise` et leurs domaines dans le `Caddyfile` (§10).

**DNS** : enregistrements **A** (et **AAAA** si IPv6) des sous-domaines retenus vers l'IP du VPS (hPanel ›
VPS). **Pare-feu** : n'ouvrir que 22 (SSH), 80 et 443 ; MariaDB de développement et services internes ne sont pas
publiés par `compose.prod.yml`. **Redémarrage** : politiques `restart` de Compose. **Logs** :
`docker compose -f infrastructure_securite/docker/compose.prod.yml logs <service>`.

**Différences avec Hostinger Web / Cloud** : accès root, Python, Docker, processus permanents, volumes, ports et
reverse proxy maîtrisés ; en contrepartie, mises à jour système, sécurité et sauvegardes à la charge de l'exploitant.

### 9.4 Serveur Linux classique (« serveur Node.js »)

**Compatibilité** : compatible à condition d'installer **aussi Python 3.11** — Node.js seul ne suffit pas
(l'API est en Python ; Node ne sert qu'à compiler les interfaces et à exécuter le service WhatsApp).

**Option A — Docker Compose (recommandée, c'est la configuration testée)** : procédure §9.3 à l'identique, sur
tout serveur Linux avec Docker (le script `deployer.sh` n'est pas propre à Hostinger, hormis le contrôle de la
base existante).

**Option B — sans Docker (non outillée dans le dépôt)** : reprendre exactement ce que font les Dockerfiles.

```bash
# API et worker (Python 3.11) — depuis la racine du dépôt
pip install -r backend/zayado-backend/requirements.txt --extra-index-url https://d33sy5i8bnduwe.cloudfront.net/simple/
PYTHONPATH=$PWD:$PWD/backend/zayado-backend python -m bases_de_donnees.migrer
cd backend/zayado-backend && PYTHONPATH=<racine>:<racine>/backend/zayado-backend PORT=8001 python demarrer.py

# Interfaces (Node.js 20)
cd frontend/zayado-frontend && yarn install --network-timeout 600000 && yarn build          # → dist/
cd frontend/zayado-admin && npm install --no-audit --no-fund --legacy-peer-deps && npm run build
cd frontend/zayado-entreprise && npm install --no-audit --no-fund --legacy-peer-deps && npm run build

# WhatsApp (Node.js ≥ 18 + Chromium ; PUPPETEER_EXECUTABLE_PATH vers Chromium)
cd services_externes/whatsapp/service && npm install --omit=dev && node server.js
```

À fournir par l'exploitant (aucun fichier de ce type dans le dépôt) : unités **systemd** ou **PM2** pour l'API,
le worker (une instance), WhatsApp et les sauvegardes ; un **nginx** reprenant `frontend/*/nginx.conf` en
remplaçant `${PORT}`, `${BACKEND_URL}` et `${NGINX_RESOLVER}` (substitués par `envsubst` dans les images) et en
servant chaque `dist/` ; `config.js` des interfaces admin / entreprise (écrit au démarrage par
`10-config.envsh`) ; certificats (Certbot ou équivalent), pare-feu (22, 80, 443), sauvegardes
(`python -m bases_de_donnees.sauvegardes.sauvegarde sauvegarder`, planifiée par cron).

### 9.5 Comparaison

| Critère | Railway | Hostinger Web / Cloud | Hostinger VPS / serveur Linux |
|---|---|---|---|
| Configuration serveur | aucune (conteneurs gérés) | aucune | complète, à la charge de l'exploitant |
| Gestion Node.js | dans les images Docker | gérée (18 à 24) | installée par l'exploitant ou dans les images |
| Python (API) | oui (Dockerfile) | **non** | oui |
| Déploiement Git | oui (dépôt GitHub relié) | oui (GitHub / GitLab) | `git pull` + `deployer.sh mettre-a-jour` |
| Gestion DNS | CNAME + TXT de vérification | assistant hPanel | A / AAAA vers l'IP |
| Sous-domaines | un domaine par service | un par application | autant que le reverse proxy en déclare |
| Variables d'environnement | tableau de bord / IaC | panneau de l'application | fichier `.env` (600) |
| Stockage persistant | volumes | non documenté | volumes Docker / disque |
| WebSockets / SSE | SSE utilisé par l'application ; aucun WebSocket entrant nécessaire | non documenté | SSE à laisser non mis en tampon (`X-Accel-Buffering: no` déjà envoyé) |
| Tâches de fond | service worker permanent + tâche planifiée | **non** (arrêt sans trafic) | conteneur worker / systemd |
| Gestion des processus | Railway (redémarrage, santé) | Hostinger (redémarrage en cas de plantage) | Compose `restart` / systemd / PM2 |
| Reverse proxy | Railway + nginx des interfaces | Hostinger | Caddy (`compose.prod.yml`) ou nginx |
| Maintenance | faible | faible | élevée (système, sécurité, sauvegardes) |

### 9.6 Scénarios de déploiement recommandés

| Scénario | Répartition | Services | Domaines | Contraintes |
|---|---|---|---|---|
| **Économique** | un VPS : toute la pile en Docker Compose ; base MariaDB Hostinger existante | API, worker, `zayado-frontend`, WhatsApp, sauvegardes | `app.` | admin et entreprise restent servis par l'interface principale (`/admin`, `/entreprise`) |
| **Équilibré** | un VPS ou Railway ; les 3 interfaces séparées | + `zayado-admin`, `zayado-entreprise` | `app.`, `admin.`, `entreprise.` | compléter `compose.prod.yml` et le `Caddyfile` (VPS) ou appliquer `railway.ts` ; `BASCULE_ESPACES` après recette |
| **Évolutif** | idem + plusieurs instances d'API | + Redis réellement utilisé, stockage de fichiers maîtrisé, environnement de recette | + `staging-app.` (facultatif) | aujourd'hui l'API doit rester à 1 instance (caches et limites en mémoire) ; Redis n'est pas branché dans le code |

Aucun coût n'est indiqué : le dossier ne contient pas de données tarifaires vérifiables.

**Sources hébergeurs** :
[Railway — Infrastructure as Code](https://docs.railway.com/infrastructure-as-code) ·
[Railway — domaines](https://docs.railway.com/networking/domains/working-with-domains) ·
[Railway — tâches planifiées](https://docs.railway.com/reference/cron-jobs) ·
[Railway — volumes](https://docs.railway.com/reference/volumes) ·
[Hostinger — Node.js Web App](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) ·
[Hostinger — documentation Node.js](https://docs.hostinger.com/node.js/overview) ·
[Hostinger — langages supportés](https://www.hostinger.com/support/10095713-is-magento-supported-at-hostinger/) ·
[Hostinger — modèle de VPS Docker](https://www.hostinger.com/support/?p=633)

---

## 10. Maintenance et recommandations techniques

### 10.1 Opérations de maintenance (outillées dans le dépôt)

| Opération | Commande / outil |
|---|---|
| Migrations de schéma | `python -m bases_de_donnees.migrer` (idempotent ; `AUTO_MIGRATION=0` coupe la réparation automatique) |
| Sauvegarde, liste, test de restauration | `python -m bases_de_donnees.sauvegardes.sauvegarde sauvegarder \| lister \| tester` |
| Restauration | `… restaurer <clé> <base_cible>` (serveur de restauration) ; `… restaurer-production <clé>` exige `CONFIRMER_RESTAURATION_PRODUCTION=oui` |
| Contrôle de `FERNET_KEY` (lecture seule) | `infrastructure_securite/securite/diagnostic_fernet.py` (`DIAGNOSTIC-FERNET.md`) |
| Clés Web Push | `infrastructure_securite/securite/generer_cles_vapid.py` |
| Non-régression | `bash infrastructure_securite/ci/verifier_local.sh` |
| Changement voulu des routes / tables | `python tests/reference/inventaire.py --mettre-a-jour` (puis documenter dans `docs/AUDIT-REFONTE-2026-06.md`) |
| Santé | `GET /api/` (API), `GET /` (interfaces), `GET /health` (WhatsApp) |

### 10.2 Points à traiter avant une mise en production (constatés, **non corrigés**)

1. **Railway, 2026-12-01** : les `railway.json` de la production cessent d'être lus ; vérifier les réglages de
   chaque service dans le tableau de bord ou appliquer l'IaC.
2. **Enregistrer la restructuration dans Git** : le dossier diffère fortement du dernier commit ; tant qu'elle
   n'est pas commitée, ni la CI ni un hébergeur relié au dépôt ne la voient.
3. **Base de données** : trancher entre la base MySQL Railway de `railway.ts` et la base MariaDB Hostinger décrite
   dans `docs/infrastructure-securite/`.
4. **Déploiement VPS incomplet** : ajouter `zayado-admin` et `zayado-entreprise` à `compose.prod.yml` et leurs
   domaines au `Caddyfile` avant d'activer `BASCULE_ESPACES`.
5. **Documentation de l'API publique** : `/docs`, `/redoc` et `/openapi.json` sont accessibles sans connexion
   (`FastAPI` par défaut) ; les désactiver ou les protéger en production.
6. **Builds non reproductibles** : aucun `yarn.lock` / `package-lock.json` dans `zayado-frontend` et
   `zayado-admin` ; versions de Node, Yarn et npm non figées.
7. **Une seule instance d'API et de worker** : caches, limites de connexion et boucles de fond sont en mémoire
   (Redis déclaré mais non utilisé).
8. **Stockage des fichiers dépendant d'Emergent** en production : prévoir une alternative si ce prestataire change.
9. **Tests de bout en bout absents** : `tests/e2e/` est vide malgré la configuration Playwright.
10. **Paiements** : le mode « clés en base » (`USER_BD_PAIEMENT_KEYS=true`) reste conditionné au diagnostic
    `FERNET_KEY` ; Stripe n'est pas déployé ; Stripe Connect, remboursements et rapprochement sont absents.
11. **Conditions d'utilisation** : la page de connexion n'a plus de case d'acceptation ; Google, Microsoft et le
    lien magique peuvent y créer un compte. Recueillir l'accord ailleurs (par exemple à l'onboarding) si nécessaire.
12. **Fichiers sans rôle à la racine** : `p4.png` et `Claude outputs/` (captures de sessions de travail) ; les
    ignorer ou les retirer avant commit. `.emergent/`, `memory/`, `test_reports/` sont des restes de
    l'environnement Emergent.
13. **Valeur par défaut de CORS** : `CORS_ORIGINS` vaut `http://localhost:3000` si absente ; la renseigner en
    production si des appels inter-domaines sont un jour nécessaires.

### 10.3 Informations non vérifiables depuis le dossier

- domaines achetés, enregistrements DNS existants, cibles Railway, IP des serveurs ;
- variables réellement renseignées sur Railway, et la `FERNET_KEY` de production ;
- configuration réelle des services Railway en production (Dockerfile, santé, redémarrage, base utilisée) ;
- existence et configuration de la boutique Shopify, des comptes Mollie, Stripe, Brevo, Google, Microsoft,
  TheSustain ;
- comportement de l'offre Node.js de Hostinger pour les ports, WebSockets, tâches de fond et stockage (absent de
  sa documentation).

---

## 11. Documentation détaillée

| Sujet | Document |
|---|---|
| Architecture cible et plan de migration | `docs/architecture/ARCHITECTURE-CIBLE.md`, `ADR-001-modular-monolith.md`, `ARCHITECTURE.md`, `AUDIT-ARBORESCENCE-PHYSIQUE.md` |
| Séparation des interfaces (app, admin, entreprise) | `docs/architecture/SEPARATION-FRONTENDS.md`, `INVENTAIRE-ENTREPRISE-PRO.md` |
| Paiements | `docs/backend-zayado/PAIEMENTS-DIAGNOSTIC.md`, `PAIEMENTS-CONFIGURATION.md` |
| Offres et fonctionnalités par offre | `docs/backend-zayado/FONCTIONNALITES-PAR-OFFRE.md` |
| Base de données | `docs/bases-de-donnees/README.md`, `INVENTAIRE-TABLES.md` |
| Infrastructure, déploiement, retour arrière | `docs/infrastructure-securite/README.md`, `LOCAL-DOCKER-DESKTOP.md`, `DEPLOIEMENT-HOSTINGER.md`, `MIGRATION-RAILWAY-HOSTINGER.md`, `DEPLOIEMENT-RAILWAY.md`, `CHECKLIST-DEPLOIEMENT-RAILWAY.md`, `DIAGNOSTIC-FERNET.md` |
| Notifications | `docs/services-partages/NOTIFICATIONS.md` |
| Espace Entreprise | `docs/visionact/GUIDE-ESPACE-ENTREPRISE.md` |
| Journal des lots de la refonte | `docs/AUDIT-REFONTE-2026-06.md` |
| Boutique Shopify | `frontend/shopify/README.md` |
