"""Non-régression de la migration : routes, permissions, tables, colonnes, modules et intégrations
doivent rester identiques au référentiel `tests/reference/` (pris le 2026-11-18, avant les déplacements).

Un écart voulu (nouvelle route, nouvelle colonne…) se valide en régénérant le référentiel :
  python tests/reference/inventaire.py --mettre-a-jour
et en justifiant le changement dans docs/AUDIT-REFONTE-2026-06.md.
"""
import importlib.util
from pathlib import Path

_CHEMIN = Path(__file__).resolve().parents[3] / "tests" / "reference" / "inventaire.py"
_spec = importlib.util.spec_from_file_location("inventaire_reference", _CHEMIN)
inventaire = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(inventaire)


def test_inventaire_identique_au_referentiel():
    actuel = inventaire.construire()
    # 653 routes d'origine + 5 routes de session entre domaines (2026-11-19, docs/architecture/SEPARATION-FRONTENDS.md)
    # + 6 routes de paiement : configuration des paiements (5) et webhook Stripe (2026-11-20)
    # + 16 routes : profils Marketplace (7) et connexion Google/Facebook (9) (2026-12-05)
    # + 3 routes : vérification de l'adresse e-mail (état, renvoi, confirmation) (2026-12-05)
    # + 2 routes : accès CLIENT Marketplace (liste, retrait / rétablissement) (2026-12-05)
    # + 6 routes : configuration des SSO (4) et utilisateurs Marketplace (2) (2026-12-06)
    # + 5 routes : fournisseur d'e-mails global (config, choix, identifiants ×2, essai) (2026-12-06)
    # + 14 routes : vérification de connexion au fournisseur ; paramètres, templates (versions, aperçu, essai) et journal
    #   des e-mails par application (2026-12-06)
    # + GET /api/fonctionnalites (2026-12-06, MARKETPLACE_ACTIVE_Shopify)
    # + 25 routes : Marketplace — catégories (5), boutiques multiples (8), clients du vendeur (3), option messagerie (4),
    #   messagerie directe (5) (2026-12-06)
    # + 11 routes : prise de rendez-vous des services (créneaux, réservation, agenda, absences, rendez-vous) (2026-12-06)
    # + GET /api/admin/marketplace/synthese (2026-12-07, tableau de bord de /espace-admin)
    # + 11 routes : gestionnaire d'entités de /espace-admin (comptes ×2, boutique ×2, commande ×3, portefeuille,
    #   rendez-vous ×2, agenda vendeur) (2026-12-07)
    # + 38 routes : CMS de /espace-admin (bannières 4, catégories d'articles 4, articles 7, pages 7, attributs 4,
    #   catalogue et variantes 6) et lecture publique /api/cms/* (6) (2026-12-07)
    # + 3 routes : adresse libre (GET /api/cms/adresse), plan du site (GET /api/cms/plan-du-site) et référencement
    #   proposé par l'IA (POST /api/admin/marketplace/cms/ia/seo) (2026-12-07)
    # + 18 routes : Page Builder de la Marketplace (2026-12-08, commit 9f24107 ; référentiel non mis à jour à l'époque)
    # + 6 routes (2026-12-18, corrections de l'audit du 10/12) : versions d'un board Vision (2), test réel de l'IA
    #   (POST /api/admin/diagnostics/ia/tester), mode maintenance par application (GET /api/public/maintenance,
    #   GET et PUT /api/admin/maintenance…)
    # + 1 route (2026-12-19, vitrine Zayado) : recherche globale des contenus publiés (GET /api/cms/recherche)
    # + 9 routes (2026-12-20, tests du 10/12 et retest du 19/12) : fiche prospect (GET/PUT) et suppression confirmée
    #   (DELETE /api/copilote/radar/prospects/{id}), saisie manuelle du CA (POST /api/copilote/pilotage/saisie),
    #   Plan : PATCH action, PATCH/DELETE objectif, DELETE processus ; Page Builder : restauration des paramètres
    #   par défaut (POST /api/admin/marketplace/builder/documents/{cle}/reinitialiser)
    assert len(actuel["routes"]) == 847
    # 107 tables SQLAlchemy + `documents` + `auth_transferts` et `sessions_comptes` (2026-11-19)
    # + `paiements_config` et `paiements_selection` (2026-11-20, configuration des paiements)
    # + marketplace_profils, marketplace_journal, identites_externes, identite_oauth_etats, identite_en_attente (2026-12-05)
    # + verifications_email (2026-12-05, vérification de l'adresse e-mail)
    # + sso_methodes (2026-12-06, configuration des SSO)
    # + email_config (2026-12-06, fournisseur d'e-mails)
    # + email_app_parametres, email_modeles, email_modele_versions, email_journal (2026-12-06, e-mails par application)
    # + marketplace_categories, marketplace_boutiques, marketplace_clients_notes, marketplace_options_vendeur,
    #   marketplace_conversations, marketplace_messages (2026-12-06, offre Marketplace)
    # + marketplace_disponibilites, marketplace_absences, marketplace_rendez_vous (2026-12-06, rendez-vous)
    # + cms_bannieres, cms_categories_articles, cms_articles, cms_pages, cms_versions, marketplace_attributs,
    #   marketplace_fiches_cms, marketplace_variantes (2026-12-07, CMS de /espace-admin)
    # + cms_redirections (2026-12-07, anciennes adresses des pages et articles)
    # + builder_documents, builder_versions (2026-12-08, Page Builder)
    # + vision_board_historique et maintenance_applications (2026-12-18, corrections de l'audit du 10/12)
    assert len(actuel["tables"]) == 147
    ecarts = inventaire.comparer(actuel)
    assert not ecarts, "Écart avec l'inventaire de référence :\n" + "\n".join(ecarts)
