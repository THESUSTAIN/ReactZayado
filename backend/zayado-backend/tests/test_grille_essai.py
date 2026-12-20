"""La grille publique dit l'essai RÉELLEMENT appliqué au paiement : les textes de l'appli (« X mois pour 1 € »,
CGV, FAQ) le lisent au lieu d'une durée écrite en dur (audit 07/11 VEN-06, 10/12 TAR-06).
Décision du 20/12/2026 : essai réglable dans Admin › Prix, 1 mois (30 jours) pour 1 € par défaut ;
ordre : console admin, puis ESSAI_JOURS / ESSAI_PRIX de Railway, puis défaut."""
import pytest


@pytest.fixture
def admin(client, compte):
    from tests.test_admin import _admin
    return _admin(client, compte)


@pytest.fixture(autouse=True)
def _remettre_l_essai(client, admin):
    yield
    client.put("/api/admin/prix", headers=admin, json={"essai_jours": 0})
    from commerce_ext import regler_essai_admin
    regler_essai_admin()


def test_grille_expose_l_essai_par_defaut(client, monkeypatch):
    monkeypatch.delenv("ESSAI_JOURS", raising=False)
    monkeypatch.delenv("ESSAI_PRIX", raising=False)
    e = client.get("/api/tarifs/grille").json()["essai"]
    assert e["jours"] == 30 and e["mois"] == 1 and e["prix"] == 1.0 and e["actif"] is True
    assert "serenite" in e["plans"]


def test_grille_suit_la_configuration_railway(client, monkeypatch):
    monkeypatch.setenv("ESSAI_JOURS", "60")
    e = client.get("/api/tarifs/grille").json()["essai"]
    assert e["jours"] == 60 and e["mois"] == 2


def test_reglage_admin_prioritaire_partout(client, admin, compte, env, faux, monkeypatch):
    monkeypatch.setenv("ESSAI_JOURS", "60")
    r = client.put("/api/admin/prix", headers=admin, json={"essai_jours": 45, "essai_prix": 2})
    assert r.status_code == 200, r.text
    e = client.get("/api/tarifs/grille").json()["essai"]
    assert e["jours"] == 45 and e["prix"] == 2.0
    assert client.get("/api/admin/prix", headers=admin).json()["essai"]["source"] == "admin"
    # le paiement applique la même valeur
    env(MOLLIE_API_KEY="test_cle")
    _, h = compte()
    pid = client.post("/api/checkout", headers=h, json={"plan": "serenite", "essai": True}).json()["paymentId"]
    assert faux.mollie[pid]["amount"]["value"] == "2.00"
    # 0 = revenir au réglage Railway
    client.put("/api/admin/prix", headers=admin, json={"essai_jours": 0, "essai_prix": 1})
    assert client.get("/api/tarifs/grille").json()["essai"]["jours"] == 60


def test_reglage_reserve_aux_admins(client, compte):
    _, h = compte()
    assert client.put("/api/admin/prix", headers=h, json={"essai_jours": 90}).status_code == 403
