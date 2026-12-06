"""Marketplace intégrée à l'identité Zayado : profils CLIENT / VENDEUR / ADMIN, connexion Google / Facebook.

Vérifie les règles du cahier des charges :
  A. un compte de l'App obtient le profil CLIENT automatiquement, peut demander VENDEUR sans perdre CLIENT ;
  B. l'ADMIN Marketplace n'est jamais automatique (même pour un administrateur central) et ne peut être accordé
     qu'à un administrateur central ;
  D/E. une identité Google/Facebook est rattachée sans doublon, sans fusion automatique risquée ;
  sécurité : state à usage unique, même navigateur, PKCE, vérification de l'id_token (signature, aud, iss, exp, nonce).
"""
import base64
import hashlib
import json
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt as pyjwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import select

import identite_federee_ext as I
import server
from tests.conftest import MDP, nouvel_email
from tests.test_catalogue_marketplace import JPG, _produit

MP = "http://localhost:8083"   # en clair seulement sur localhost : le cookie de liaison n'est pas « Secure » ici


@pytest.fixture
def marketplace(env):
    env(URL_ESPACE_MARKETPLACE=MP, GOOGLE_CLIENT_ID="cid-google.apps", GOOGLE_CLIENT_SECRET="sec-google",
        FACEBOOK_CLIENT_ID="123456", FACEBOOK_CLIENT_SECRET="sec-facebook")


def _role(client, email, role):
    async def maj():
        async with server.async_session() as db:
            u = (await db.execute(select(server.User).where(server.User.email == email))).scalar_one()
            u.role = role
            await db.commit()
    client.portal.call(maj)


def _accorder_admin_mp(client, email):
    """Autorisation ADMIN Marketplace posée directement en base (les règles d'attribution ont leur propre test)."""
    from marketplace_acces_ext import MarketplaceProfil

    async def maj():
        async with server.async_session() as db:
            u = (await db.execute(select(server.User).where(server.User.email == email))).scalar_one()
            p = await db.get(MarketplaceProfil, u.id)
            if p is None:
                p = MarketplaceProfil(user_id=u.id, client_actif=True, vendeur_statut="aucun")
                db.add(p)
            p.admin = True
            await db.commit()
    client.portal.call(maj)


def _aucun_admin_mp(client):
    from sqlalchemy import update
    from marketplace_acces_ext import MarketplaceProfil

    async def maj():
        async with server.async_session() as db:
            await db.execute(update(MarketplaceProfil).values(admin=False))
            await db.commit()
    client.portal.call(maj)


def _uid(client, email):
    async def lire():
        async with server.async_session() as db:
            return (await db.execute(select(server.User.id).where(server.User.email == email))).scalar_one()
    return client.portal.call(lire)


DEMANDE = {"nom_boutique": "Atelier Lumière", "description": "Bougies artisanales coulées à la main à Lyon.",
           "email_contact": "contact@atelier.test", "telephone": "0600000000", "siret": "123 456 789 00012",
           "site": "https://atelier.test", "adresse": "3 rue des Lilas", "ville": "Lyon", "code_postal": "69003",
           "conditions_acceptees": True}


# ══════════ Profils ══════════
def test_compte_app_devient_client_et_demande_vendeur_sans_perdre_client(client, compte):
    email, h = compte()
    moi = client.get("/api/marketplace/moi", headers=h).json()
    assert moi["profils"] == {"client": True, "vendeur": "aucun", "admin": False, "admin_central": False}
    assert "commande.passer" in moi["permissions"] and "produits.gerer" not in moi["permissions"]
    # Espace vendeur fermé tant que la demande n'est pas validée.
    assert client.get("/api/vendeur/tableau-de-bord", headers=h).status_code == 403
    assert client.post("/api/marketplace/vendeur/demande", headers=h, json={**DEMANDE, "conditions_acceptees": False}).status_code == 422
    assert client.post("/api/marketplace/vendeur/demande", headers=h, json={**DEMANDE, "siret": "12"}).status_code == 422
    r = client.post("/api/marketplace/vendeur/demande", headers=h, json=DEMANDE)
    assert r.status_code == 200, r.text
    assert r.json()["profils"]["vendeur"] == "demande" and r.json()["profils"]["client"] is True
    assert r.json()["boutique"]["siret"] == "12345678900012"
    # Le rôle de l'App n'a pas bougé.
    assert client.get("/api/auth/me", headers=h).json()["role"] == "client"


