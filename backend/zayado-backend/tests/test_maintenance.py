"""Mode maintenance par application (demande du 18/12/2026).

- réglé dans Zayado Admin, effet immédiat, sans redéploiement ;
- Zayado Admin n'a pas de maintenance ; les administrateurs gardent un accès normal partout ;
- la connexion de Zayado App reste possible ;
- la maintenance d'une application ne touche jamais les autres (ni les webhooks, ni les appels sans origine).
"""
import pytest

APP = "https://app.zayado.test"
ENT = "https://entreprise.zayado.test"
MP = "https://boutique.zayado.test"
ADM = "https://admin.zayado.test"


@pytest.fixture
def espaces(env):
    env(URL_ESPACE_APP=APP, URL_ESPACE_ENTREPRISE=ENT, URL_ESPACE_MARKETPLACE=MP, URL_ESPACE_ADMIN=ADM)


@pytest.fixture
def admin(client, compte):
    from tests.test_admin import _admin
    return _admin(client, compte)


@pytest.fixture(autouse=True)
def _tout_ouvrir_apres(client, admin):
    yield
    for a in ("marketplace", "app", "entreprise"):
        client.put(f"/api/admin/maintenance/{a}", json={"active": False}, headers=admin)


def _regler(client, admin, application, active, message=None):
    corps = {"active": active, **({"message": message} if message is not None else {})}
    r = client.put(f"/api/admin/maintenance/{application}", json=corps, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()


def test_reglage_reserve_aux_admins_et_admin_sans_maintenance(client, compte, admin):
    _, h = compte()
    assert client.put("/api/admin/maintenance/app", json={"active": True}, headers=h).status_code == 403
    assert client.get("/api/admin/maintenance", headers=h).status_code == 403
    assert client.put("/api/admin/maintenance/admin", json={"active": True}, headers=admin).status_code == 404
    lignes = client.get("/api/admin/maintenance", headers=admin).json()["applications"]
    assert [x["cle"] for x in lignes] == ["marketplace", "app", "entreprise"]


def test_etat_public_et_effet_immediat(client, admin, espaces):
    assert client.get("/api/public/maintenance").json()["applications"]["app"]["active"] is False
    _regler(client, admin, "app", True, "Retour à 14 h.")
    etat = client.get("/api/public/maintenance").json()["applications"]
    assert etat["app"] == {"active": True, "message": "Retour à 14 h.", "acces": False}   # visiteur non connecté
    assert etat["entreprise"]["active"] is False and etat["marketplace"]["active"] is False
    _regler(client, admin, "app", False)
    assert client.get("/api/public/maintenance").json()["applications"]["app"]["active"] is False


def test_application_en_maintenance_bloque_les_clients_seulement(client, compte, admin, espaces):
    _, h = compte(plan="serenite")
    _regler(client, admin, "app", True)
    r = client.get("/api/vision/board", headers={**h, "Origin": APP})
    assert r.status_code == 503 and r.json()["code"] == "maintenance" and r.json()["application"] == "app"
    # l'administrateur garde un accès normal à la même application
    assert client.get("/api/vision/board", headers={**admin, "Origin": APP}).status_code == 200
    # les autres applications ne sont pas touchées
    assert client.get("/api/vision/board", headers={**h, "Origin": ENT}).status_code == 200
    assert client.get("/api/vision/board", headers={**h, "Origin": MP}).status_code == 200
    # Zayado Admin, appels sans origine (webhooks, tâches) : jamais bloqués
    assert client.get("/api/vision/board", headers={**h, "Origin": ADM}).status_code == 200
    assert client.get("/api/vision/board", headers=h).status_code == 200


def test_connexion_toujours_possible_pendant_la_maintenance(client, compte, admin, espaces):
    from conftest import MDP
    email, _ = compte()
    _regler(client, admin, "app", True)
    r = client.post("/api/auth/login", json={"email": email, "password": MDP}, headers={"Origin": APP})
    assert r.status_code == 200
    assert client.get("/api/public/maintenance", headers={"Origin": APP}).status_code == 200


def test_maintenances_independantes(client, compte, admin, espaces):
    _, h = compte(plan="serenite")
    _regler(client, admin, "entreprise", True)
    _regler(client, admin, "marketplace", True)
    assert client.get("/api/vision/board", headers={**h, "Origin": APP}).status_code == 200
    assert client.get("/api/vision/board", headers={**h, "Origin": ENT}).status_code == 503
    assert client.get("/api/vision/board", headers={**h, "Origin": MP}).status_code == 503
    _regler(client, admin, "entreprise", False)
    assert client.get("/api/vision/board", headers={**h, "Origin": ENT}).status_code == 200
    assert client.get("/api/vision/board", headers={**h, "Origin": MP}).status_code == 503


def test_referer_sert_si_origin_absent(client, compte, admin, espaces):
    _, h = compte(plan="serenite")
    _regler(client, admin, "app", True)
    assert client.get("/api/vision/board", headers={**h, "Referer": APP + "/app/vision"}).status_code == 503


def test_aucune_donnee_modifiee(client, compte, admin, espaces):
    _, h = compte(plan="serenite")
    assert client.put("/api/vision/board", json={"cards": [{"id": "a", "type": "note"}]}, headers=h).status_code == 200
    _regler(client, admin, "app", True)
    assert client.put("/api/vision/board", json={"cards": []}, headers={**h, "Origin": APP}).status_code == 503
    _regler(client, admin, "app", False)
    assert [c["id"] for c in client.get("/api/vision/board", headers=h).json()["cards"]] == ["a"]


def _changer_role(client, email, role):
    import server
    from sqlalchemy import update

    async def maj():
        async with server.async_session() as db:
            await db.execute(update(server.User).where(server.User.email == email).values(role=role))
            await db.commit()
    client.portal.call(maj)
    import maintenance_ext
    maintenance_ext._ADMINS.clear()   # sans attendre les 15 s de relecture


def test_droits_verifies_en_base_et_non_d_apres_le_jeton(client, compte, admin, espaces):
    """Un jeton émis quand le compte était administrateur ne suffit plus s'il a été rétrogradé en base."""
    from conftest import MDP
    email, _ = compte(role="admin")
    t = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()
    h = {"Authorization": "Bearer " + (t.get("access_token") or t.get("token"))}   # jeton « admin »
    _regler(client, admin, "app", True)
    assert client.get("/api/vision/board", headers={**h, "Origin": APP}).status_code == 200
    _changer_role(client, email, "client")
    assert client.get("/api/vision/board", headers={**h, "Origin": APP}).status_code == 503
    _changer_role(client, email, "admin")
    assert client.get("/api/vision/board", headers={**h, "Origin": APP}).status_code == 200


def test_connexion_normale_puis_acces_decide_par_le_serveur(client, compte, admin, espaces):
    """Même page de connexion pour tous ; le serveur dit ensuite qui passe (champ « acces »)."""
    from conftest import MDP
    email_client, _ = compte()
    email_admin, _ = compte(role="admin")
    _regler(client, admin, "app", True)
    jetons = {}
    for nom, email in (("client", email_client), ("admin", email_admin)):
        r = client.post("/api/auth/login", json={"email": email, "password": MDP}, headers={"Origin": APP})
        assert r.status_code == 200          # la connexion reste ouverte pendant la maintenance
        jetons[nom] = {"Authorization": "Bearer " + (r.json().get("access_token") or r.json().get("token")), "Origin": APP}
    etat_client = client.get("/api/public/maintenance", headers=jetons["client"]).json()["applications"]
    etat_admin = client.get("/api/public/maintenance", headers=jetons["admin"]).json()["applications"]
    anonyme = client.get("/api/public/maintenance").json()["applications"]
    assert etat_client["app"]["acces"] is False and anonyme["app"]["acces"] is False
    assert etat_admin["app"]["acces"] is True
    assert etat_client["entreprise"]["acces"] is True           # application non concernée
    assert client.get("/api/vision/board", headers=jetons["client"]).status_code == 503
    assert client.get("/api/vision/board", headers=jetons["admin"]).status_code == 200


def test_compte_suspendu_n_a_pas_l_exception_admin(client, compte, admin, espaces):
    import server
    from sqlalchemy import update
    from conftest import MDP
    email, _ = compte(role="admin")
    t = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()
    h = {"Authorization": "Bearer " + (t.get("access_token") or t.get("token")), "Origin": APP}
    _regler(client, admin, "app", True)

    async def suspendre():
        async with server.async_session() as db:
            await db.execute(update(server.User).where(server.User.email == email).values(bloque=True))
            await db.commit()
    client.portal.call(suspendre)
    import maintenance_ext
    maintenance_ext._ADMINS.clear()
    assert client.get("/api/public/maintenance", headers=h).json()["applications"]["app"]["acces"] is False


def test_images_toujours_lisibles_pendant_la_maintenance(client, compte, admin, espaces):
    """Retest du 20/12 : Marketplace en maintenance → les images de zayado.net (/api/vendeur/images) renvoyaient 503."""
    _regler(client, admin, "marketplace", True)
    _regler(client, admin, "app", True)
    for chemin in ("/api/vendeur/images/inconnue", "/api/vision/images/inconnue", "/api/medias/inconnu"):
        for origine in ({"Referer": MP + "/product/1"}, {"Origin": APP}):
            r = client.get(chemin, headers=origine)
            assert r.status_code != 503, (chemin, origine, r.text)
    # l'exception ne vaut que pour la lecture : un envoi d'image depuis l'espace fermé reste bloqué
    _, h = compte(plan="serenite")
    assert client.post("/api/vendeur/images", headers={**h, "Origin": MP}, files={"file": ("a.png", b"x", "image/png")}).status_code == 503
