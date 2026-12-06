"""Droits Marketplace attribués par un administrateur et configuration des SSO (Admin › Paramètres).

  • VENDEUR attribué / révoqué par un administrateur Marketplace, sans toucher au rôle de l'App ;
  • vue unifiée des utilisateurs Marketplace (identité, profils, activité, actions possibles) ;
  • bascule entre profils : tableaux de bord renvoyés par le serveur ;
  • SSO : source env / base (USER_BD_SSO_KEYS), secrets chiffrés Fernet jamais renvoyés, interrupteurs par
    application refusés par le serveur, jamais d'application sans méthode de connexion.
"""
import json

import pytest
from cryptography.fernet import Fernet

import server
import sso_config_ext as S
from tests.conftest import MDP, nouvel_email
from tests.test_marketplace_identite import DEMANDE, MP, _accorder_admin_mp, _uid


@pytest.fixture
def admin_mp(client, compte):
    email, h = compte(role="admin")
    _accorder_admin_mp(client, email)
    return email, h


# ══════════ VENDEUR attribué / révoqué ══════════
def test_vendeur_attribue_puis_revoque_par_admin_marketplace(client, compte, admin_mp):
    _, h_admin = admin_mp
    email_c, h_c = compte()
    uid_c = _uid(client, email_c)
    # Un simple client ne décide rien ; la révocation exige un motif.
    assert client.post(f"/api/admin/marketplace/vendeurs/{uid_c}/decision", headers=h_c, json={"decision": "attribuer"}).status_code == 403
    r = client.post(f"/api/admin/marketplace/vendeurs/{uid_c}/decision", headers=h_admin, json={"decision": "attribuer"})
    assert r.status_code == 200 and r.json()["statut"] == "actif"
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_c).status_code == 200
    moi = client.get("/api/marketplace/moi", headers=h_c).json()
    assert [t["profil"] for t in moi["tableaux_de_bord"]] == ["client", "vendeur"]
    assert client.post(f"/api/admin/marketplace/vendeurs/{uid_c}/decision", headers=h_admin, json={"decision": "revoquer"}).status_code == 422
    r = client.post(f"/api/admin/marketplace/vendeurs/{uid_c}/decision", headers=h_admin, json={"decision": "revoquer", "motif": "Fin du contrat"})
    assert r.status_code == 200 and r.json()["statut"] == "revoque"
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_c).status_code == 403
    moi = client.get("/api/marketplace/moi", headers=h_c).json()
    assert moi["profils"]["vendeur"] == "revoque" and moi["profils"]["client"] is True
    assert [t["profil"] for t in moi["tableaux_de_bord"]] == ["client"]
    # Identité et rôle de l'App intacts ; une nouvelle demande reste possible.
    assert client.get("/api/auth/me", headers=h_c).json()["role"] == "client"
    assert client.post("/api/marketplace/vendeur/demande", headers=h_c, json=DEMANDE).json()["profils"]["vendeur"] == "demande"


def test_revocation_marketplace_d_un_vendeur_de_l_app_sans_changer_son_role(client, compte, admin_mp):
    _, h_admin = admin_mp
    email_v, h_v = compte(role="vendeur")
    uid_v = _uid(client, email_v)
    client.get("/api/marketplace/moi", headers=h_v)
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_v).status_code == 200
    client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin, json={"decision": "revoquer", "motif": "Litiges"})
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_v).status_code == 403
    assert "produits.gerer" not in client.get("/api/marketplace/moi", headers=h_v).json()["permissions"]
    assert client.get("/api/auth/me", headers=h_v).json()["role"] == "vendeur"     # rôle de l'App inchangé
    client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin, json={"decision": "attribuer"})
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_v).status_code == 200


