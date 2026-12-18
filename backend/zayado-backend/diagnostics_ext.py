"""État de l'IA et des branchements : /ia/statut (tout connecté) et /admin/diagnostics (admin).

Extrait de server.py (audit d'architecture) sans changement de route ni de réponse.
Ne renvoie jamais de secret : uniquement des booléens et des valeurs non secrètes.
"""
import os

from services_externes.paiement import paiements
from fastapi import HTTPException
from services_partages.socle.contexte import role_courant as _role_courant
from services_partages.socle.fonctionnalites import shopify_actif  # MARKETPLACE_ACTIVE_Shopify
import sso_config_ext as _sso


def install_diagnostics(g: dict) -> None:
    api = g["api"]

    @api.get("/ia/statut")
    async def ia_statut():
        """L'IA texte est-elle réellement active ? (bandeau de repli du cockpit)"""
        from llm_mammouth import MAMMOTH_MODEL, EMERGENT_LLM_MODEL, cle_mammouth, cle_emergent, ia_en_panne, ETAT_IA

        mammouth = bool(cle_mammouth())
        emergent = bool(cle_emergent())
        # Clé présente mais dernier vrai appel en échec (clé révoquée, crédit épuisé…) : l'IA n'est PAS active.
        en_panne = ia_en_panne()
        active = (mammouth or emergent) and not en_panne
        f_img = g.get("images_disponibles")
        return {
            "ia_active": active,
            "images_ia": bool(f_img()) if callable(f_img) else bool(g.get("EMERGENT_LLM_KEY")),
            "modele": MAMMOTH_MODEL if mammouth else (EMERGENT_LLM_MODEL if emergent else None),
            # Le détail technique (nom de variable) n'est montré qu'aux admins.
            "en_panne": en_panne,
            "message": None
            if active
            else (
                (f"L'IA ne répond plus : {ETAT_IA['cause']} Le Copilote, le Radar et l'Agent Business répondent "
                 "un texte générique en attendant." if en_panne else
                    "L'IA est en mode repli : le Copilote, le Radar et l'Agent Business "
                    "répondent un texte générique. Configurez MAMMOTH_API_KEY (ou EMERGENT_LLM_KEY) pour "
                    "réactiver les réponses personnalisées."
                )
                if _role_courant() == "admin"
                else "Les réponses personnalisées de l'IA sont momentanément limitées. Tout redevient normal très vite."
            ),
        }

    @api.get("/admin/diagnostics")
    async def admin_diagnostics():
        """État de configuration des clés d'intégration — réservé aux admins."""
        if _role_courant() != "admin":
            raise HTTPException(403, "Réservé aux administrateurs")

        from llm_mammouth import MAMMOTH_BASE_URL, MAMMOTH_MODEL, cle_mammouth, ia_en_panne, ETAT_IA

        ia_texte_ok = bool(cle_mammouth()) and not ia_en_panne()
        fernet_ok = bool(os.environ.get("FERNET_KEY"))
        jwt_perso = g["JWT_SECRET"] != "kairos-dev-secret-a-changer"

        cles = {
            "ia_texte_mammouth": ia_texte_ok,
            "video_heygen": bool(os.environ.get("HEYGEN_API_KEY")),
            "chiffrement_fernet": fernet_ok,
            "jwt_secret_personnalise": jwt_perso,
            "whatsapp": bool(os.environ.get("WA_SERVICE_SECRET")),
            "telegram": bool(os.environ.get("TELEGRAM_BOT_TOKEN")),
        }

        def _env(*noms):
            return all((os.environ.get(n) or "").strip() for n in noms)

        erreur_shopify = g.get("shopify_jeton_etat", {}).get("erreur")
        # Paiements en mode TEST alors que l'appli est ouverte au public : aucun vrai encaissement
        # (audit du 10/12/2026, TEC-09 : « Mollie est en mode Test »).
        try:
            mode_paiement = paiements.identifiants.etat(paiements.actif()).get("mode")
        except Exception:  # noqa: BLE001
            mode_paiement = None
        branchements = [
            {"cle": "ia", "nom": "IA texte (Mammouth)", "ok": ia_texte_ok, "variables": ["MAMMOTH_API_KEY"], "critique": True,
             "effet": "Copilote, Radar et Agent Business répondent avec un texte générique."
                      + (f" Dernier appel en échec : {ETAT_IA['cause']}" if ia_en_panne() else "")},
            {"cle": "mollie", "nom": f"Paiements ({paiements.etat_resume()['libelle']}, fournisseur actif)",
             "ok": paiements.etat_resume()["configure"],
             "variables": (["USER_BD_PAIEMENT_KEYS=true", "FERNET_KEY", "Admin › Configuration des paiements"]
                           if paiements.identifiants.source() == "base"
                           else (["MOLLIE_API_KEY"] if paiements.actif() == "mollie"
                                 else ["STRIPE_SECRET_KEY", "STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET"])),
             "critique": True, "effet": "Personne ne peut payer ni s'abonner."},
            {"cle": "paiement_mode", "nom": "Paiements en mode production", "ok": mode_paiement != "test",
             "variables": ["Admin › Configuration des paiements : clé live_ et « Production »"],
             "critique": True, "effet": "Les clés de paiement sont des clés de TEST : aucun vrai paiement n'est encaissé, "
                                        "les clients obtiennent un accès sans payer réellement."},
            {"cle": "jwt", "nom": "Sessions (JWT_SECRET)", "ok": jwt_perso, "variables": ["JWT_SECRET"], "critique": True,
             "effet": "Le serveur refuse de démarrer en production."},
            {"cle": "email", "nom": "E-mails (Brevo)", "ok": bool(os.environ.get("BREVO_API_KEY") or g.get("EMAIL_KEY")),
             "variables": ["BREVO_API_KEY", "BREVO_SENDER_EMAIL"], "critique": True,
             "effet": "Pas de lien magique, ni de rappel de fin d'essai, ni d'e-mail du lundi."},
            {"cle": "apollo", "nom": "Prospects (Apollo)", "ok": _env("APOLLO_API_KEY"), "variables": ["APOLLO_API_KEY"], "critique": False,
             "effet": "Le Radar ne propose pas de vraies personnes à contacter."},
            {"cle": "dataforseo", "nom": "Volumes Google (DataForSEO)", "ok": _env("DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD"),
             "variables": ["DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD"], "critique": False,
             "effet": "Recherches Google en estimations IA au lieu des volumes réels."},
            *([] if not shopify_actif() else [{"cle": "shopify", "nom": "Boutique (Shopify)", "ok": _env("SHOPIFY_SHOP_DOMAIN", "SHOPIFY_ADMIN_TOKEN"),
             "variables": ["SHOPIFY_SHOP_DOMAIN", "SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"], "critique": False,
             "effet": "Les produits des vendeurs ne sont pas publiés sur zayado.net. (Ancienne application Shopify : SHOPIFY_ADMIN_TOKEN à la place de l'ID et du secret client.)"
                      + (f" Dernière erreur : {erreur_shopify}" if erreur_shopify else "")}]),
            {"cle": "fernet", "nom": "Chiffrement des clés (FERNET_KEY)", "ok": fernet_ok, "variables": ["FERNET_KEY"], "critique": False,
             "effet": "Les clés d'intégration des clients sont stockées en clair."},
            {"cle": "google", "nom": "Connexion Google", "ok": _sso.configure("google"),
             "variables": ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], "critique": False, "effet": "Bouton Google indisponible (e-mail OK)."},
            {"cle": "microsoft", "nom": "Connexion Microsoft", "ok": _sso.configure("microsoft"),
             "variables": ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"], "critique": False, "effet": "Bouton Microsoft indisponible (e-mail OK)."},
            {"cle": "whatsapp", "nom": "Alertes WhatsApp", "ok": cles["whatsapp"], "variables": ["WA_SERVICE_SECRET"], "critique": False,
             "effet": "Pas d'alertes WhatsApp (offre Pro)."},
            {"cle": "telegram", "nom": "Alertes Telegram", "ok": cles["telegram"], "variables": ["TELEGRAM_BOT_TOKEN"], "critique": False,
             "effet": "Pas d'alertes Telegram (offre Pro)."},
            {"cle": "heygen", "nom": "Vidéos IA (HeyGen)", "ok": cles["video_heygen"], "variables": ["HEYGEN_API_KEY"], "critique": False,
             "effet": "Onglet Vidéos IA inutilisable."},
            {"cle": "thesustain", "nom": "SSO TheSustain", "ok": g["_thesustain_configure"](),
             "variables": ["THESUSTAIN_CLIENT_ID", "THESUSTAIN_CLIENT_SECRET", "THESUSTAIN_OIDC_ISSUER (ou THESUSTAIN_OAUTH_*_URL)"],
             "critique": False, "effet": "Bouton « Continuer avec TheSustain » affiché « bientôt » sur la page de connexion."},
        ]
        manquantes = sorted(k for k, v in cles.items() if not v)
        return {
            "cles": cles,
            "manquantes": manquantes,
            "pret_pour_production": not manquantes,
            "ia_texte": {
                "configuree": bool(cle_mammouth()),
                "en_panne": ia_en_panne(),
                "derniere_erreur": ({"cause": ETAT_IA["cause"], "statut": ETAT_IA["statut_http"],
                                     "quand": ETAT_IA["derniere_erreur"]} if ETAT_IA["derniere_erreur"] else None),
                "dernier_succes": ETAT_IA["dernier_succes"] or None,
                "modele": MAMMOTH_MODEL,
                "base_url": MAMMOTH_BASE_URL,
                "consequence_si_absente": (
                    "Agent Business, Radar et Copilote répondent en repli local "
                    "(message générique), sans erreur visible."
                ),
            },
            "require_auth": os.environ.get("REQUIRE_AUTH") == "1",
            "branchements": branchements,
        }

    @api.post("/admin/diagnostics/ia/tester")
    async def admin_tester_ia():
        """Fait un VRAI appel minimal au fournisseur d'IA et dit pourquoi il échoue (clé, crédit, modèle, réseau).
        Ne renvoie ni la clé ni le corps de la réponse du fournisseur."""
        if _role_courant() != "admin":
            raise HTTPException(403, "Réservé aux administrateurs")
        import time as _time
        import llm_mammouth as L
        # Même choix de fournisseur que le Copilote (server._client_llm) : Mammouth en priorité, sinon Emergent.
        if L.cle_mammouth():
            client = L.MammouthChat(api_key=L.cle_mammouth(), system_message="Réponds uniquement : OK")
        elif L.cle_emergent():
            client = L.EmergentChat(system_message="Réponds uniquement : OK", session_id="diagnostic-ia")
        else:
            client = None
        if client is None:
            L.noter_erreur("sans_cle", "aucun")
            return {"ok": False, "fournisseur": None, "cause": L.cause_lisible("sans_cle")}
        fournisseur = "mammouth" if isinstance(client, L.MammouthChat) else "emergent"
        if isinstance(client, L.MammouthChat):
            client.max_tokens = 5
        debut = _time.time()
        try:
            await client.send_message(L.UserMessage(text="Test de connexion : réponds OK."))
        except Exception:  # noqa: BLE001 — la cause lisible est dans ETAT_IA
            return {"ok": False, "fournisseur": fournisseur, "modele": getattr(client, "model", None),
                    "statut": L.ETAT_IA["statut_http"], "cause": L.ETAT_IA["cause"]}
        return {"ok": True, "fournisseur": fournisseur, "modele": getattr(client, "model", None),
                "duree_ms": int((_time.time() - debut) * 1000)}