def test_vendeur_existant_de_l_app_est_vendeur_actif(client, compte):
    _, h = compte(role="vendeur")
    moi = client.get("/api/marketplace/moi", headers=h).json()
    assert moi["profils"]["vendeur"] == "actif"
    assert "produits.gerer" in moi["permissions"]


def test_admin_marketplace_jamais_automatique_et_reserve_aux_admins_centraux(client, compte):
    email_admin, h_admin = compte(role="admin")
    email_client, h_client = compte()
    # Un administrateur central n'est PAS administrateur Marketplace par défaut.
    moi = client.get("/api/marketplace/moi", headers=h_admin).json()
    assert moi["profils"]["admin"] is False and moi["profils"]["admin_central"] is True
    assert client.get("/api/admin/marketplace/vendeurs", headers=h_admin).status_code == 403
    assert client.get("/api/admin/marketplace/commandes", headers=h_admin).status_code == 403
    # Un client ne peut ni s'accorder le rôle, ni consulter la liste.
    uid_client, uid_admin = _uid(client, email_client), _uid(client, email_admin)
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_client}", headers=h_client, json={"admin": True}).status_code == 403
    assert client.get("/api/admin/marketplace/administrateurs", headers=h_client).status_code == 403
    # Le rôle ne s'accorde qu'à un administrateur central.
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_client}", headers=h_admin, json={"admin": True}).status_code == 409
    # Amorçage : sans AUCUN administrateur Marketplace, un administrateur central accorde le premier rôle (journalisé).
    _aucun_admin_mp(client)
    assert client.get("/api/admin/marketplace/administrateurs", headers=h_admin).json()["amorcage"] is True
    r = client.put(f"/api/admin/marketplace/administrateurs/{uid_admin}", headers=h_admin, json={"admin": True})
    assert r.status_code == 200 and r.json()["admin_marketplace"] is True
    assert client.get("/api/marketplace/moi", headers=h_admin).json()["profils"]["admin"] is True
    assert client.get("/api/admin/marketplace/commandes", headers=h_admin).status_code == 200
    journal = client.get("/api/admin/marketplace/journal", headers=h_admin).json()["items"]
    assert journal[0]["action"] == "admin.amorcage" and journal[0]["auteur"] == email_admin
    # Ni auto-révocation, ni retrait du dernier administrateur.
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_admin}", headers=h_admin, json={"admin": False}).status_code == 409
    # Un autre administrateur central SANS rôle Marketplace ne peut plus rien accorder (ni à lui-même).
    email_2, h_2 = compte(role="admin")
    uid_2 = _uid(client, email_2)
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_2}", headers=h_2, json={"admin": True}).status_code == 403
    # Accordé par un AUTRE administrateur Marketplace, puis retrait croisé : autorisé (il en reste un).
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_2}", headers=h_admin, json={"admin": True}).status_code == 200
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_2}", headers=h_2, json={"admin": False}).status_code == 409
    r = client.put(f"/api/admin/marketplace/administrateurs/{uid_admin}", headers=h_2, json={"admin": False})
    assert r.status_code == 200 and r.json()["admin_marketplace"] is False
    assert client.put(f"/api/admin/marketplace/administrateurs/{uid_2}", headers=h_admin, json={"admin": False}).status_code == 403
    actions = [j["action"] for j in client.get("/api/admin/marketplace/journal", headers=h_2).json()["items"]]
    assert actions[:2] == ["admin.retire", "admin.accorde"]
    # Rétrogradé côté App (plus administrateur central) : l'accès Marketplace tombe aussi, sans autre action.
    _role(client, email_2, "client")
    assert client.get("/api/admin/marketplace/vendeurs", headers=h_2).status_code == 403


