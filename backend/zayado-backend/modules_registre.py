"""Registre des modules métier du backend (Modular Monolith).

Avant : server.py enchaînait 58 paires « from x_ext import install_x » + « install_x(globals()) ».
L'ordre d'installation était implicite et aucun module n'était rattaché à un domaine métier.

Ici, chaque module est déclaré UNE fois, avec le contexte métier (bounded context) auquel il
appartient. Le comportement est strictement identique : mêmes modules, même ordre, même
`install_x(globals())`. Ce registre sert de base aux garde-fous d'architecture
(tests/test_architecture.py) et à la migration progressive décrite dans
docs/architecture/ADR-001-modular-monolith.md.

L'ORDRE COMPTE : un module peut lire, à son installation, un symbole publié par un module
installé avant lui (ex. `notifier`, `_acces_actif`). Ne pas trier cette liste.
"""
from __future__ import annotations

import importlib
from dataclasses import dataclass

# Contextes métier réels de Zayado (voir ADR-001 §3). La clé est stable : elle est utilisée
# par le garde-fou d'architecture et par la documentation.
CONTEXTES: dict[str, str] = {
    "identite_acces": "Connexion, SSO, suspension de comptes, espace Perso/Pro (résolution du tenant), compte démo",
    "organisation_entreprise": "Organisation du client, équipe, collaborateurs, Espace Entreprise (SheetFlow, Drive)",
    "offres_facturation": "Offres, abonnements, droits d'accès payants, commandes et paiements Mollie, grille de prix",
    "pilotage_perso": "Cœur produit : Vision Board, Copilote, objectifs, tâches, victoires, revue, documents",
    "bien_etre": "Mindset, rituels, pauses, diagnostic d'équilibre",
    "ma_foi": "Ma Foi (TheSustain) : données personnelles, mur de prière, cercle",
    "reprise_cession": "Accompagnement Zayado à la reprise et à la cession d'entreprise, Conseil des 5",
    "radar": "Radar VisionAct : signaux du marché local, prospects (Apollo)",
    "agents_ia": "Agent Business, « Mes agents », missions d'agents",
    "marketplace": "Vendeurs, produits, commandes Shopify, espace vendeur, installation de la boutique",
    "acquisition_marketing": "Tunnel Zayado, newsletters, e-mails IA, Journal, carrousel login, marque",
    "notifications": "Cloche, Web Push, canaux WhatsApp/Telegram, relances, actualité du matin, relance onboarding",
    "integrations": "Connexions externes : jeton Shopify, coffre des connexions, Trello, Teams, CRM",
    "administration": "Console admin, journaux applicatifs, diagnostics de la plateforme",
}


# Les 7 blocs de l'arborescence globale (README.md, ADR-001 §9). Chaque contexte métier du backend
# appartient à UNE application ; la séparation de VisionAct se fait d'abord dans le code (choix du
# 2026-11-17), le déploiement et la base restant communs tant que la frontière n'est pas propre.
APPLICATIONS: dict[str, str] = {
    "zayado": "02 — Backend Zayado : offres, paiements, marketplace, acquisition, reprise, administration",
    "visionact": "03 — VisionAct : l'application app.zayado.net (pilotage, Vision Board, Copilote, entreprise…)",
    "services_partages": "05 — Services partagés : identité, SSO, rôles, notifications",
    "services_externes": "06 — Services externes : connecteurs vers les fournisseurs",
}

APPLICATION_DU_CONTEXTE: dict[str, str] = {
    "offres_facturation": "zayado", "marketplace": "zayado", "acquisition_marketing": "zayado",
    "reprise_cession": "zayado", "administration": "zayado",
    "pilotage_perso": "visionact", "bien_etre": "visionact", "ma_foi": "visionact", "agents_ia": "visionact",
    "organisation_entreprise": "visionact", "radar": "visionact",
    "identite_acces": "services_partages", "notifications": "services_partages",
    "integrations": "services_externes",
}

# Tables encore déclarées dans server.py (le noyau historique) : contexte propriétaire de chacune.
# Les tables des modules ont pour propriétaire le contexte de leur module. Sert à l'inventaire
# des bases (docs/bases-de-donnees) et à la future séparation de la base VisionAct.
CONTEXTE_DES_TABLES_DU_NOYAU: dict[str, str] = {
    "users": "identite_acces", "login_tokens": "identite_acces",
    "user_connections": "integrations",
    "leads": "acquisition_marketing", "accueil_choix": "acquisition_marketing", "roadmap_public": "acquisition_marketing",
    "promo_codes": "offres_facturation", "referrals": "offres_facturation",
    "vision_profiles": "pilotage_perso", "vision_objectifs": "pilotage_perso", "vision_taches": "pilotage_perso",
    "vision_victoires": "pilotage_perso", "vision_checkins": "pilotage_perso", "vision_balance": "pilotage_perso",
    "copilote_decisions": "pilotage_perso", "vision_chat_messages": "pilotage_perso", "saved_articles": "pilotage_perso",
    "vision_board_data": "pilotage_perso", "balance_wheel_data": "pilotage_perso", "vision_roadmap_items": "pilotage_perso",
    "idees": "pilotage_perso", "vision_board_spaces": "pilotage_perso", "revues_hebdo": "pilotage_perso",
    "vision_pouls_business": "pilotage_perso",
}


