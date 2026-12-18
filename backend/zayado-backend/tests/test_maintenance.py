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
    assert etat["app"] == {"active": True, "message": "Retour à 14 h."}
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