def test_validation_suspension_vendeur_par_admin_marketplace(client, compte):
    email_admin, h_admin = compte(role="admin")
    _accorder_admin_mp(client, email_admin)
    email_v, h_v = compte()
    client.post("/api/marketplace/vendeur/demande", headers=h_v, json=DEMANDE)
    uid_v = _uid(client, email_v)
    demandes = client.get("/api/admin/marketplace/vendeurs?statut=demande", headers=h_admin).json()["items"]
    assert any(d["user_id"] == uid_v and d["boutique"]["nom_boutique"] == "Atelier Lumière" for d in demandes)
    assert client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin,
                       json={"decision": "refuser"}).status_code == 422          # motif obligatoire
    assert client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin,
                       json={"decision": "suspendre", "motif": "x"}).status_code == 409   # transition impossible
    r = client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin, json={"decision": "valider"})
    assert r.status_code == 200 and r.json()["statut"] == "actif"
    # Profil vendeur actif : espace vendeur ouvert, rôle de l'App inchangé.
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_v).status_code == 200
    assert client.get("/api/vendeur/etat", headers=h_v).json()["vendeur"] is True
    assert client.get("/api/auth/me", headers=h_v).json()["role"] == "client"
    # Un produit publié apparaît dans la vitrine…
    url = client.post("/api/vendeur/images", headers=h_v, json={
        "data": "data:image/jpeg;base64," + base64.b64encode(JPG).decode()}).json()["url"]
    pid = _produit(client, h_v, url, "Bougie cèdre", "24,00", "Rituel", stock=5)
    assert any(x["id"] == pid for x in client.get("/api/catalogue/produits?taille=48&q=Bougie cèdre").json()["items"])
    # …et disparaît dès la suspension de la boutique sur la Marketplace.
    client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin, json={"decision": "suspendre", "motif": "Litiges"})
    assert not any(x["id"] == pid for x in client.get("/api/catalogue/produits?taille=48&q=Bougie cèdre").json()["items"])
    moi = client.get("/api/marketplace/moi", headers=h_v).json()
    assert moi["profils"]["vendeur"] == "suspendu" and moi["vendeur"]["motif"] == "Litiges"
    assert client.get("/api/vendeur/tableau-de-bord", headers=h_v).status_code == 403
    assert client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin,
                       json={"decision": "reactiver"}).json()["statut"] == "actif"


# ══════════ Vérification de l'id_token Google (sans réseau) ══════════
@pytest.fixture
def cle_google(monkeypatch):
    prive = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(pyjwt.algorithms.RSAAlgorithm.to_jwk(prive.public_key()))
    jwk.update(kid="k1", alg="RS256", use="sig")

    async def cles(forcer=False):
        return {"keys": [jwk]}
    monkeypatch.setattr(I, "cles_google", cles)

    def signer(**surcharges):
        maintenant = int(time.time())
        rev = {"iss": "https://accounts.google.com", "aud": "cid-google.apps", "sub": "g-1", "email": "x@gmail.test",
               "email_verified": True, "iat": maintenant, "exp": maintenant + 300, "nonce": "n-1", "given_name": "Ana"}
        rev.update(surcharges)
        rev = {k: v for k, v in rev.items() if v is not None}
        return pyjwt.encode(rev, prive, algorithm="RS256", headers={"kid": "k1"})
    return signer


def _verifier(client, jeton, nonce="n-1"):
    return client.portal.call(I.verifier_id_token_google, jeton, "cid-google.apps", nonce)


def test_id_token_google_verifie(client, cle_google):
    ok = _verifier(client, cle_google())
    assert ok == {"sujet": "g-1", "email": "x@gmail.test", "prenom": "Ana", "email_garanti": True}
    for jeton, nonce, code in [
        (cle_google(aud="autre-application"), "n-1", "jeton_invalide"),
        (cle_google(iss="https://pirate.test"), "n-1", "jeton_invalide"),
        (cle_google(exp=int(time.time()) - 3600), "n-1", "jeton_invalide"),
        (cle_google(), "autre-nonce", "jeton_invalide"),
        (cle_google(email_verified=False), "n-1", "email_non_verifie"),
    ]:
        with pytest.raises(I.ErreurSso) as e:
            _verifier(client, jeton, nonce)
        assert e.value.code == code
    # Signature d'une autre clé (même kid) : refusée.
    autre = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    faux = pyjwt.encode({"iss": "https://accounts.google.com", "aud": "cid-google.apps", "sub": "g-1", "iat": int(time.time()),
                         "exp": int(time.time()) + 300, "nonce": "n-1", "email": "x@gmail.test", "email_verified": True},
                        autre, algorithm="RS256", headers={"kid": "k1"})
    with pytest.raises(I.ErreurSso):
        _verifier(client, faux)
    # Jeton non signé (alg none) : refusé.
    with pytest.raises(I.ErreurSso):
        _verifier(client, pyjwt.encode({"sub": "g-1"}, None, algorithm="none"))