# ══════════ Vue unifiée des utilisateurs ══════════
def test_utilisateurs_marketplace_recherche_filtres_et_fiche(client, compte, admin_mp):
    email_admin, h_admin = admin_mp
    email_c, h_c = compte()
    uid_c = _uid(client, email_c)
    # Réservé aux administrateurs Marketplace (un administrateur central sans autorisation : non).
    _, h_central = compte(role="admin")
    assert client.get("/api/admin/marketplace/utilisateurs", headers=h_central).status_code == 403
    assert client.get("/api/admin/marketplace/utilisateurs", headers=h_c).status_code == 403
    r = client.get(f"/api/admin/marketplace/utilisateurs?q={email_c}", headers=h_admin).json()
    assert r["total"] == 1 and r["items"][0]["profils"]["client"] is True and r["items"][0]["role_app"] == "client"
    client.get("/api/marketplace/moi", headers=h_c)
    client.post("/api/marketplace/vendeur/demande", headers=h_c, json=DEMANDE)
    demandes = client.get("/api/admin/marketplace/utilisateurs?profil=vendeur_demande", headers=h_admin).json()["items"]
    assert any(i["user_id"] == uid_c and i["boutique"] == "Atelier Lumière" for i in demandes)
    admins = client.get("/api/admin/marketplace/utilisateurs?profil=admin", headers=h_admin).json()["items"]
    assert any(i["email"] == email_admin and i["profils"]["admin"] for i in admins)
    assert client.get("/api/admin/marketplace/utilisateurs?profil=n_importe", headers=h_admin).status_code == 422
    fiche = client.get(f"/api/admin/marketplace/utilisateurs/{uid_c}", headers=h_admin).json()
    assert fiche["identite"]["email"] == email_c and fiche["identite"]["applications"]["app"] is True
    assert fiche["profils"]["vendeur"] == "demande" and set(fiche["actions"]["vendeur"]) == {"valider", "refuser", "attribuer", "revoquer"}
    assert fiche["actions"]["admin"]["action"] is None        # un client ne peut pas devenir ADMIN Marketplace
    assert fiche["boutique"]["nom_boutique"] == "Atelier Lumière" and fiche["activite"]["commandes"] == 0
    # Sa propre fiche : pas de retrait de son rôle ADMIN par soi-même.
    moi = client.get(f"/api/admin/marketplace/utilisateurs/{_uid(client, email_admin)}", headers=h_admin).json()
    assert moi["actions"]["admin"]["action"] is None and moi["actions"]["client"] is None


# ══════════ Configuration des SSO ══════════
@pytest.fixture
def sso_propre(client):
    """Chaque test repart de l'état par défaut (tout activé, rien en base) et le rétablit ensuite."""
    from sqlalchemy import delete

    async def vider():
        async with server.async_session() as db:
            await db.execute(delete(S.SsoMethode))
            await db.commit()
        await S.rafraichir(ttl=0)
    client.portal.call(vider)
    yield
    client.portal.call(vider)


def test_config_sso_reservee_aux_admins_et_sans_secret(client, compte, env, sso_propre):
    env(GOOGLE_CLIENT_ID="cid-google.apps", GOOGLE_CLIENT_SECRET="tres-secret-google")
    _, h_client = compte()
    assert client.get("/api/admin/sso/config", headers=h_client).status_code == 403
    _, h = compte(role="admin")
    r = client.get("/api/admin/sso/config", headers=h)
    assert r.status_code == 200 and "tres-secret-google" not in r.text
    d = r.json()
    assert d["source"] == "env" and d["variable_source"] == "USER_BD_SSO_KEYS"
    m = {x["id"]: x for x in d["methodes"]}
    assert list(m) == ["mot_de_passe", "google", "microsoft", "facebook", "thesustain", "lien_magique"]
    g = m["google"]
    assert g["configure"] is True and g["saisie_possible"] is False
    secret = next(c for c in g["champs"] if c["id"] == "client_secret")
    assert secret["configure"] is True and "valeur" not in secret and secret["variable"] == "GOOGLE_CLIENT_SECRET"
    assert g["applications"]["app"]["operationnel"] is True
    # Facebook n'est pas proposé par l'écran de connexion de l'App : jamais « opérationnel » là.
    assert m["facebook"]["applications"]["app"]["prise_en_charge"] is False
    assert m["facebook"]["applications"]["app"]["operationnel"] is False
    # Mode variables : modification refusée.
    assert client.put("/api/admin/sso/google/identifiants", headers=h, json={"valeurs": {"client_id": "x"}}).status_code == 409


