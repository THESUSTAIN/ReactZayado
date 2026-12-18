"""Tableaux Vision : aucune perte de données par écrasement (audit du 10/12/2026, VIS-02).

- un board qui contient des cartes n'est jamais vidé sans intention explicite (`vider: true`) ;
- une clé de board inconnue n'écrit plus dans le premier board (« perso ») ;
- chaque écriture qui retire des cartes garde la version précédente, qui se restaure ;
- les mêmes garde-fous valent pour un board partagé.
"""

C1 = {"id": "c1", "type": "note", "x": 10, "y": 10, "label": "Carte 1"}
C2 = {"id": "c2", "type": "note", "x": 40, "y": 40, "label": "Carte 2"}
C3 = {"id": "c3", "type": "sticky", "x": 80, "y": 80, "label": "Carte 3"}


def _cartes(client, h, board="perso"):
    r = client.get(f"/api/vision/board?board={board}", headers=h)
    assert r.status_code == 200, r.text
    return r.json()["cards"]


def _sauver(client, h, cards, board="perso", **extra):
    return client.put(f"/api/vision/board?board={board}", json={"cards": cards, **extra}, headers=h)


def test_board_rempli_jamais_vide_sans_intention(client, compte):
    _, h = compte(plan="serenite")
    assert _sauver(client, h, [C1, C2]).status_code == 200
    r = _sauver(client, h, [])
    assert r.status_code == 409
    assert "rien n'a été effacé" in r.json()["detail"]
    assert [c["id"] for c in _cartes(client, h)] == ["c1", "c2"]
    # vider volontairement reste possible
    assert _sauver(client, h, [], vider=True).status_code == 200
    assert _cartes(client, h) == []
    # un board déjà vide se réenregistre vide sans difficulté
    assert _sauver(client, h, []).status_code == 200


def test_cle_inconnue_n_ecrase_plus_le_premier_board(client, compte):
    _, h = compte(plan="serenite")
    assert _sauver(client, h, [C1]).status_code == 200
    r = _sauver(client, h, [C3], board="board-supprime")
    assert r.status_code == 404
    assert [c["id"] for c in _cartes(client, h)] == ["c1"]
    # « elan » garde son comportement historique : la vue du mur Élan lit et écrit le premier board
    assert [c["id"] for c in _cartes(client, h, "elan")] == ["c1"]
    assert _sauver(client, h, [C1, C2], board="elan").status_code == 200
    assert [c["id"] for c in _cartes(client, h)] == ["c1", "c2"]


def test_historique_et_restauration(client, compte):
    _, h = compte(plan="serenite")
    assert _sauver(client, h, [C1, C2, C3]).status_code == 200
    assert _sauver(client, h, [C1]).status_code == 200            # 2 cartes retirées → version gardée
    v = client.get("/api/vision/boards/perso/historique", headers=h).json()["versions"]
    assert v and v[0]["nb"] == 3 and v[0]["raison"] == "suppression"
    r = client.post(f"/api/vision/boards/perso/historique/{v[0]['id']}/restaurer", headers=h)
    assert r.status_code == 200 and r.json()["count"] == 3
    assert [c["id"] for c in _cartes(client, h)] == ["c1", "c2", "c3"]
    # la restauration se défait : l'état d'avant (1 carte) est lui-même dans l'historique
    v2 = client.get("/api/vision/boards/perso/historique", headers=h).json()["versions"]
    assert v2[0]["raison"] == "avant_restauration" and v2[0]["nb"] == 1


def test_historique_privé_et_borne(client, compte):
    _, h = compte(plan="serenite")
    _, autre = compte(plan="serenite")
    assert _sauver(client, h, [C1, C2]).status_code == 200
    assert _sauver(client, h, [C1]).status_code == 200
    vid = client.get("/api/vision/boards/perso/historique", headers=h).json()["versions"][0]["id"]
    # un autre compte ne voit pas et ne restaure pas mes versions
    assert client.get("/api/vision/boards/perso/historique", headers=autre).json()["versions"] == []
    assert client.post(f"/api/vision/boards/perso/historique/{vid}/restaurer", headers=autre).status_code == 404
    # au plus 30 versions par board
    cartes = [dict(C1, id=f"n{i}") for i in range(40)]
    assert _sauver(client, h, cartes).status_code == 200
    for i in range(35):
        assert _sauver(client, h, cartes[: 39 - i]).status_code == 200
    assert len(client.get("/api/vision/boards/perso/historique", headers=h).json()["versions"]) == 30


def test_suppression_d_un_board_garde_son_contenu(client, compte):
    import asyncio
    import server
    from sqlalchemy import select
    _, h = compte(plan="serenite")
    assert client.post("/api/vision/boards", json={"nom": "Projet X"}, headers=h).status_code == 200
    assert _sauver(client, h, [C1, C2], board="projet-x").status_code == 200
    assert client.delete("/api/vision/boards/projet-x", headers=h).status_code == 200

    async def lire():
        async with server.async_session() as db:
            return list((await db.execute(select(server.VisionBoardHistorique).where(
                server.VisionBoardHistorique.cle == "projet-x",
                server.VisionBoardHistorique.raison == "board_supprime"))).scalars())
    lignes = asyncio.run(lire())
    assert any(len(x.cards) == 2 for x in lignes)


def test_board_partage_protege(client, compte):
    _, h_prop = compte(plan="serenite")
    email_invite, h_invite = compte(plan="serenite")
    assert _sauver(client, h_prop, [C1, C2]).status_code == 200
    assert client.post("/api/vision/boards/perso/inviter", json={"email": email_invite}, headers=h_prop).status_code == 200
    owner_id = client.get("/api/vision/partages", headers=h_invite).json()["boards"][0]["owner"]
    r = client.put(f"/api/vision/partages/perso?owner={owner_id}", json={"cards": []}, headers=h_invite)
    assert r.status_code == 409
    assert [c["id"] for c in _cartes(client, h_prop)] == ["c1", "c2"]
    # une modification normale du collaborateur passe et l'état précédent est gardé
    assert client.put(f"/api/vision/partages/perso?owner={owner_id}", json={"cards": [C1]}, headers=h_invite).status_code == 200
    v = client.get("/api/vision/boards/perso/historique", headers=h_prop).json()["versions"]
    assert v[0]["nb"] == 2 and v[0]["par_moi"] is False
