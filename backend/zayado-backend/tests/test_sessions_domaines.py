"""Session commune aux trois frontends : transfert entre domaines, droits, usage unique, déconnexion globale."""
import time

import pytest

import server
import sessions_domaines_ext as S

APP, ADMIN, ENT = "https://app.zayado.net", "https://admin.zayado.net", "https://entreprise.zayado.net"
MP = "https://marketplace.zayado.net"


@pytest.fixture
def domaines(env):
    env(URL_ESPACE_APP=APP, URL_ESPACE_ADMIN=ADMIN, URL_ESPACE_ENTREPRISE=ENT, URL_ESPACE_MARKETPLACE=MP)


def _code(url):
    fragment = url.split("#", 1)[1]
    parts = dict(p.split("=", 1) for p in fragment.split("&"))
    return parts["code"], parts["suite"]


def _transfert(client, h, espace, chemin="/"):
    return client.post("/api/auth/transfert", json={"espace": espace, "chemin": chemin}, headers=h)


def _echange(client, code, origine):
    return client.post("/api/auth/transfert/echange", json={"code": code}, headers={"Origin": origine})


# ── Fonctions pures ──
@pytest.mark.parametrize("url,attendu", [
    ("https://admin.zayado.net/x?y", "https://admin.zayado.net"),
    ("https://admin.zayado.net:8443", "https://admin.zayado.net:8443"),
    ("http://localhost:8091/", "http://localhost:8091"),
    ("http://admin.zayado.net", None),          # HTTP en clair refusé hors poste local
    ("javascript:alert(1)", None), ("", None), ("admin.zayado.net", None),
])
def test_origine(url, attendu):
    assert S.origine(url) == attendu


@pytest.mark.parametrize("chemin,attendu", [
    ("/entreprise?vue=equipe", "/entreprise?vue=equipe"), (None, "/"), ("//evil.com", "/"),
    ("https://evil.com", "/"), ("/\\evil", "/"), ("/a\nb", "/"),
])
def test_chemin_sur(chemin, attendu):
    assert S.chemin_sur(chemin) == attendu


def test_espaces_sans_configuration_inactifs(client, compte, monkeypatch):
    for k in ("URL_ESPACE_APP", "URL_ESPACE_ADMIN", "URL_ESPACE_ENTREPRISE", "PUBLIC_FRONTEND_URL"):
        monkeypatch.delenv(k, raising=False)
    _, h = compte()
    assert _transfert(client, h, "entreprise").status_code == 404


# ── Parcours ──
def test_parcours_entreprise_complet(client, compte, domaines):
    email, h = compte()
    r = _transfert(client, h, "entreprise", "/entreprise?vue=equipe")
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    assert url.startswith(f"{ENT}/auth/retour#code=")
    assert "?" not in url.split("#")[0], "rien dans la partie de l'adresse envoyée au serveur"
    code, suite = _code(url)
    assert suite == "/entreprise?vue=equipe"
    r = _echange(client, code, ENT)
    assert r.status_code == 200, r.text
    corps = r.json()
    assert corps["email"] == email and corps["espace"] == "entreprise"
    moi = client.get("/api/auth/me", headers={"Authorization": f"Bearer {corps['access_token']}"})
    assert moi.status_code == 200 and moi.json()["email"] == email


def test_code_a_usage_unique(client, compte, domaines):
    _, h = compte()
    code, _ = _code(_transfert(client, h, "entreprise").json()["url"])
    assert _echange(client, code, ENT).status_code == 200
    assert _echange(client, code, ENT).status_code == 401


def test_code_expire(client, compte, domaines, monkeypatch):
    _, h = compte()
    code, _ = _code(_transfert(client, h, "entreprise").json()["url"])
    vrai = time.time
    monkeypatch.setattr(S.time, "time", lambda: vrai() + S.DUREE_CODE_S + 5)
    assert _echange(client, code, ENT).status_code == 401


def test_code_refuse_depuis_un_autre_domaine(client, compte, domaines):
    _, h = compte()
    code, _ = _code(_transfert(client, h, "entreprise").json()["url"])
    for origine in ("https://evil.example", ADMIN, APP, ""):
        assert _echange(client, code, origine).status_code == 401, origine
    # Un code présenté depuis un mauvais domaine n'est pas consommé : le bon domaine peut encore l'utiliser.
    assert _echange(client, code, ENT).status_code == 200


def test_code_inconnu_ou_malforme(client, domaines):
    for code in ("x", "a" * 43, "a" * 500):
        assert _echange(client, code, ENT).status_code == 401


def test_espace_admin_reserve_aux_admins_verifie_en_base(client, compte, domaines):
    _, h = compte()
    assert _transfert(client, h, "admin").status_code == 403
    _, h_admin = compte(role="admin")
    r = _transfert(client, h_admin, "admin", "/")
    assert r.status_code == 200
    code, _ = _code(r.json()["url"])
    assert _echange(client, code, ADMIN).json()["role"] == "admin"