def test_methode_desactivee_refusee_par_le_serveur_et_independante_par_application(client, compte, env, sso_propre):
    env(URL_ESPACE_MARKETPLACE=MP, GOOGLE_CLIENT_ID="cid-google.apps", GOOGLE_CLIENT_SECRET="sec-google")
    _, h = compte(role="admin")
    email, _ = compte()
    r = client.put("/api/admin/sso/mot_de_passe/activation", headers=h, json={"application": "marketplace", "actif": False})
    assert r.status_code == 200
    # Marketplace : connexion et inscription par mot de passe refusées…
    assert client.post("/api/auth/login", headers={"Origin": MP}, json={"email": email, "password": MDP}).status_code == 403
    assert client.post("/api/auth/register", headers={"Origin": MP}, json={"email": nouvel_email(), "password": MDP}).status_code == 403
    assert client.get("/api/identite/fournisseurs").json()["mot_de_passe"] is False
    # …l'App n'est pas touchée.
    assert client.post("/api/auth/login", json={"email": email, "password": MDP}).status_code == 200
    assert client.get("/api/connexion/options").json()["methodes"]["mot_de_passe"] is True
    # Lien magique coupé pour l'App seulement.
    client.put("/api/admin/sso/lien_magique/activation", headers=h, json={"application": "app", "actif": False})
    assert client.post("/api/connexion/lien", json={"email": email, "origin": "https://app.zayado.net"}).status_code == 403
    assert client.post("/api/connexion/verifier", json={"token": "x"}).status_code == 403
    # Jamais d'application sans aucune méthode opérationnelle (ici : Google seul configuré, puis coupé).
    assert client.put("/api/admin/sso/google/activation", headers=h, json={"application": "app", "actif": False}).status_code == 200
    r = client.put("/api/admin/sso/mot_de_passe/activation", headers=h, json={"application": "app", "actif": False})
    assert r.status_code == 409 and "aucune méthode" in r.json()["detail"]
    vue = client.put("/api/admin/sso/mot_de_passe/activation", headers=h, json={"application": "marketplace", "actif": True}).json()
    mdp = next(x for x in vue["methodes"] if x["id"] == "mot_de_passe")
    assert mdp["applications"]["marketplace"]["active"] is True
    assert client.post("/api/auth/login", headers={"Origin": MP}, json={"email": email, "password": MDP}).status_code == 200
    assert client.put("/api/admin/sso/inconnue/activation", headers=h, json={"application": "app", "actif": True}).status_code == 404


def test_google_desactive_pour_la_marketplace_refuse_le_debut(client, compte, env, sso_propre):
    env(URL_ESPACE_MARKETPLACE=MP, GOOGLE_CLIENT_ID="cid-google.apps", GOOGLE_CLIENT_SECRET="sec-google")
    _, h = compte(role="admin")
    debut = lambda: client.post("/api/identite/oauth/google/debut", headers={"Origin": MP},  # noqa: E731
                                json={"espace": "marketplace", "suite": "/"})
    assert debut().status_code == 200
    client.put("/api/admin/sso/google/activation", headers=h, json={"application": "marketplace", "actif": False})
    assert debut().status_code == 403
    assert client.get("/api/identite/fournisseurs").json()["google"] is False
    # L'App garde son bouton Google.
    assert client.get("/api/connexion/options").json()["google"] is True


def test_identifiants_en_base_chiffres_jamais_renvoyes(client, compte, env, sso_propre):
    _, h = compte(role="admin")
    env(USER_BD_SSO_KEYS="true", FERNET_KEY="")
    # Sans FERNET_KEY : enregistrement bloqué avec un diagnostic explicite (aucune clé générée).
    r = client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"client_id": "123", "client_secret": "s3cr3t-fb"}})
    assert r.status_code == 503 and "FERNET_KEY" in r.json()["detail"]
    assert client.get("/api/admin/sso/config", headers=h).json()["chiffrement"]["operationnel"] is False
    env(FERNET_KEY=Fernet.generate_key().decode())
    assert client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"client_id": "abc"}}).status_code == 422
    assert client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"pirate": "x"}}).status_code == 422
    r = client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"client_id": "123", "client_secret": "s3cr3t-fb"}})
    assert r.status_code == 200 and "s3cr3t-fb" not in r.text
    fb = next(x for x in r.json()["methodes"] if x["id"] == "facebook")
    assert fb["configure"] is True and fb["applications"]["marketplace"]["operationnel"] is True
    assert next(c for c in fb["champs"] if c["id"] == "client_id")["valeur"] == "123"

    async def lire():
        async with server.async_session() as db:
            return await db.get(S.SsoMethode, "facebook")
    ligne = client.portal.call(lire)
    assert "s3cr3t-fb" not in (ligne.secrets_chiffres or "") and "client_secret" in json.loads(ligne.secrets_chiffres)
    assert S.identifiants("facebook")["client_secret"] == "s3cr3t-fb"        # déchiffré en mémoire pour le fournisseur
    # Champ vide = inchangé ; effacer retire tout.
    client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"client_id": "456", "client_secret": ""}})
    assert S.identifiants("facebook") == {"client_id": "456", "client_secret": "s3cr3t-fb"}
    assert client.delete("/api/admin/sso/facebook/identifiants", headers=h).status_code == 200
    assert S.configure("facebook") is False
    # Clé changée : secrets illisibles, signalés sans planter.
    client.put("/api/admin/sso/facebook/identifiants", headers=h, json={"valeurs": {"client_id": "123", "client_secret": "s3cr3t-fb"}})
    env(FERNET_KEY=Fernet.generate_key().decode())
    vue = client.get("/api/admin/sso/config", headers=h).json()
    fb = next(x for x in vue["methodes"] if x["id"] == "facebook")
    assert fb["configure"] is False and "FERNET_KEY" in fb["erreur"]


