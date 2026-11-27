# 02 — Backend Zayado

Un seul backend FastAPI (`backend/server.py`, Railway) sert Zayado **et** VisionAct. La partie Zayado
regroupe les contextes suivants (déclarés dans `backend/modules_registre.py`) :

| Contexte | Modules | Responsabilité |
|---|---|---|
| `offres_facturation` | `commerce_ext.py`, `prix_ext.py` (+ codes promo et parrainage dans `server.py`) | Offres, abonnements, droits d'accès payants, commandes, paiements Mollie, grille de prix |
| `marketplace` | `part2_ext.py`, `shopify_ext.py`, `vendeur_dokan_ext.py`, `boutique_installation_ext.py` | Vendeurs, produits, commandes Shopify, commissions et reversements, installation de la boutique |
| `acquisition_marketing` | `tunnel_zayado_ext.py`, `newsletters_ext.py`, `emails_ia_ext.py`, `journal_ext.py`, `carrousel_ext.py`, `marque_ext.py` (+ leads dans `server.py`) | Tunnel de vente Zayado, newsletters, Journal, marque |
| `reprise_cession` | `reprise_conseil_ext.py`, `cession_ext.py`, `routers/partenaires_financement.py` | Accompagnement à la reprise et à la cession, Conseil des 5, partenaires de financement |
| `administration` | `admin_plus_ext.py`, `app_logs_ext.py`, `diagnostics_ext.py` (+ `routers/admin_tunnels.py`) | Console admin, journaux applicatifs, diagnostics de la plateforme |

Référence fonctionnelle : [FONCTIONNALITES-PAR-OFFRE.md](FONCTIONNALITES-PAR-OFFRE.md).
Paiements : [PAIEMENTS-DIAGNOSTIC.md](PAIEMENTS-DIAGNOSTIC.md) (audit) et [PAIEMENTS-CONFIGURATION.md](PAIEMENTS-CONFIGURATION.md) (Mollie / Stripe, source des clés).

**Point à corriger** : `reprise_conseil_ext.py` contient aussi le choix du modèle IA selon l'offre
(`_client_llm`). Une dizaine de modules VisionAct en dépendent donc. Ce choix doit rejoindre le service
IA (bloc 06), au lot 5 de l'ADR-001.
