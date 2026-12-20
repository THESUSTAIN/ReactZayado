"""Radar de VisionAct (/api/copilote/radar) — corrections des tests du 10/12 et du retest du 19/12/2026.

RAD-19 fiche prospect + suppression à double confirmation (nom retapé, vérifié par le serveur) ;
RAD-18 « Écarté » retire les actions à faire du Plan ; RAD-07 clôtures pour insuffisance d'actif ;
RAD-06 / RAD-14 aucun détail technique (clé à fournir) montré à un client."""
import json

R = "/api/copilote/radar"


def _plan(client, h):
    return json.dumps(client.get("/api/copilote/plan-action/vue", headers=h).json(), ensure_ascii=False)


def _prospect(client, h, nom="Boulangerie Martin"):
    r = client.post(f"{R}/prospects", headers=h, json={"nom": nom, "action": True})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_fiche_prospect_coordonnees_notes_et_actions(client, compte):
    _, h = compte(plan="serenite")
    pid = _prospect(client, h)
    f = client.get(f"{R}/prospects/{pid}/fiche", headers=h).json()
    assert f["nom"] == "Boulangerie Martin" and f["coordonnees"]["email"] == ""
    assert [a["titre"] for a in f["actions"]] == ["Premier contact : Boulangerie Martin"]
    r = client.put(f"{R}/prospects/{pid}/fiche", headers=h, json={
        "coordonnees": {"contact": "Paul Martin", "email": "paul@exemple.fr", "telephone": "0600000000"},
        "notes": "Rappeler après le 5."})
    assert r.status_code == 200, r.text
    f = client.get(f"{R}/prospects/{pid}/fiche", headers=h).json()
    assert f["coordonnees"]["contact"] == "Paul Martin" and f["notes"] == "Rappeler après le 5."


def test_suppression_exige_le_nom_retape(client, compte):
    _, h = compte(plan="serenite")
    pid = _prospect(client, h, "TEST Claude à supprimer")
    # sans confirmation, ou avec un autre nom : refusé par le serveur, rien n'est supprimé
    assert client.request("DELETE", f"{R}/prospects/{pid}", headers=h, json={}).status_code == 422
    r = client.request("DELETE", f"{R}/prospects/{pid}", headers=h, json={"confirmation": "TEST Claude"})
    assert r.status_code == 422 and "TEST Claude à supprimer" in r.json()["detail"]
    assert client.get(f"{R}/prospects/{pid}/fiche", headers=h).status_code == 200
    # nom exact (casse et espaces ignorés) : supprimé, et son action à faire quitte le Plan
    r = client.request("DELETE", f"{R}/prospects/{pid}", headers=h, json={"confirmation": "  test claude à SUPPRIMER "})
    assert r.status_code == 200 and r.json() == {"id": pid, "supprime": True, "actions_retirees": 1}
    assert client.get(f"{R}/prospects/{pid}/fiche", headers=h).status_code == 404
    assert "TEST Claude à supprimer" not in _plan(client, h)


def test_suppression_reservee_au_proprietaire(client, compte):
    _, h1 = compte(plan="serenite")
    _, h2 = compte(plan="serenite")
    pid = _prospect(client, h1, "Client privé")
    assert client.request("DELETE", f"{R}/prospects/{pid}", headers=h2, json={"confirmation": "Client privé"}).status_code == 404
    assert client.get(f"{R}/prospects/{pid}/fiche", headers=h2).status_code == 404


def test_ecarter_un_prospect_retire_son_premier_contact(client, compte):
    _, h = compte(plan="serenite")
    pid = _prospect(client, h, "Garage Durand")
    assert "Premier contact : Garage Durand" in _plan(client, h)
    assert client.patch(f"{R}/prospects/{pid}", headers=h, json={"etape": "ecarte"}).status_code == 200
    assert "Premier contact : Garage Durand" not in _plan(client, h)
    assert client.get(f"{R}/prospects/{pid}/fiche", headers=h).json()["etape"] == "ecarte"  # le prospect reste


def test_cloture_insuffisance_actif_n_est_pas_un_redressement():
    from routers.copilote import _depuis_bodacc
    from routers.radar import _signal
    base = {"id": "1", "dateparution": "2026-12-01", "familleavis": "collective",
            "listepersonnes": json.dumps({"personne": {"typePersonne": "pm", "denomination": "SARL Test"}})}
    cloture = _depuis_bodacc({**base, "jugement": json.dumps({"nature": "Jugement de clôture pour insuffisance d'actif"})}, "69")
    redressement = _depuis_bodacc({**base, "jugement": json.dumps({"nature": "Jugement d'ouverture d'une procédure de redressement judiciaire"})}, "69")
    assert cloture["categorie"] == "cloture" and "Redressement" not in cloture["pourquoi"]
    assert redressement["categorie"] == "procedure"
    # signaux enregistrés avant la correction : reclassés à la lecture
    ancien = {**cloture, "categorie": "procedure", "pourquoi": "Redressement ou sauvegarde en cours…", "fraicheur": ""}
    s = _signal(ancien)
    assert s.categorie == "cloture" and "Redressement" not in s.pourquoi


def test_aucun_detail_technique_pour_un_client(client, compte):
    _, h = compte(plan="serenite")
    for mode in ("entreprises", "particuliers"):
        sources = client.get(f"{R}/vue?mode={mode}", headers=h).json()["sources"]
        texte = json.dumps(sources, ensure_ascii=False)
        assert "à fournir" not in texte and "Clé" not in texte, texte
