"""Plan d'action — tests du 10/12 et retest du 19/12/2026 : objectifs et processus ajoutés à la main (PLA-09,
PLA-10, VIS-22), actions modifiables et reportables (PLA-06)."""
P = "/api/copilote/plan-action"


def test_objectif_manuel_ajout_avancement_suppression(client, compte):
    _, h = compte(plan="serenite")
    o = client.post(f"{P}/objectifs", headers=h, json={"titre": "Signer 5 clients", "cible": 5, "unite": "clients"}).json()
    r = client.patch(f"{P}/objectifs/{o['id']}", headers=h, json={"atteint": 2})
    assert r.status_code == 200 and r.json()["pourcentage"] == 40
    assert any(x["id"] == o["id"] for x in client.get(f"{P}/vue", headers=h).json()["objectifs"])
    assert client.delete(f"{P}/objectifs/{o['id']}", headers=h).status_code == 200
    assert client.get(f"{P}/vue", headers=h).json()["objectifs"] == []


def test_processus_manuel_ajout_et_suppression(client, compte):
    _, h = compte(plan="serenite")
    p = client.post(f"{P}/processus", headers=h, json={"titre": "Relancer mes devis", "rythme": "hebdomadaire"}).json()
    assert client.delete(f"{P}/processus/{p['id']}", headers=h).status_code == 200
    assert client.delete(f"{P}/processus/{p['id']}", headers=h).status_code == 404


def test_action_modifier_et_reporter(client, compte):
    _, h = compte(plan="serenite")
    a = client.post(f"{P}/actions", headers=h, json={"titre": "Appeler Paul"}).json()
    r = client.patch(f"{P}/actions/{a['id']}", headers=h, json={"titre": "Appeler Paul Martin", "echeance_le": "2027-01-05"})
    assert r.status_code == 200, r.text
    assert r.json()["titre"] == "Appeler Paul Martin" and r.json()["echeance"] == "5 janv."
    assert client.patch(f"{P}/actions/{a['id']}", headers=h, json={"echeance_le": "demain"}).status_code == 422


def test_objets_d_un_autre_compte_intouchables(client, compte):
    _, h1 = compte(plan="serenite")
    _, h2 = compte(plan="serenite")
    o = client.post(f"{P}/objectifs", headers=h1, json={"titre": "Privé", "cible": 1, "unite": "x"}).json()
    assert client.patch(f"{P}/objectifs/{o['id']}", headers=h2, json={"atteint": 1}).status_code == 404
    assert client.delete(f"{P}/objectifs/{o['id']}", headers=h2).status_code == 404