@dataclass(frozen=True)
class ModuleMetier:
    module: str          # nom du fichier Python (sans .py)
    installeur: str      # fonction install_x(g)
    contexte: str        # clé de CONTEXTES


MODULES: tuple[ModuleMetier, ...] = (
    # ── Partie 2 : auth obligatoire en prod, images IA, marketplace, Qonto ──
    ModuleMetier("part2_ext", "install_part2", "marketplace"),
    # ── Commerce : commandes produits/services, SaaS et paiements Mollie ──
    ModuleMetier("commerce_ext", "install_commerce", "offres_facturation"),
    # Admin › Configuration des paiements : fournisseur actif (Mollie / Stripe), clés Railway ou base chiffrée
    ModuleMetier("paiements_ext", "install_paiements", "offres_facturation"),
    # Tunnel Zayado : capture → Kit (tripwire) → Fast-Track en un clic (mandat Mollie)
    ModuleMetier("tunnel_zayado_ext", "install_tunnel_zayado", "acquisition_marketing"),
    # ── Shopify × vendeurs : commandes par boutique (webhooks signés, synchro, suivi client/vendeur) ──
    ModuleMetier("shopify_ext", "install_shopify", "marketplace"),
    # Espace vendeur façon Dokan : tableau de bord, commission, suivi, reversements
    ModuleMetier("vendeur_dokan_ext", "install_vendeur_dokan", "marketplace"),
    # Catalogue public de la vitrine Martfury (frontend/zayado-marketplace) : produits en ligne, rayons, boutiques
    # Profils de la Marketplace (CLIENT / VENDEUR / ADMIN) sur l'identité Zayado unique, sans toucher users.role
    ModuleMetier("marketplace_acces_ext", "install_marketplace_acces", "marketplace"),
    # Offre : catégories, services, boutiques multiples, clients du vendeur, messagerie directe (option payante)
    ModuleMetier("marketplace_offre_ext", "install_marketplace_offre", "marketplace"),
    # Prise de rendez-vous des services : agenda du vendeur, créneaux, réservation payée avec la commande
    ModuleMetier("marketplace_rdv_ext", "install_marketplace_rdv", "marketplace"),
    ModuleMetier("marketplace_ext", "install_marketplace", "marketplace"),
    # Commandes de la marketplace : panier multi-vendeurs, paiement (fournisseur actif), suivi, ventes des vendeurs
    ModuleMetier("marketplace_commandes_ext", "install_marketplace_commandes", "marketplace"),
    # Espace administrateur de la Marketplace (/espace-admin de la vitrine) : synthèse, puis entités, CMS, Page Builder
    ModuleMetier("marketplace_admin_ext", "install_marketplace_admin", "marketplace"),
    # CMS de la Marketplace (/espace-admin) : bannières, blog, pages (dont pages système), attributs et variantes
    ModuleMetier("marketplace_cms_ext", "install_marketplace_cms", "marketplace"),
    # Page Builder visuel de la Marketplace (/page-builder) : mises en page JSON versionnées, séparées de la rubrique Pages
    ModuleMetier("marketplace_builder_ext", "install_marketplace_builder", "marketplace"),
    # ── Vision+ : victoires, partage public en lecture seule, e-mail du lundi ──
    # Versions des tableaux Vision et garde-fous d'écriture (importé directement par server.py et vision_plus)
    ModuleMetier("vision_protection", "install_vision_protection", "pilotage_perso"),
    ModuleMetier("vision_plus", "install_vision_plus", "pilotage_perso"),
    # Apollo.io → vrais prospects dans le Radar (clé plateforme APOLLO_API_KEY)
    ModuleMetier("apollo_ext", "install_apollo", "radar"),
    # Radar « signaux » : recherches Google locales, pubs prêtes, ventes DVF
    ModuleMetier("radar_signaux", "install_radar_signaux", "radar"),
    # Bien-être & Mindset : carte du jour, parcours 7 jours, carnet, recadrage
    ModuleMetier("mindset_ext", "install_mindset", "bien_etre"),
    # ── Bien-être : rituels persistants, série de jours, courbe d'énergie actionnable ──
    ModuleMetier("rituels_ext", "install_rituels", "bien_etre"),
    # Fichiers : téléversement des photos du mur d'Élan (stockage objet Emergent)
    ModuleMetier("uploads_ext", "install_uploads", "pilotage_perso"),
    # ── Emails IA (admin) : brouillon IA → validation lien / WhatsApp → envoi Brevo ──
    ModuleMetier("emails_ia_ext", "install_emails_ia", "acquisition_marketing"),
    # ── Carrousel de la page login : administrable (slides image/vidéo, upload ou lien) ──
    ModuleMetier("carrousel_ext", "install_carrousel", "acquisition_marketing"),
    # Applications Shopify récentes (Dev Dashboard) : ID + secret client → jeton renouvelé automatiquement
    ModuleMetier("shopify_auth", "install_shopify_auth", "integrations"),
    # Installation de la boutique Shopify en un clic : métachamps, produits, collections, pages, journal, menus
    ModuleMetier("boutique_installation_ext", "install_boutique_installation", "marketplace"),
    ModuleMetier("marque_ext", "install_marque", "acquisition_marketing"),
    # ── Ma Foi (TheSustain) : données personnelles + Mur de prière / Cercle partagés, réels ──
    ModuleMetier("foi_ext", "install_foi", "ma_foi"),
    # ── Canaux du Copilote : Telegram (bot Zayado partagé) et WhatsApp, reliés par utilisateur ──
    ModuleMetier("canaux_ext", "install_canaux", "notifications"),
    ModuleMetier("push_ext", "install_push", "notifications"),
    ModuleMetier("notifications_ext", "install_notifications", "notifications"),
    ModuleMetier("gamification_ext", "install_gamification", "pilotage_perso"),
    # ── Diagnostic d'équilibre (pro / perso / spirituel) : page publique + app, alimente la roue ──
    ModuleMetier("diagnostic_ext", "install_diagnostic", "bien_etre"),
    # ── Relance « Il te reste N questions » le lendemain d'un onboarding interrompu ──
    ModuleMetier("onboarding_ext", "install_onboarding", "notifications"),
    # ── Pack Microsoft Teams généré pour le domaine demandé (avant : fichier absent → 404) ──
    ModuleMetier("teams_ext", "install_teams", "integrations"),
    # ── « Se connecter avec Zayado » pour les applications séparées (app RH entreprise…) ──
    ModuleMetier("sso_ext", "install_sso", "identite_acces"),
    ModuleMetier("sso_config_ext", "install_sso_config", "identite_acces"),   # Admin › Configuration des SSO
    ModuleMetier("email_config_ext", "install_email_config", "notifications"),   # fournisseur d'e-mails global
    ModuleMetier("email_modeles_ext", "install_email_modeles", "notifications"),  # paramètres, templates et journal par application
    # ── Modules livrés sans branchement (Lot 4) : newsletters, coffre de connexions, logs applicatifs ──
    ModuleMetier("newsletters_ext", "install_newsletters", "acquisition_marketing"),
    ModuleMetier("connexions_vault_ext", "install_connexions_vault", "integrations"),
    ModuleMetier("app_logs_ext", "install_app_logs", "administration"),
    ModuleMetier("admin_plus_ext", "install_admin_plus", "administration"),
    # Admin › Prix : les prix saisis en admin s'appliquent au paiement, à la grille et aux fiches Shopify
    ModuleMetier("prix_ext", "install_prix", "offres_facturation"),
    # (install_boutique_installation est déjà appelé plus haut, après shopify_auth : second appel retiré, routes en double)
    # Journal : articles préparés par l'IA (depuis les newsletters reçues) et témoignages clients
    ModuleMetier("journal_ext", "install_journal", "acquisition_marketing"),
    ModuleMetier("rappels_ext", "install_rappels", "bien_etre"),
    ModuleMetier("victoires_ext", "install_victoires", "pilotage_perso"),
    # Revue de la semaine proposée par le Copilote dans le chat, en fin de semaine de travail
    ModuleMetier("revue_auto_ext", "install_revue_auto", "pilotage_perso"),
    ModuleMetier("relances_ext", "install_relances", "notifications"),
    ModuleMetier("actualite_ext", "install_actualite", "notifications"),
    ModuleMetier("organisation_ext", "install_organisation", "organisation_entreprise"),
    # Testez votre projet (reprise, sans IA) + rendez-vous à 5 € + Conseil des 5 + modèle du chat selon l'offre
    ModuleMetier("reprise_conseil_ext", "install_reprise_conseil", "reprise_cession"),
    # Processus (page /app/processus) et Demandes Collaborateurs (page /app/collaborateurs) : modules dédiés
    ModuleMetier("processus_ext", "install_processus", "pilotage_perso"),
    ModuleMetier("demandes_collaborateur_ext", "install_demandes_collaborateur", "organisation_entreprise"),
    # Récupération des données du compte démo (admin) : module dédié
    ModuleMetier("compte_demo_ext", "install_compte_demo", "identite_acces"),
    # Agent Business (chatbot client à la marque de l'utilisateur) : module dédié
    ModuleMetier("agent_business_ext", "install_agent_business", "agents_ia"),
    # État de l'IA et diagnostics des branchements : module dédié
    ModuleMetier("diagnostics_ext", "install_diagnostics", "administration"),
    ModuleMetier("trello_ext", "install_trello", "integrations"),
    ModuleMetier("equipe_collab_ext", "install_equipe_collab", "organisation_entreprise"),  # après Trello : « prendre une idée » crée aussi la carte Trello du coéquipier
    ModuleMetier("pilotage_ext", "install_pilotage", "pilotage_perso"),
    # Où vont mes contacts : Brevo, HubSpot, classeur Google / Excel ou Make (Zayado relie, il ne stocke pas)
    ModuleMetier("crm_ext", "install_crm", "integrations"),
    ModuleMetier("documents_ext", "install_documents", "pilotage_perso"),
    ModuleMetier("espace_pro_ext", "install_espace_pro", "identite_acces"),
    ModuleMetier("entreprise_ext", "install_entreprise", "organisation_entreprise"),
    ModuleMetier("comptes_admin_ext", "install_comptes_admin", "identite_acces"),
    ModuleMetier("sessions_domaines_ext", "install_sessions_domaines", "identite_acces"),
    # Mode maintenance par application (Marketplace, App, Entreprise), réglé dans Zayado Admin, sans redéploiement
    ModuleMetier("maintenance_ext", "install_maintenance", "administration"),
    # Connexion Google / Facebook (OIDC, PKCE) rattachée à l'identité unique, sans fusion automatique risquée
    ModuleMetier("identite_federee_ext", "install_identite_federee", "identite_acces"),
    # Vérification de l'adresse e-mail des inscriptions par mot de passe (lien à usage unique, preuve par autre canal)
    ModuleMetier("verification_email_ext", "install_verification_email", "identite_acces"),
    ModuleMetier("agents_perso_ext", "install_agents_perso", "agents_ia"),
    ModuleMetier("agent_missions_ext", "install_agent_missions", "agents_ia"),
    ModuleMetier("cession_ext", "install_cession", "reprise_cession"),
    ModuleMetier("entreprise_assistant_ext", "install_entreprise_assistant", "organisation_entreprise"),
    ModuleMetier("entreprise_installation_ext", "install_entreprise_installation", "organisation_entreprise"),
    ModuleMetier("entreprise_source_ext", "install_entreprise_source", "organisation_entreprise"),
    # Espace Entreprise × SheetFlow : bases réelles (Google Sheets, Excel OneDrive, Microsoft Lists), pages, commentaires, chrono
    ModuleMetier("entreprise_sheet_ext", "install_entreprise_sheet", "organisation_entreprise"),
)