# ══════════ Parcours complet Google / Facebook ══════════
def _debut(client, fournisseur, origine=MP, **corps):
    return client.post(f"/api/identite/oauth/{fournisseur}/debut", headers={"Origin": origine},
                       json={"espace": "marketplace", "suite": "/account/orders", **corps})


def _params(url):
    return {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}


@pytest.fixture
def google(monkeypatch, cle_google):
    """Google simulé : l'échange de code vérifie code_verifier (PKCE) et redirect_uri, puis renvoie un id_token signé."""
    attendu = {}

    async def faux_post(self, url, *a, **kw):
        if str(url) == I.GOOGLE_TOKEN:
            d = kw["data"]
            assert base64.urlsafe_b64encode(hashlib.sha256(d["code_verifier"].encode()).digest()).rstrip(b"=").decode() == attendu["defi"]
            assert d["redirect_uri"] == f"{MP}/api/identite/oauth/google/retour"
            return httpx.Response(200, json={"id_token": cle_google(**attendu["rev"])}, request=httpx.Request("POST", url))
        return await precedent(self, url, *a, **kw)
    precedent = httpx.AsyncClient.post
    monkeypatch.setattr(httpx.AsyncClient, "post", faux_post)
    return attendu


def _demarrer_google(client, google, rev, **corps):
    r = _debut(client, "google", **corps)
    assert r.status_code == 200, r.text
    p = _params(r.json()["url"])
    assert p["code_challenge_method"] == "S256" and p["redirect_uri"] == f"{MP}/api/identite/oauth/google/retour"
    google.update(defi=p["code_challenge"], rev={"nonce": p["nonce"], **rev})
    return p["state"]


def _retour(client, fournisseur, state, code="code-ok"):
    return client.get(f"/api/identite/oauth/{fournisseur}/retour", params={"code": code, "state": state}, follow_redirects=False)


def _echanger(client, url):
    assert url.startswith(MP + "/auth/retour#code="), url
    code = url.split("#code=", 1)[1].split("&", 1)[0]
    r = client.post("/api/auth/transfert/echange", json={"code": code}, headers={"Origin": MP})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}, url.split("&suite=", 1)[1]


def test_demarrage_refuse_hors_de_l_espace(client, marketplace):
    assert _debut(client, "google", origine="https://pirate.test").status_code == 403
    assert _debut(client, "inconnu").status_code == 404
    assert client.post("/api/identite/oauth/google/debut", headers={"Origin": MP}, json={"espace": "admin"}).status_code == 422
    fournisseurs = client.get("/api/identite/fournisseurs").json()
    assert fournisseurs["google"] is True and fournisseurs["facebook"] is True
    assert client.get("/api/identite/oauth/config").json()["google"]["adresses_retour"] == [f"{MP}/api/identite/oauth/google/retour"]


def test_google_inscription_avec_consentement_puis_reconnexion_sans_doublon(client, marketplace, google):
    email = nouvel_email("google")
    state = _demarrer_google(client, google, {"sub": "g-" + email, "email": email}, consentement=True, profil="vendeur")
    r = _retour(client, "google", state)
    assert r.status_code == 303
    h, suite = _echanger(client, r.headers["location"])
    assert suite == "/vendor/onboarding"      # choix VENDEUR : onboarding vendeur
    moi = client.get("/api/marketplace/moi", headers=h).json()
    assert moi["compte"]["email"] == email and moi["profils"]["client"] is True and moi["profils"]["vendeur"] == "aucun"
    assert client.get("/api/auth/me", headers=h).json()["role"] == "client"
    # Le state est à usage unique : rejouer le retour échoue.
    assert "erreur=lien_expire" in _retour(client, "google", state).headers["location"]
    # Deuxième connexion : même compte (aucun doublon), suite demandée conservée.
    state = _demarrer_google(client, google, {"sub": "g-" + email, "email": email})
    h2, suite = _echanger(client, _retour(client, "google", state).headers["location"])
    assert suite == "/account/orders"
    assert client.get("/api/marketplace/moi", headers=h2).json()["compte"]["id"] == moi["compte"]["id"]
    assert len(client.get("/api/identite/liaisons", headers=h2).json()["items"]) == 1


def test_google_relie_un_compte_app_existant(client, compte, marketplace, google):
    email, h_app = compte()
    state = _demarrer_google(client, google, {"sub": "g-app-" + email, "email": email})
    h, _ = _echanger(client, _retour(client, "google", state).headers["location"])
    assert client.get("/api/marketplace/moi", headers=h).json()["compte"]["id"] == \
        client.get("/api/marketplace/moi", headers=h_app).json()["compte"]["id"]