def test_journal_admin_sans_secret_sso(client, compte, env, sso_propre):
    email, h = compte(role="admin")
    env(USER_BD_SSO_KEYS="true", FERNET_KEY=Fernet.generate_key().decode())
    client.put("/api/admin/sso/google/identifiants", headers=h, json={"valeurs": {"client_id": "x.apps", "client_secret": "ultra-secret"}})
    journal = client.get("/api/admin/journal", headers=h).json()["items"]
    assert journal and "ultra-secret" not in json.dumps(journal)



def test_adresses_de_retour_editables_et_utilisees(client, compte, env, sso_propre, monkeypatch):
    """Adresses de retour : calculées par défaut, saisissables en base, lues dans leurs variables en mode env,
    et utilisées à l'identique pour l'autorisation et l'échange du code (App, Drive, Marketplace)."""
    import identite_federee_ext as I
    from tests.test_marketplace_identite import _debut, _params
    _, h = compte(role="admin")
    env(URL_ESPACE_MARKETPLACE=MP, FRONTEND_PUBLIC_URL="https://app.exemple.test", BACKEND_PUBLIC_URL="https://api.exemple.test",
        GOOGLE_CLIENT_ID="cid.apps", GOOGLE_CLIENT_SECRET="sec")
    g = lambda vue: next(x for x in vue["methodes"] if x["id"] == "google")  # noqa: E731
    vue = g(client.get("/api/admin/sso/config", headers=h).json())
    retours = {c["id"]: c for c in vue["champs"] if c.get("groupe") == "retour"}
    assert set(retours) == {"retour_app", "retour_stockage", "retour_marketplace"}
    assert retours["retour_stockage"]["variable"] == "GOOGLE_DRIVE_REDIRECT_URI"
    assert retours["retour_stockage"]["defaut"] == "https://api.exemple.test/api/connexion/oauth/google/callback"
    assert vue["adresses_retour"]["marketplace"] == [f"{MP}/api/identite/oauth/google/retour"]

    # Mode env : GOOGLE_DRIVE_REDIRECT_URI est utilisée pour le Drive.
    env(GOOGLE_DRIVE_REDIRECT_URI="https://api.exemple.test/drive/retour")
    assert S.retour("google", "retour_stockage") == "https://api.exemple.test/drive/retour"
    env(GOOGLE_DRIVE_REDIRECT_URI="")

    # Mode base : saisie, validation, utilisation, puis retour à l'adresse calculée en vidant le champ.
    env(USER_BD_SSO_KEYS="true", FERNET_KEY=Fernet.generate_key().decode())
    url = "/api/admin/sso/google/identifiants"
    assert client.put(url, headers=h, json={"valeurs": {"client_id": "cid.apps", "client_secret": "sec",
                                                        "retour_marketplace": "ftp://mauvais"}}).status_code == 422
    r = client.put(url, headers=h, json={"valeurs": {
        "client_id": "cid.apps", "client_secret": "sec", "retour_app": "https://autre.exemple.test/login",
        "retour_stockage": "https://api.exemple.test/drive/retour", "retour_marketplace": f"{MP}/api/identite/oauth/google/retour?v=2"}})
    assert r.status_code == 200, r.text
    assert g(r.json())["adresses_retour"]["app"] == ["https://autre.exemple.test/login", "https://api.exemple.test/drive/retour"]
    # Marketplace : même adresse à l'autorisation et à l'échange.
    assert _params(_debut(client, "google").json()["url"])["redirect_uri"] == f"{MP}/api/identite/oauth/google/retour?v=2"
    assert I.adresse_retour("marketplace", "google") == f"{MP}/api/identite/oauth/google/retour?v=2"
    # App : l'adresse configurée l'emporte sur celle envoyée par la page.
    vus = {}

    async def faux_echange(provider, code, redirect_uri):
        vus["ru"] = redirect_uri
        return None, {}, ""
    monkeypatch.setattr(server, "_oauth_echange", faux_echange)
    client.post("/api/connexion/oauth/google/echange", json={"code": "code-1234", "redirect_uri": "https://page.exemple.test/login"})
    assert vus["ru"] == "https://autre.exemple.test/login"
    debut_app = client.get("/api/connexion/oauth/google/start", params={"redirect_uri": "https://page.exemple.test/login"}).json()
    assert "redirect_uri=https%3A%2F%2Fautre.exemple.test%2Flogin" in debut_app["authorization_url"]
    # Vider le champ public = revenir à l'adresse calculée (le secret, lui, reste).
    r = client.put(url, headers=h, json={"valeurs": {"retour_app": "", "retour_stockage": ""}})
    assert g(r.json())["adresses_retour"]["app"] == ["https://app.exemple.test/login", "https://api.exemple.test/api/connexion/oauth/google/callback"]
    assert S.identifiants("google")["client_secret"] == "sec"