# Après installation, pour l'introspection et le garde-fou d'architecture (lecture seule) :
# - SYMBOLES_PUBLIES : symboles que chaque module a ajoutés à l'espace partagé de server.py ;
# - SURCHARGES : symboles déjà présents qu'un module a remplacés (couplage caché à réduire).
SYMBOLES_PUBLIES: dict[str, tuple[str, ...]] = {}
SURCHARGES: dict[str, tuple[str, ...]] = {}


def _verifier() -> None:
    vus = set()
    for m in MODULES:
        if m.contexte not in CONTEXTES:
            raise RuntimeError(f"Module {m.module} : contexte inconnu « {m.contexte} »")
        if m.module in vus:
            raise RuntimeError(f"Module {m.module} déclaré deux fois (routes en double)")
        vus.add(m.module)


def installer_modules(g: dict) -> None:
    """Installe chaque module dans l'ordre du registre, exactement comme les anciens appels directs."""
    _verifier()
    for m in MODULES:
        avant = {k: id(v) for k, v in g.items()}
        installeur = getattr(importlib.import_module(m.module), m.installeur)
        installeur(g)
        SYMBOLES_PUBLIES[m.module] = tuple(sorted(k for k in g if k not in avant))
        SURCHARGES[m.module] = tuple(sorted(k for k in avant if k in g and id(g[k]) != avant[k]))


def contexte_de(module: str) -> str | None:
    return next((m.contexte for m in MODULES if m.module == module), None)


def application_de(contexte: str) -> str:
    return APPLICATION_DU_CONTEXTE[contexte]
