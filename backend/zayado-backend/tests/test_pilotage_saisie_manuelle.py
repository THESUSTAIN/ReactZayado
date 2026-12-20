"""CHI-04 (tests du 10/12, retest du 19/12/2026) : sans fichier comptable, on saisit son CA à la main."""
P = "/api/copilote/pilotage"


def test_saisie_manuelle_du_ca_alimente_les_chiffres(client, compte):
    _, h = compte(plan="serenite")
    r = client.post(f"{P}/saisie", headers=h, json={"mois": "2026-11", "revenus": 4200, "charges_fixes": 1500,
                                                     "charges_variables": 600, "ventes": 6, "tresorerie": 8000})
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["revenus_mois"] == 4200 and v["depenses_mois"] == 2100 and v["resultat_mois"] == 2100
    assert v["tresorerie"]["solde"] == 8000 and v["tresorerie"]["source"] == "saisie manuelle"
    assert v["imports"][0]["format"] == "Saisie manuelle"
    assert v["point_mort"]["clients_necessaires"] >= 1


def test_nouvelle_saisie_du_meme_mois_remplace_et_se_retire(client, compte):
    _, h = compte(plan="serenite")
    client.post(f"{P}/saisie", headers=h, json={"mois": "2026-11", "revenus": 1000})
    v = client.post(f"{P}/saisie", headers=h, json={"mois": "2026-11", "revenus": 3000}).json()
    assert len(v["imports"]) == 1 and v["revenus_mois"] == 3000
    assert client.delete(f"{P}/imports/{v['imports'][0]['id']}", headers=h).status_code == 200
    assert client.get(f"{P}/vue", headers=h).json()["imports"] == []


def test_saisie_validee(client, compte):
    _, h = compte(plan="serenite")
    assert client.post(f"{P}/saisie", headers=h, json={"mois": "2026-13", "revenus": 10}).status_code == 422
    assert client.post(f"{P}/saisie", headers=h, json={"mois": "2026-11", "revenus": -5}).status_code == 422
