"""Stockage des fichiers (local / Emergent) et bac à sable du développement local."""
import asyncio
import json
import smtplib

import httpx
import pytest
import requests

from services_partages.socle import bac_a_sable, stockage


# ── Stockage ──
def test_mode_par_defaut_emergent(monkeypatch):
    monkeypatch.delenv("STOCKAGE_FICHIERS", raising=False)
    assert stockage.mode() == "emergent"


def test_stockage_local_aller_retour(monkeypatch, tmp_path):
    monkeypatch.setenv("STOCKAGE_FICHIERS", "local")
    monkeypatch.setenv("STOCKAGE_LOCAL_DIR", str(tmp_path))
    chemin = stockage.deposer("zayado/uploads/u1/photo.png", b"\x89PNG", "image/png")
    assert chemin == "zayado/uploads/u1/photo.png"
    contenu, type_mime = stockage.lire(chemin)
    assert contenu == b"\x89PNG" and type_mime == "image/png"


def test_stockage_local_refuse_la_sortie_du_dossier(monkeypatch, tmp_path):
    monkeypatch.setenv("STOCKAGE_FICHIERS", "local")
    monkeypatch.setenv("STOCKAGE_LOCAL_DIR", str(tmp_path / "fichiers"))
    with pytest.raises(stockage.StockageIndisponible):
        stockage.deposer("../../etc/x", b"x")
    with pytest.raises(stockage.StockageIndisponible):
        stockage.lire("absent.png")


def test_emergent_redemande_une_cle_si_404(monkeypatch):
    monkeypatch.setenv("STOCKAGE_FICHIERS", "emergent")
    appels = []

    class R:
        def __init__(self, code, corps=None):
            self.status_code, self._corps, self.content, self.headers = code, corps or {}, b"ok", {"Content-Type": "image/png"}
        def json(self):
            return self._corps
        def raise_for_status(self):
            if self.status_code >= 400:
                raise requests.HTTPError(str(self.status_code))

    monkeypatch.setattr(stockage, "_cle_emergent", None)
    monkeypatch.setattr(stockage.requests, "post", lambda *a, **k: appels.append("init") or R(200, {"storage_key": f"k{len(appels)}"}))
    reponses = iter([R(404), R(200, {"path": "zayado/x.png"})])
    monkeypatch.setattr(stockage.requests, "put", lambda *a, **k: next(reponses))
    assert stockage.deposer("zayado/x.png", b"x", "image/png") == "zayado/x.png"
    assert appels == ["init", "init"]


def test_emergent_indisponible_leve_stockage_indisponible(monkeypatch):
    monkeypatch.setenv("STOCKAGE_FICHIERS", "emergent")
    monkeypatch.setattr(stockage, "_cle_emergent", None)
    def panne(*a, **k):
        raise requests.ConnectionError("panne")
    monkeypatch.setattr(stockage.requests, "post", panne)
    with pytest.raises(stockage.StockageIndisponible):
        stockage.lire("zayado/x.png")


# ── Bac à sable ──
@pytest.mark.parametrize("env,reels,attendu", [("dev", "", True), ("local", "", True), ("dev", "1", False),
                                              ("production", "", False), ("", "", False)])
def test_bac_a_sable_actif_seulement_en_dev(monkeypatch, env, reels, attendu):
    monkeypatch.setenv("ENV", env)
    monkeypatch.setenv("ENVOIS_REELS", reels)
    assert bac_a_sable.actif() is attendu


def test_installer_ne_fait_rien_en_production(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.setattr(bac_a_sable, "_installe", False)
    avant = httpx.AsyncClient.send
    assert bac_a_sable.installer() is False
    assert httpx.AsyncClient.send is avant


def test_email_brevo_capture():
    corps = json.dumps({"sender": {"email": "noreply@zayado.net", "name": "Zayado"}, "to": [{"email": "client@exemple.fr"}],
                        "subject": "Bienvenue", "htmlContent": "<p>Bonjour</p>"}).encode()
    statut, reponse, message = bac_a_sable.reponse_simulee("POST", "https://api.brevo.com/v3/smtp/email", corps)
    assert statut == 201 and reponse["messageId"]
    assert message["a"] == ["client@exemple.fr"] and message["sujet"] == "Bienvenue"


def test_relais_emergent_capture():
    corps = json.dumps({"to": ["a@b.fr"], "subject": "S", "html": "<b>x</b>"}).encode()
    r = bac_a_sable.reponse_simulee("POST", "https://integrations.emergentagent.com/api/v1/email/send", corps)
    assert r[2]["a"] == ["a@b.fr"]


@pytest.mark.parametrize("methode,url,intercepte", [
    ("POST", "https://api.brevo.com/v3/contacts", True),
    ("POST", "https://api.brevo.com/v3/emailCampaigns", True),
    ("GET", "https://api.brevo.com/v3/account", False),
    ("POST", "https://api.telegram.org/botX/sendMessage", True),
    ("POST", "https://fcm.googleapis.com/fcm/send/abc", True),
    ("POST", "https://api.mollie.com/v2/payments", False),
    ("POST", "https://api.openai.com/v1/chat/completions", False),
])
def test_cibles_interceptees(methode, url, intercepte):
    assert (bac_a_sable.reponse_simulee(methode, url, b"{}") is not None) is intercepte


def test_remise_smtp(monkeypatch):
    envois = []

    class FauxSMTP:
        def __init__(self, hote, port, timeout):
            envois.append((hote, port))
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def send_message(self, m, to_addrs):
            envois.append((m["Subject"], tuple(to_addrs)))

    monkeypatch.setenv("SMTP_CAPTURE_HOTE", "mailpit")
    monkeypatch.setattr(smtplib, "SMTP", FauxSMTP)
    bac_a_sable.remettre({"de": "n@z.net", "nom": "Z", "a": ["c@e.fr"], "cc": [], "cci": ["d@e.fr"],
                          "sujet": "Test", "html": "<p>x</p>", "texte": ""})
    assert envois == [("mailpit", 1025), ("Test", ("c@e.fr", "d@e.fr"))]


def test_interception_httpx_et_requests_de_bout_en_bout(monkeypatch):
    """Installé en dev : aucun appel réseau vers Brevo, réponses simulées ; restaure les méthodes ensuite."""
    monkeypatch.setenv("ENV", "dev")
    monkeypatch.delenv("ENVOIS_REELS", raising=False)
    monkeypatch.delenv("SMTP_CAPTURE_HOTE", raising=False)
    monkeypatch.setattr(bac_a_sable, "_installe", False)
    monkeypatch.setattr(httpx.AsyncClient, "send", httpx.AsyncClient.send)
    monkeypatch.setattr(httpx.Client, "send", httpx.Client.send)
    monkeypatch.setattr(requests.Session, "send", requests.Session.send)
    assert bac_a_sable.installer() is True

    async def envoi_async():
        async with httpx.AsyncClient() as c:
            # build_request + send : conftest remplace AsyncClient.post (réseau coupé pendant les tests).
            return await c.send(c.build_request("POST", "https://api.brevo.com/v3/smtp/email",
                                                json={"to": [{"email": "x@y.fr"}], "subject": "S"}))
    r = asyncio.run(envoi_async())
    assert r.status_code == 201 and r.json()["messageId"]
    assert httpx.Client().post("https://api.telegram.org/botX/sendMessage", json={}).json()["ok"] is True
    assert requests.post("https://fcm.googleapis.com/fcm/send/x", data=b"chiffre").status_code == 201