# ══════════ Microsoft et TheSustain sur la Marketplace ══════════
def test_microsoft_marketplace_pkce_et_jamais_de_fusion_automatique(client, compte, env, monkeypatch):
    import identite_federee_ext as I
    from tests.test_marketplace_identite import _debut, _params, _retour
    env(URL_ESPACE_MARKETPLACE=MP, MICROSOFT_CLIENT_ID="ms-cid", MICROSOFT_CLIENT_SECRET="ms-sec", MICROSOFT_TENANT="organizations")
    p = _params(_debut(client, "microsoft").json()["url"])
    assert p["client_id"] == "ms-cid" and p["code_challenge_method"] == "S256" and p["nonce"]
    assert p["redirect_uri"] == f"{MP}/api/identite/oauth/microsoft/retour"
    email, _ = compte()
    vus = {}

    async def faux(code, verifier, redirect_uri, nonce):
        vus.update(verifier=verifier, redirect_uri=redirect_uri)
        return {"sujet": "ms-1-" + email, "email": email, "prenom": "", "email_garanti": False}
    monkeypatch.setitem(I.ECHANGES, "microsoft", faux)
    r = _retour(client, "microsoft", p["state"])
    # Compte existant et adresse non garantie par Microsoft : étape de liaison, pas de session ouverte.
    assert r.status_code == 303 and "/auth/sso#ticket=" in r.headers["location"]
    assert vus["redirect_uri"] == p["redirect_uri"] and I.defi_pkce(vus["verifier"]) == p["code_challenge"]


def test_thesustain_marketplace_adresse_verifiee_et_membre(client, env, monkeypatch):
    import identite_federee_ext as I
    from tests.test_marketplace_identite import _debut, _echanger, _params, _retour
    env(URL_ESPACE_MARKETPLACE=MP, THESUSTAIN_CLIENT_ID="ts-cid", THESUSTAIN_CLIENT_SECRET="ts-sec",
        THESUSTAIN_OAUTH_AUTHORIZE_URL="https://auth.thesustain.test/authorize",
        THESUSTAIN_OAUTH_TOKEN_URL="https://auth.thesustain.test/token",
        THESUSTAIN_OAUTH_USERINFO_URL="https://auth.thesustain.test/userinfo")
    url = _debut(client, "thesustain", consentement=True).json()["url"]
    assert url.startswith("https://auth.thesustain.test/authorize?")
    email = nouvel_email("ts")

    async def faux(code, verifier, redirect_uri, nonce):
        return {"sujet": "ts-" + email, "email": email, "prenom": "Awa", "email_garanti": True, "infos": {"given_name": "Awa"}}
    monkeypatch.setitem(I.ECHANGES, "thesustain", faux)
    h, _ = _echanger(client, _retour(client, "thesustain", _params(url)["state"]).headers["location"])
    assert client.get("/api/marketplace/moi", headers=h).json()["compte"]["email"] == email
