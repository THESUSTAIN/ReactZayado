"""Garde-fous d'architecture du Modular Monolith (ADR-001).

Ces tests ne vérifient pas une fonctionnalité : ils empêchent l'architecture de se dégrader.
Ils fonctionnent comme un cliquet : l'état actuel (dette connue) est accepté, mais
  • toute NOUVELLE dépendance entre contextes métier fait échouer le test ;
  • toute dépendance de la liste qui a disparu doit être retirée de la liste (la dette ne repousse pas).

Une dépendance entre deux modules existe quand un module lit (g["x"] ou g.get("x")) un symbole
qu'un autre module a publié dans l'espace partagé de server.py (vu par modules_registre à l'installation).

Ajouter une dépendance volontairement : l'ajouter à DEPENDANCES_ACCEPTEES avec la raison, dans la même
revue de code, et vérifier qu'elle respecte le sens décrit dans docs/architecture/ADR-001-modular-monolith.md.
"""
import ast
import os
import re

import modules_registre as R

SOCLE = os.path.join(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..")), "services_partages", "socle")

BACKEND = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
_LECTURE = re.compile(r"""\bg\[["']([A-Za-z_0-9]+)["']\](?!\s*=[^=])|\bg\.get\(["']([A-Za-z_0-9]+)["']""")


def _source(module: str) -> str:
    with open(os.path.join(BACKEND, module + ".py"), encoding="utf-8") as f:
        return f.read()


def _graphe_modules() -> dict:
    """module → modules (autres) dont il lit un symbole publié."""
    import server  # noqa: F401 — installe les modules et remplit R.SYMBOLES_PUBLIES

    proprietaire = {}
    for m in R.MODULES:
        for k in R.SYMBOLES_PUBLIES.get(m.module, ()) + R.SURCHARGES.get(m.module, ()):
            proprietaire.setdefault(k, m.module)
    graphe = {}
    for m in R.MODULES:
        lus = {a or b for a, b in _LECTURE.findall(_source(m.module))}
        graphe[m.module] = sorted({proprietaire[k] for k in lus if k in proprietaire and proprietaire[k] != m.module})
    return graphe


def _dependances_contextes() -> set:
    ctx = {m.module: m.contexte for m in R.MODULES}
    return {(ctx[a], ctx[b]) for a, cibles in _graphe_modules().items() for b in cibles if ctx[a] != ctx[b]}


def _cycles_modules() -> set:
    """Composantes fortement connexes (> 1 module) du graphe : chaque ensemble est un cycle."""
    g = _graphe_modules()
    index, bas, pile, sur_pile, res, compteur = {}, {}, [], set(), set(), [0]

    def visiter(v):
        index[v] = bas[v] = compteur[0]
        compteur[0] += 1
        pile.append(v)
        sur_pile.add(v)
        for w in g.get(v, ()):
            if w not in index:
                visiter(w)
                bas[v] = min(bas[v], bas[w])
            elif w in sur_pile:
                bas[v] = min(bas[v], index[w])
        if bas[v] == index[v]:
            comp = []
            while True:
                w = pile.pop()
                sur_pile.discard(w)
                comp.append(w)
                if w == v:
                    break
            if len(comp) > 1:
                res.add(frozenset(comp))

    for v in g:
        if v not in index:
            visiter(v)
    return res


# ─── Dette acceptée à la date de l'ADR-001 (2026-11-17) : cette liste ne doit que RÉTRÉCIR ───
DEPENDANCES_ACCEPTEES = {
    ("acquisition_marketing", "integrations"),
    ("acquisition_marketing", "marketplace"),
    ("acquisition_marketing", "notifications"),
    ("acquisition_marketing", "offres_facturation"),
    ("acquisition_marketing", "reprise_cession"),
    ("administration", "acquisition_marketing"),
    ("administration", "integrations"),
    ("administration", "ma_foi"),
    ("administration", "marketplace"),
    ("administration", "offres_facturation"),
    ("administration", "organisation_entreprise"),
    ("agents_ia", "integrations"),
    ("agents_ia", "notifications"),
    ("agents_ia", "offres_facturation"),
    ("agents_ia", "organisation_entreprise"),
    ("agents_ia", "pilotage_perso"),
    ("agents_ia", "radar"),
    ("agents_ia", "reprise_cession"),
    ("bien_etre", "ma_foi"),
    ("bien_etre", "offres_facturation"),
    ("bien_etre", "radar"),
    ("bien_etre", "reprise_cession"),
    ("identite_acces", "offres_facturation"),
    ("identite_acces", "organisation_entreprise"),
    ("integrations", "pilotage_perso"),
    ("ma_foi", "notifications"),
    ("marketplace", "integrations"),
    ("marketplace", "notifications"),
    ("marketplace", "offres_facturation"),  # 2026-12-02 : commandes marketplace payées via CommerceOrder / traiter_paiement
    ("notifications", "bien_etre"),
    ("notifications", "offres_facturation"),
    ("notifications", "organisation_entreprise"),
    ("notifications", "pilotage_perso"),
    ("notifications", "reprise_cession"),
    ("offres_facturation", "marketplace"),
    ("offres_facturation", "organisation_entreprise"),
    ("organisation_entreprise", "agents_ia"),
    ("organisation_entreprise", "integrations"),
    ("organisation_entreprise", "notifications"),
    ("organisation_entreprise", "offres_facturation"),
    ("organisation_entreprise", "radar"),
    ("organisation_entreprise", "reprise_cession"),
    ("pilotage_perso", "acquisition_marketing"),
    ("pilotage_perso", "marketplace"),
    ("pilotage_perso", "notifications"),
    ("pilotage_perso", "offres_facturation"),
    ("pilotage_perso", "organisation_entreprise"),
    ("pilotage_perso", "reprise_cession"),
    ("radar", "offres_facturation"),
    ("radar", "reprise_cession"),
    ("reprise_cession", "notifications"),
    ("reprise_cession", "offres_facturation"),
}

CYCLES_ACCEPTES = {
    frozenset({"actualite_ext", "apollo_ext", "commerce_ext", "entreprise_ext", "foi_ext", "mindset_ext", "notifications_ext", "organisation_ext", "prix_ext", "relances_ext", "reprise_conseil_ext", "revue_auto_ext", "rituels_ext", "shopify_ext", "vendeur_dokan_ext"}),
    frozenset({"agent_business_ext", "agents_perso_ext"}),
}

SURCHARGES_ACCEPTEES = {
    ("admin_plus_ext", "_activer_parrainage"),
    ("espace_pro_ext", "_acces_actif"),
    ("reprise_conseil_ext", "_client_llm"),
}


def test_registre_couvre_tous_les_modules_installables():
    installables = set()
    for nom in os.listdir(BACKEND):
        if nom.endswith(".py"):
            arbre = ast.parse(_source(nom[:-3]))
            if any(isinstance(n, ast.FunctionDef) and n.name.startswith("install_") for n in arbre.body):
                installables.add(nom[:-3])
    declares = {m.module for m in R.MODULES}
    assert installables - declares == set(), "Module avec install_x() absent de modules_registre.MODULES"
    assert declares - installables == set(), "Module déclaré dans le registre mais introuvable"
    assert len(declares) == len(R.MODULES), "Module déclaré deux fois dans le registre"


def test_chaque_module_appartient_a_un_contexte_connu():
    assert {m.contexte for m in R.MODULES} <= set(R.CONTEXTES)


def test_server_py_ne_installe_plus_de_module_en_direct():
    src = _source("server")
    assert not re.search(r"^install_[a-z_0-9]+\(globals\(\)\)", src, re.M), (
        "Déclarer le module dans modules_registre.MODULES au lieu d'appeler install_x(globals()) dans server.py")


def test_aucune_nouvelle_dependance_entre_contextes():
    actuelles = _dependances_contextes()
    nouvelles = actuelles - DEPENDANCES_ACCEPTEES
    disparues = DEPENDANCES_ACCEPTEES - actuelles
    assert not nouvelles, f"Nouvelles dépendances entre contextes (voir ADR-001 §5) : {sorted(nouvelles)}"
    assert not disparues, f"Dette remboursée, retirer de DEPENDANCES_ACCEPTEES : {sorted(disparues)}"


def test_aucun_nouveau_cycle_entre_modules():
    actuels = _cycles_modules()
    assert actuels - CYCLES_ACCEPTES == set(), f"Nouveau cycle de dépendances : {[sorted(c) for c in actuels - CYCLES_ACCEPTES]}"
    assert CYCLES_ACCEPTES - actuels == set(), f"Cycle supprimé, retirer de CYCLES_ACCEPTES : {[sorted(c) for c in CYCLES_ACCEPTES - actuels]}"


def test_aucune_nouvelle_surcharge_de_symbole():
    actuelles = {(m, k) for m, ks in R.SURCHARGES.items() for k in ks}
    assert actuelles - SURCHARGES_ACCEPTEES == set(), (
        f"Un module remplace un symbole publié par un autre (couplage caché) : {sorted(actuelles - SURCHARGES_ACCEPTEES)}")
    assert SURCHARGES_ACCEPTEES - actuelles == set(), f"Surcharge supprimée, retirer : {sorted(SURCHARGES_ACCEPTEES - actuelles)}"


# ─── Dépendance à l'espace global de server.py (g) : nombre de symboles distincts lus par module ───
# Objectif ADR-001 : 0 partout. Chaque lot qui remplace une lecture de g par un import explicite
# (socle ou contrat d'un autre contexte) DOIT baisser le chiffre ici. Total au 2026-11-17 : 741 → 483.
LECTURES_G_MAX = {
    "part2_ext": 16,
    "commerce_ext": 14,
    "tunnel_zayado_ext": 6,
    "shopify_ext": 9,
    "vendeur_dokan_ext": 8,
    "vision_plus": 21,
    "apollo_ext": 6,
    "radar_signaux": 9,
    "mindset_ext": 12,
    "rituels_ext": 5,
    "uploads_ext": 1,
    "emails_ia_ext": 16,
    "carrousel_ext": 2,
    "shopify_auth": 2,
    "boutique_installation_ext": 6,
    "marque_ext": 5,
    "foi_ext": 5,
    "canaux_ext": 10,
    "push_ext": 1,
    "notifications_ext": 12,
    "gamification_ext": 5,
    "diagnostic_ext": 2,
    "onboarding_ext": 6,
    "teams_ext": 1,
    "sso_ext": 5,
    "newsletters_ext": 5,
    "connexions_vault_ext": 9,
    "app_logs_ext": 4,
    "admin_plus_ext": 25,
    "prix_ext": 10,
    "journal_ext": 17,
    "rappels_ext": 6,
    "victoires_ext": 3,
    "revue_auto_ext": 5,
    "relances_ext": 16,
    "actualite_ext": 15,
    "organisation_ext": 3,
    "reprise_conseil_ext": 11,
    "processus_ext": 1,
    "demandes_collaborateur_ext": 7,
    "compte_demo_ext": 4,
    "agent_business_ext": 5,
    "diagnostics_ext": 7,
    "trello_ext": 7,
    "equipe_collab_ext": 12,
    "pilotage_ext": 15,
    "crm_ext": 6,
    "documents_ext": 5,
    "espace_pro_ext": 9,
    "entreprise_ext": 11,
    "comptes_admin_ext": 4,
    "sessions_domaines_ext": 3,       # api, User, _creer_token (2026-11-19, séparation des frontends)
    "paiements_ext": 4,               # api, app, exiger_role, User (2026-11-20, configuration des paiements)
    "marketplace_ext": 4,             # api, User, VendorProduct, VendorProfile (2026-12-02, vitrine Martfury)
    "marketplace_acces_ext": 3,       # api, User, VendorProfile (2026-12-05, profils CLIENT/VENDEUR/ADMIN)
    "marketplace_offre_ext": 5,       # api, User, VendorProfile, VendorProduct, notifier (2026-12-06 : catégories, services, boutiques, clients, messagerie)
    "marketplace_rdv_ext": 4,         # api, User, VendorProduct, notifier (2026-12-06 : prise de rendez-vous des services)
    "marketplace_admin_ext": 6,       # api, User, MarketplaceLigne, CommerceOrder, _trouver_ou_creer_compte, notifier (/espace-admin)
    "marketplace_cms_ext": 3,         # api, User, VendorProduct (2026-12-07 : CMS de /espace-admin)
    "marketplace_builder_ext": 2,     # api, User (2026-12-08 : Page Builder visuel, module indépendant de Pages)
    "maintenance_ext": 1,             # api (2026-12-18 : mode maintenance par application)
    "identite_federee_ext": 4,        # api, User, _creer_token, _trouver_ou_creer_compte (2026-12-05, Google/Facebook OIDC)
    "verification_email_ext": 5,      # api, User, send_email, _email_wrap, _hash_mdp (2026-12-05, vérification d'e-mail)
    "email_config_ext": 5,            # api, app, exiger_role, User, send_email (2026-12-06, fournisseur d'e-mails)
    "email_modeles_ext": 3,           # api, exiger_role, User (2026-12-06, e-mails par application ; envoi via hooks posés par server)
    "sso_config_ext": 4,              # api, app, exiger_role, User (2026-12-06, Admin › Configuration des SSO)
    "marketplace_commandes_ext": 10,  # api, User, VendorProduct, VendorProfile, CommerceOrder, traiter_paiement, _creer_paiement_commande, _taux_commission_vendeur, notifier, send_email (2026-12-05 : exiger_role remplacé par le profil admin Marketplace)
    "agents_perso_ext": 15,
    "agent_missions_ext": 17,
    "cession_ext": 4,
    "entreprise_assistant_ext": 16,
    "entreprise_installation_ext": 7,
    "entreprise_source_ext": 7,
    "entreprise_sheet_ext": 9,
}

# Symboles du socle : à importer depuis services_partages/socle/, plus jamais à lire dans g.
# Exception : emails_ia_ext, installé par son test avec un espace isolé (tests/test_emails_ia.py).
SYMBOLES_SOCLE = {"Base", "get_db", "async_session", "engine", "utcnow", "new_uuid", "_uid", "_role_courant",
                  "_current_uid", "_current_role", "DEMO_USER_ID"}
LECTURES_SOCLE_ACCEPTEES = {"emails_ia_ext"}


def _lectures_g(module: str) -> set:
    return {a or b for a, b in _LECTURE.findall(_source(module))}


def test_dependance_a_l_espace_global_ne_remonte_pas():
    actuel = {m.module: len(_lectures_g(m.module)) for m in R.MODULES}
    plus = {k: (v, LECTURES_G_MAX.get(k, 0)) for k, v in actuel.items() if v > LECTURES_G_MAX.get(k, 0)}
    moins = {k: (v, LECTURES_G_MAX[k]) for k, v in actuel.items() if k in LECTURES_G_MAX and v < LECTURES_G_MAX[k]}
    assert not plus, f"Nouvelles lectures de g (actuel, max) — importer explicitement à la place : {plus}"
    assert not moins, f"Bravo : baisser LECTURES_G_MAX à la valeur actuelle (actuel, max) : {moins}"


def test_symboles_du_socle_importes_et_non_lus_dans_g():
    fautifs = {m.module: sorted(_lectures_g(m.module) & SYMBOLES_SOCLE) for m in R.MODULES
               if m.module not in LECTURES_SOCLE_ACCEPTEES and _lectures_g(m.module) & SYMBOLES_SOCLE}
    assert not fautifs, f"Importer depuis services_partages.socle (ex. from services_partages.socle.db import Base) au lieu de g[...] : {fautifs}"


def test_le_socle_ne_depend_d_aucun_module_metier():
    interdits = {m.module for m in R.MODULES} | {"server", "modules_registre", "routers", "models", "lib"}
    for nom in os.listdir(SOCLE):
        if not nom.endswith(".py"):
            continue
        with open(os.path.join(SOCLE, nom), encoding="utf-8") as f:
            arbre = ast.parse(f.read())
        for n in ast.walk(arbre):
            mods = [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module or ""] if isinstance(n, ast.ImportFrom) else []
            for mod in mods:
                assert mod.split(".")[0] not in interdits, f"services_partages/socle/{nom} importe {mod} : le socle ne dépend de rien de métier"


def test_server_reexporte_les_objets_du_socle_a_l_identique():
    import server
    from services_partages.socle import contexte, db, temps

    assert server.Base is db.Base and server.get_db is db.get_db and server.async_session is db.async_session
    assert server.engine is db.engine and server.utcnow is temps.utcnow and server.new_uuid is temps.new_uuid
    assert server._uid is contexte.uid_courant and server._current_uid is contexte.current_uid


# ─── Frontières entre applications (arborescence globale, 7 blocs) ───
# VisionAct est séparée d'abord dans le code. Ces dépendances entre applications sont celles qui
# empêchent encore de la déployer seule : la liste ne doit que rétrécir. Sens visé (ADR-001 §9) :
# zayado et visionact → services_partages / services_externes / socle ; visionact → zayado
# uniquement via le contrat des droits d'accès (abonnement) ; zayado → visionact : aucune.
DEPENDANCES_ENTRE_APPLICATIONS_ACCEPTEES = {
    ("services_externes", "visionact"),
    ("services_partages", "visionact"),
    ("services_partages", "zayado"),
    ("visionact", "services_externes"),
    ("visionact", "services_partages"),
    ("visionact", "zayado"),
    ("zayado", "services_externes"),
    ("zayado", "services_partages"),
    ("zayado", "visionact"),
}


def _dependances_applications() -> set:
    app = R.APPLICATION_DU_CONTEXTE
    return {(app[a], app[b]) for a, b in _dependances_contextes() if app[a] != app[b]}


def test_chaque_contexte_appartient_a_une_application():
    assert set(R.APPLICATION_DU_CONTEXTE) == set(R.CONTEXTES)
    assert set(R.APPLICATION_DU_CONTEXTE.values()) <= set(R.APPLICATIONS)


def test_aucune_nouvelle_dependance_entre_applications():
    actuelles = _dependances_applications()
    nouvelles = actuelles - DEPENDANCES_ENTRE_APPLICATIONS_ACCEPTEES
    disparues = DEPENDANCES_ENTRE_APPLICATIONS_ACCEPTEES - actuelles
    assert not nouvelles, f"Nouvelle dépendance entre applications (bloque la séparation de VisionAct) : {sorted(nouvelles)}"
    assert not disparues, f"Frontière nettoyée, retirer de la liste : {sorted(disparues)}"


def test_chaque_table_a_une_application_proprietaire():
    import server  # noqa: F401
    from services_partages.socle.db import Base

    ctx_module = {m.module: m.contexte for m in R.MODULES}
    sans, noyau = [], set()
    for mp in Base.registry.mappers:
        table, module = mp.local_table.name, mp.class_.__module__
        if module == "server":
            noyau.add(table)
            if table not in R.CONTEXTE_DES_TABLES_DU_NOYAU:
                sans.append(table)
        elif module not in ctx_module:
            sans.append(f"{table} ({module})")
    assert not sans, f"Table sans contexte propriétaire (modules_registre.CONTEXTE_DES_TABLES_DU_NOYAU) : {sans}"
    assert set(R.CONTEXTE_DES_TABLES_DU_NOYAU) == noyau, "Table du noyau déplacée ou supprimée : mettre à jour la liste"
    assert set(R.CONTEXTE_DES_TABLES_DU_NOYAU.values()) <= set(R.CONTEXTES)
