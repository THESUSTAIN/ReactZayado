"""La grille publique dit l'essai RÉELLEMENT appliqué au paiement (ESSAI_* sur Railway) : les textes de l'appli
(« X mois pour 1 € », CGV, FAQ) le lisent au lieu d'un « 2 mois » écrit en dur (audit 07/11 VEN-06, 10/12 TAR-06).
Aucune valeur n'est décidée ici : le défaut du code (60 jours) reste inchangé."""


def test_grille_expose_l_essai_par_defaut(client, monkeypatch):
    monkeypatch.delenv("ESSAI_JOURS", raising=False)
    monkeypatch.delenv("ESSAI_PRIX", raising=False)
    e = client.get("/api/tarifs/grille").json()["essai"]
    assert e["jours"] == 60 and e["mois"] == 2 and e["prix"] == 1.0 and e["actif"] is True
    assert "serenite" in e["plans"]


def test_grille_suit_la_configuration(client, monkeypatch):
    monkeypatch.setenv("ESSAI_JOURS", "30")
    e = client.get("/api/tarifs/grille").json()["essai"]
    assert e["jours"] == 30 and e["mois"] == 1