def test_admin_retrograde_apres_creation_du_code(client, compte, domaines):
    email, h = compte(role="admin")
    code, _ = _code(_transfert(client, h, "admin").json()["url"])

    async def retrograder():
        from sqlalchemy import select
        async with server.async_session() as db:
            u = (await db.execute(select(server.User).where(server.User.email == email))).scalar_one()
            u.role = "client"
            await db.commit()
    client.portal.call(retrograder)
    assert _echange(client, code, ADMIN).status_code == 403


def test_transfert_exige_une_connexion(client, domaines, monkeypatch):
    monkeypatch.delenv("APERCU_CODE", raising=False)
    assert client.post("/api/auth/transfert", json={"espace": "entreprise"}).status_code == 401
    assert client.post("/api/auth/deconnexion-globale").status_code == 401


def test_espace_inconnu(client, compte, domaines):
    _, h = compte()
    assert _transfert(client, h, "boutique").status_code == 422


def test_liste_des_espaces(client, compte, domaines):
    _, h = compte()
    r = client.get("/api/auth/espaces", headers=h).json()
    assert r["espaces"] == {"app": APP, "admin": ADMIN, "entreprise": ENT, "marketplace": MP}
    # La Marketplace est ouverte à tout compte non suspendu ; l'administration reste réservée.
    assert r["autorises"] == ["app", "entreprise", "marketplace"]
    _, h_admin = compte(role="admin")
    assert client.get("/api/auth/espaces", headers=h_admin).json()["autorises"] == ["app", "admin", "entreprise", "marketplace"]


# ── Déconnexion globale ──
def test_deconnexion_globale_invalide_tous_les_jetons(client, compte, domaines, monkeypatch):
    monkeypatch.delenv("APERCU_CODE", raising=False)
    email, h_app = compte()
    code, _ = _code(_transfert(client, h_app, "entreprise").json()["url"])
    h_ent = {"Authorization": "Bearer " + _echange(client, code, ENT).json()["access_token"]}
    assert client.get("/api/auth/me", headers=h_ent).status_code == 200

    assert client.post("/api/auth/deconnexion-globale", headers=h_ent).json() == {"ok": True}
    for h in (h_app, h_ent):
        assert client.get("/api/state", headers=h).status_code == 401

    # Nouvelle connexion : nouveau jeton valide (version à jour), l'ancien reste refusé.
    from conftest import MDP
    t = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {t}"}).status_code == 200
    assert client.get("/api/state", headers=h_app).status_code == 401


def test_jetons_existants_sans_version_restent_valides(client, compte):
    """Aucune déconnexion des utilisateurs actuels : un jeton sans « sv » vaut tant qu'il n'y a pas eu de déconnexion globale."""
    _, h = compte()
    import jwt
    charge = jwt.decode(h["Authorization"][7:], options={"verify_signature": False})
    assert "sv" not in charge
    assert client.get("/api/auth/me", headers=h).status_code == 200


def test_bascule_seulement_pour_un_espace_configure(client, compte, domaines, env, monkeypatch):
    _, h = compte()
    monkeypatch.delenv("BASCULE_ESPACES", raising=False)
    assert client.get("/api/auth/espaces", headers=h).json()["bascule"] == []
    env(BASCULE_ESPACES=" Admin , entreprise,app,boutique")
    assert client.get("/api/auth/espaces", headers=h).json()["bascule"] == ["admin", "entreprise"]
    monkeypatch.delenv("URL_ESPACE_ENTREPRISE")
    assert client.get("/api/auth/espaces", headers=h).json()["bascule"] == ["admin"]


def test_espaces_publics_sans_session(client, domaines, env, monkeypatch):
    monkeypatch.delenv("APERCU_CODE", raising=False)
    env(BASCULE_ESPACES="entreprise")
    r = client.get("/api/auth/espaces/publics")
    assert r.status_code == 200
    assert r.json() == {"espaces": {"app": APP, "admin": ADMIN, "entreprise": ENT, "marketplace": MP}, "bascule": ["entreprise"]}
    monkeypatch.delenv("URL_ESPACE_ADMIN")
    assert "admin" not in client.get("/api/auth/espaces/publics").json()["espaces"]


def test_transfert_vers_la_marketplace(client, compte, domaines):
    """Un client de l'App ouvre la Marketplace sans se reconnecter ; la bascule ne concerne jamais la Marketplace."""
    _, h = compte()
    r = _transfert(client, h, "marketplace", "/account/orders")
    assert r.status_code == 200
    assert r.json()["url"].startswith(MP + "/auth/retour#code=")
    code, suite = _code(r.json()["url"])
    assert suite == "/account/orders"
    # Échangé depuis un autre domaine : refusé.
    assert client.post("/api/auth/transfert/echange", json={"code": code}, headers={"Origin": APP}).status_code == 401
    r = _transfert(client, h, "marketplace", "/")
    code, _ = _code(r.json()["url"])
    ok = client.post("/api/auth/transfert/echange", json={"code": code}, headers={"Origin": MP})
    assert ok.status_code == 200 and ok.json()["espace"] == "marketplace"