def test_google_sans_consentement_demande_l_etape_de_creation(client, marketplace, google):
    email = nouvel_email("nouveau")
    state = _demarrer_google(client, google, {"sub": "g-" + email, "email": email})
    loc = _retour(client, "google", state).headers["location"]
    assert loc.startswith(MP + "/auth/sso#ticket=")
    ticket = loc.split("#ticket=", 1)[1]
    info = client.post("/api/identite/en-attente", json={"ticket": ticket}).json()
    assert info["nature"] == "creation" and info["email"] == email
    assert client.post("/api/identite/en-attente/creer", json={"ticket": ticket, "consentement": False}).status_code == 422
    r = client.post("/api/identite/en-attente/creer", json={"ticket": ticket, "consentement": True, "profil": "client"})
    assert r.status_code == 200 and r.json()["email"] == email
    # Ticket consommé.
    assert client.post("/api/identite/en-attente/creer", json={"ticket": ticket, "consentement": True}).status_code == 410


def test_retour_refuse_depuis_un_autre_navigateur(client, marketplace, google):
    email = nouvel_email("csrf")
    state = _demarrer_google(client, google, {"sub": "g-" + email, "email": email}, consentement=True)
    client.cookies.clear()      # le lien de retour ouvert dans un autre navigateur (ou forgé par un tiers)
    assert "erreur=navigateur_different" in _retour(client, "google", state).headers["location"]


def test_retour_annule_par_l_utilisateur(client, marketplace, google):
    state = _demarrer_google(client, google, {"sub": "g-annule", "email": nouvel_email()})
    r = client.get("/api/identite/oauth/google/retour", params={"state": state, "error": "access_denied"}, follow_redirects=False)
    assert r.headers["location"] == f"{MP}/auth/sso?erreur=annule"


@pytest.fixture
def facebook(monkeypatch):
    """Graph API simulée : jeton, debug_token (app_id) et /me avec appsecret_proof."""
    profil = {}

    async def faux_get(self, url, *a, **kw):
        u, p = str(url), kw.get("params") or {}
        req = httpx.Request("GET", u)
        if u == I.FB_TOKEN:
            assert p["code_verifier"] and p["redirect_uri"] == f"{MP}/api/identite/oauth/facebook/retour"
            return httpx.Response(200, json={"access_token": "fb-jeton"}, request=req)
        if u == I.FB_DEBUG:
            assert p["access_token"] == "123456|sec-facebook"
            return httpx.Response(200, json={"data": {"is_valid": True, "app_id": profil.get("app_id", "123456"),
                                                      "user_id": profil["id"]}}, request=req)
        if u == I.FB_ME:
            import hmac
            assert p["appsecret_proof"] == hmac.new(b"sec-facebook", b"fb-jeton", hashlib.sha256).hexdigest()
            return httpx.Response(200, json={k: v for k, v in profil.items() if k != "app_id"}, request=req)
        return await precedent(self, url, *a, **kw)
    precedent = httpx.AsyncClient.get
    monkeypatch.setattr(httpx.AsyncClient, "get", faux_get)
    return profil


def test_facebook_ne_fusionne_jamais_automatiquement_un_compte_existant(client, compte, marketplace, facebook):
    email, _ = compte()
    facebook.update(id="fb-" + email, email=email, first_name="Léa")
    state = _params(_debut(client, "facebook").json()["url"])["state"]
    loc = _retour(client, "facebook", state).headers["location"]
    assert loc.startswith(MP + "/auth/sso#ticket=")
    ticket = loc.split("#ticket=", 1)[1]
    assert client.post("/api/identite/en-attente", json={"ticket": ticket}).json()["nature"] == "liaison"
    # Pas de création possible (le compte existe) ; liaison seulement après connexion au compte.
    assert client.post("/api/identite/en-attente/creer", json={"ticket": ticket, "consentement": True}).status_code == 409
    assert client.post("/api/identite/en-attente/lier", json={"ticket": ticket}).status_code == 401
    jeton = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()["access_token"]
    h = {"Authorization": f"Bearer {jeton}"}
    assert client.post("/api/identite/en-attente/lier", json={"ticket": ticket}, headers=h).json()["ok"] is True
    # Désormais, Facebook ouvre directement ce compte.
    state = _params(_debut(client, "facebook").json()["url"])["state"]
    h2, _ = _echanger(client, _retour(client, "facebook", state).headers["location"])
    assert client.get("/api/auth/me", headers=h2).json()["email"] == email


