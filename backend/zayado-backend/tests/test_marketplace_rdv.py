"""Prise de rendez-vous des services (marketplace_rdv_ext, 2026-12-06) : agenda du vendeur, créneaux, réservation
payée avec la commande, annulations."""
from datetime import date, timedelta

from tests.test_commandes_marketplace import _commander, _vendeur, DESCRIPTION

PLAGES = {"items": [{"jour": j, "debut": "09:00", "fin": "12:00"} for j in range(7)]}


def _service_rdv(client, compte, nom="Cabinet Agenda", **service):
    _, h, _ = _vendeur(client, compte, nom)
    corps = {"titre": "Séance de coaching", "prix": "80", "type": "service", "description": DESCRIPTION,
             "service": {"modalite": "en_ligne", "duree_minutes": 60, "rdv": True, "delai_heures": 0, **service}}
    p = client.post("/api/vendeur/produits", headers=h, json=corps).json()
    assert client.post(f"/api/vendeur/produits/{p['id']}/mettre-en-ligne", headers=h).status_code == 200
    assert client.put("/api/vendeur/agenda/disponibilites", headers=h, json=PLAGES).status_code == 200
    return h, p["id"]


def _jour(client, pid, decalage=2):
    du = (date.today() + timedelta(days=decalage)).isoformat()
    return client.get(f"/api/catalogue/produits/{pid}/creneaux?du={du}&jours=1").json()["jours"][0]


def test_duree_obligatoire_et_plages_valides(client, compte):
    _, h, _ = _vendeur(client, compte, "Cabinet Règles")
    p = client.post("/api/vendeur/produits", headers=h, json={"titre": "Atelier", "prix": "30", "type": "service",
                    "description": DESCRIPTION, "service": {"modalite": "en_ligne", "rdv": True}}).json()
    assert any("durée" in e for e in client.get(f"/api/vendeur/produits/{p['id']}/verifier", headers=h).json()["erreurs"])
    chevauche = {"items": [{"jour": 0, "debut": "09:00", "fin": "12:00"}, {"jour": 0, "debut": "11:00", "fin": "13:00"}]}
    assert client.put("/api/vendeur/agenda/disponibilites", headers=h, json=chevauche).status_code == 422
    assert client.put("/api/vendeur/agenda/disponibilites", headers=h,
                      json={"items": [{"jour": 1, "debut": "18:00", "fin": "09:00"}]}).status_code == 422


def test_creneaux_reservation_paiement_annulation(client, compte, env):
    env(ENV="local")
    hv, pid = _service_rdv(client, compte)
    jour = _jour(client, pid)
    assert [c["libelle"] for c in jour["creneaux"]] == ["09:00", "10:00", "11:00"]
    _, hc = compte()
    _, autre = compte()
    # Sans créneau : un service réservable ne s'achète pas.
    r = _commander(client, hc, [{"produit_id": pid, "quantite": 1}])
    assert r.status_code == 409 and "créneau" in r.json()["detail"]["problemes"][0]["motif"]
    rdv = client.post("/api/marketplace/rendez-vous", headers=hc,
                      json={"produit_id": pid, "debut": jour["creneaux"][0]["debut"], "note": "Premier rendez-vous"}).json()
    assert rdv["statut"] == "en_attente" and rdv["minutes_pour_payer"] == 30
    assert [c["libelle"] for c in _jour(client, pid)["creneaux"]] == ["10:00", "11:00"]   # bloqué le temps de payer
    assert client.post("/api/marketplace/rendez-vous", headers=autre,
                       json={"produit_id": pid, "debut": jour["creneaux"][0]["debut"]}).status_code == 409
    # Le rendez-vous d'un autre client ne peut pas être payé.
    assert _commander(client, autre, [{"produit_id": pid, "quantite": 1, "rendez_vous_id": rdv["id"]}]).status_code == 409
    corps = _commander(client, hc, [{"produit_id": pid, "quantite": 3, "rendez_vous_id": rdv["id"]}]).json()
    assert corps["commande"]["statut"] == "paid" and corps["commande"]["montant"] == 80   # quantité ramenée à 1
    assert corps["commande"]["lignes"][0]["rendez_vous_id"] == rdv["id"]
    mes = client.get("/api/marketplace/rendez-vous", headers=hc).json()["items"]
    assert mes[0]["statut"] == "confirme" and mes[0]["commande_id"] == corps["commande"]["id"]
    vendeur = client.get("/api/vendeur/rendez-vous", headers=hv).json()["items"]
    assert vendeur[0]["id"] == rdv["id"] and vendeur[0]["note_client"] == "Premier rendez-vous"
    # Nom affichable (« Prénom N. » ou « Client XXXXXX »), jamais l'e-mail du client.
    assert vendeur[0]["client_nom"] and "@" not in vendeur[0]["client_nom"] and "@" not in str(vendeur[0])
    assert client.post(f"/api/vendeur/rendez-vous/{rdv['id']}/annuler", headers=hv, json={}).status_code == 422
    assert client.post(f"/api/marketplace/rendez-vous/{rdv['id']}/annuler", headers=autre, json={}).status_code == 404
    assert client.post(f"/api/marketplace/rendez-vous/{rdv['id']}/annuler", headers=hc, json={"motif": "Empêchement"}).json()["statut"] == "annule"
    assert len(_jour(client, pid)["creneaux"]) == 3   # créneau libéré


def test_prevenance_et_absences(client, compte, env):
    env(ENV="local")
    hv, pid = _service_rdv(client, compte, "Cabinet Prévenance", delai_heures=72)
    assert _jour(client, pid, decalage=1)["creneaux"] == []        # moins de 72 h : rien
    assert len(_jour(client, pid, decalage=5)["creneaux"]) == 3
    j5 = date.today() + timedelta(days=5)
    client.post("/api/vendeur/agenda/absences", headers=hv,
                json={"debut": f"{j5.isoformat()}T00:00:00+00:00", "fin": f"{(j5 + timedelta(days=1)).isoformat()}T00:00:00+00:00",
                      "motif": "Congés"})
    assert _jour(client, pid, decalage=5)["creneaux"] == []
    _, hc = compte()
    jour = _jour(client, pid, decalage=6)
    rdv = client.post("/api/marketplace/rendez-vous", headers=hc, json={"produit_id": pid, "debut": jour["creneaux"][0]["debut"]}).json()
    _commander(client, hc, [{"produit_id": pid, "quantite": 1, "rendez_vous_id": rdv["id"]}])
    # Confirmé, à plus de 72 h : le client peut annuler ; le vendeur peut marquer réalisé un autre.
    assert client.post(f"/api/vendeur/rendez-vous/{rdv['id']}/realise", headers=hv).json()["statut"] == "realise"
    assert client.post(f"/api/marketplace/rendez-vous/{rdv['id']}/annuler", headers=hc, json={}).status_code == 409
