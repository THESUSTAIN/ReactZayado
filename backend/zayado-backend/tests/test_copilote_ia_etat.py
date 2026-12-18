"""Copilote IA : une clé présente mais refusée (crédit épuisé, clé révoquée, modèle retiré) n'est plus
affichée « IA OK » ; l'admin voit la cause et peut tester ; l'utilisateur lit un message clair
(audit du 10/12/2026, GÉN-19)."""
import httpx
import pytest

import llm_mammouth as L


@pytest.fixture(autouse=True)
def _etat_propre():
    sauvegarde = dict(L.ETAT_IA)
    L.ETAT_IA.update(dernier_succes=0.0, derniere_erreur=0.0, statut_http=None, cause="", fournisseur="")
    yield
    L.ETAT_IA.clear()
    L.ETAT_IA.update(sauvegarde)


def _admin(client, compte):
    from tests.test_admin import _admin as admin_reel   # le rôle est dans le jeton : reconnexion après le changement
    return admin_reel(client, compte)


@pytest.mark.parametrize("statut,mot", [(401, "Clé refusée"), (402, "Crédit épuisé"), (404, "MAMMOTH_MODEL"),
                                        (429, "Limite"), (503, "en panne"), ("reseau", "injoignable")])
def test_causes_lisibles(statut, mot):
    assert mot in L.cause_lisible(statut)


def test_cle_presente_mais_refusee_n_est_plus_ok(client, compte, env, monkeypatch):
    env(MAMMOTH_API_KEY="cle-test")
    h = _admin(client, compte)

    async def _refus(self, url, **kw):
        return httpx.Response(402, content=b'{"error":"insufficient credit"}')
    monkeypatch.setattr(httpx.AsyncClient, "post", _refus)
    r = client.post("/api/admin/diagnostics/ia/tester", headers=h)
    assert r.status_code == 200
    d = r.json()
    assert d["ok"] is False and d["statut"] == 402 and "Crédit épuisé" in d["cause"]
    assert "cle-test" not in r.text
    diag = client.get("/api/admin/diagnostics", headers=h).json()
    ia = next(b for b in diag["branchements"] if b["cle"] == "ia")
    assert ia["ok"] is False and "Crédit épuisé" in ia["effet"]
    assert diag["ia_texte"]["en_panne"] is True and diag["ia_texte"]["configuree"] is True
    statut = client.get("/api/ia/statut", headers=h).json()
    assert statut["ia_active"] is False and statut["en_panne"] is True

    async def _ok(self, url, **kw):
        return httpx.Response(200, json={"choices": [{"message": {"content": "OK"}}]})
    monkeypatch.setattr(httpx.AsyncClient, "post", _ok)
    d = client.post("/api/admin/diagnostics/ia/tester", headers=h).json()
    assert d["ok"] is True and d["fournisseur"] == "mammouth"
    assert client.get("/api/ia/statut", headers=h).json()["ia_active"] is True


def test_test_ia_sans_cle(client, compte, env):
    env(MAMMOTH_API_KEY="", EMERGENT_LLM_KEY="")
    d = client.post("/api/admin/diagnostics/ia/tester", headers=_admin(client, compte)).json()
    assert d["ok"] is False and "Aucune clé" in d["cause"]


def test_test_ia_reserve_aux_admins(client, compte):
    _, h = compte()
    assert client.post("/api/admin/diagnostics/ia/tester", headers=h).status_code == 403


def test_message_de_repli_clair_pour_l_utilisateur():
    import server
    texte = server._repli("Comment trouver des clients ?")
    assert "Réponse locale de repli" not in texte
    assert "momentanément indisponible" in texte and "repose-la" in texte


def test_paiements_en_mode_test_signales(client, compte, env):
    """Clé Mollie test_ : le diagnostic admin signale qu'aucun vrai paiement n'est encaissé (TEC-09)."""
    h = _admin(client, compte)
    env(MOLLIE_API_KEY="test_" + "x" * 30)
    b = next(x for x in client.get("/api/admin/diagnostics", headers=h).json()["branchements"] if x["cle"] == "paiement_mode")
    assert b["ok"] is False and b["critique"] is True
    env(MOLLIE_API_KEY="live_" + "x" * 30)
    b = next(x for x in client.get("/api/admin/diagnostics", headers=h).json()["branchements"] if x["cle"] == "paiement_mode")
    assert b["ok"] is True