def test_facebook_jeton_d_une_autre_application_refuse(client, marketplace, facebook):
    facebook.update(id="fb-x", email=nouvel_email(), app_id="999")
    state = _params(_debut(client, "facebook", consentement=True).json()["url"])["state"]
    assert "erreur=jeton_invalide" in _retour(client, "facebook", state).headers["location"]


def test_finances_vendeurs_reservees_a_l_admin_marketplace_et_vendeurs_marketplace_listes(client, compte):
    email_admin, h_admin = compte(role="admin")
    # Administrateur central sans autorisation Marketplace : commissions et reversements fermés.
    assert client.get("/api/admin/vendeurs/finances", headers=h_admin).status_code == 403
    assert client.get("/api/admin/vendeurs/reversements", headers=h_admin).status_code == 403
    assert client.put("/api/admin/vendeurs/commission", headers=h_admin, json={"taux": 12}).status_code == 403
    _, h_client = compte()
    assert client.get("/api/admin/vendeurs/finances", headers=h_client).status_code == 403
    _accorder_admin_mp(client, email_admin)
    # Un vendeur activé sur la Marketplace (rôle App inchangé) apparaît dans les finances.
    email_v, h_v = compte()
    client.post("/api/marketplace/vendeur/demande", headers=h_v, json=DEMANDE)
    uid_v = _uid(client, email_v)
    client.post(f"/api/admin/marketplace/vendeurs/{uid_v}/decision", headers=h_admin, json={"decision": "valider"})
    r = client.get("/api/admin/vendeurs/finances", headers=h_admin)
    assert r.status_code == 200 and any(v["user_id"] == uid_v for v in r.json()["vendeurs"])
    assert client.get("/api/admin/vendeurs/reversements", headers=h_admin).status_code == 200


def test_acces_client_retire_puis_retabli_sans_toucher_l_identite(client, compte):
    email_admin, h_admin = compte(role="admin")
    _accorder_admin_mp(client, email_admin)
    email_c, h_c = compte()
    uid_c = _uid(client, email_c)
    client.get("/api/marketplace/moi", headers=h_c)
    # Un client ne gère pas les accès ; un administrateur central sans autorisation Marketplace non plus.
    assert client.put(f"/api/admin/marketplace/clients/{uid_c}", headers=h_c, json={"actif": False, "motif": "x"}).status_code == 403
    _, h_central = compte(role="admin")
    assert client.get("/api/admin/marketplace/clients", headers=h_central).status_code == 403
    assert client.put(f"/api/admin/marketplace/clients/{uid_c}", headers=h_admin, json={"actif": False}).status_code == 422
    r = client.put(f"/api/admin/marketplace/clients/{uid_c}", headers=h_admin, json={"actif": False, "motif": "Fraude"})
    assert r.status_code == 200 and r.json()["client_actif"] is False
    # L'accès retiré n'est pas rétabli par une nouvelle visite ; l'identité et le rôle App restent intacts.
    moi = client.get("/api/marketplace/moi", headers=h_c).json()
    assert moi["profils"]["client"] is False and "commande.passer" not in moi["permissions"]
    assert client.get("/api/auth/me", headers=h_c).json() == {"mode": "compte", "email": email_c, "role": "client"}
    assert client.post("/api/marketplace/commandes", headers=h_c, json={"lignes": [{"produit_id": "p", "quantite": 1}],
                                                                       "cgv_acceptees": True}).status_code in (403, 422)
    assert any(c["user_id"] == uid_c for c in client.get("/api/admin/marketplace/clients", headers=h_admin).json()["items"])
    assert any(c["user_id"] == uid_c for c in client.get(f"/api/admin/marketplace/clients?q={email_c}", headers=h_admin).json()["items"])
    assert client.put(f"/api/admin/marketplace/clients/{uid_c}", headers=h_admin, json={"actif": True}).json()["client_actif"] is True
    assert client.get("/api/marketplace/moi", headers=h_c).json()["profils"]["client"] is True
    actions = [j["action"] for j in client.get("/api/admin/marketplace/journal", headers=h_admin).json()["items"]]
    assert "client.retire" in actions and "client.retabli" in actions
