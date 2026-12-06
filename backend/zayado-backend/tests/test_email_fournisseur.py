"""Fournisseur d'e-mails global (Admin › Configuration des SSO) : un seul service pour l'App et la Marketplace.

  • 9 fournisseurs, SMTP ou API ; source env / base (USER_BD_EMAIL_KEYS, false par défaut) ; secrets chiffrés, jamais renvoyés ;
  • jamais de fournisseur actif incomplet (sinon plus aucun e-mail, liens magiques compris) ;
  • send_email passe par le fournisseur choisi ; « automatique » garde le comportement historique ;
  • les interrupteurs du lien magique restent par application, l'envoi est commun.
"""
import json
import smtplib

import pytest
from cryptography.fernet import Fernet

import email_config_ext as E
import server


@pytest.fixture
def email_propre(client):
    from sqlalchemy import delete

    async def vider():
        async with server.async_session() as db:
            await db.execute(delete(E.EmailConfig))
            await db.commit()
        await E.rafraichir(ttl=0)
    client.portal.call(vider)
    yield
    client.portal.call(vider)


def test_vue_reservee_aux_admins_sans_secret_et_liste_complete(client, compte, env, email_propre):
    _, h_client = compte()
    assert client.get("/api/admin/email/config", headers=h_client).status_code == 403
    _, h = compte(role="admin")
    env(BREVO_API_KEY="xkeysib-tres-secret", BREVO_SENDER_EMAIL="noreply@exemple.test", BREVO_WAITLIST_LIST_ID="12",
        USER_BD_EMAIL_KEYS="false", USER_BD_SSO_KEYS="true")
    r = client.get("/api/admin/email/config", headers=h)
    assert r.status_code == 200 and "xkeysib-tres-secret" not in r.text
    d = r.json()
    assert d["source"] == "env" and d["variable_source"] == "USER_BD_EMAIL_KEYS"
    # Absente ou vide : false (serveur), même si USER_BD_SSO_KEYS vaut true.
    env(USER_BD_EMAIL_KEYS="")
    assert client.get("/api/admin/email/config", headers=h).json()["source"] == "env"
    env(USER_BD_SSO_KEYS="false")
    assert d["selection"]["fournisseur"] == "automatique" and d["operationnel"] is True
    ids = [f["id"] for f in d["fournisseurs"]]
    assert ids == ["smtp_perso", "microsoft365", "brevo", "gmail_smtp", "gmail_api", "sendernet", "amazon_ses", "resend", "mailchimp"]
    brevo = next(f for f in d["fournisseurs"] if f["id"] == "brevo")
    assert set(brevo["modes"]) == {"api", "smtp"} and brevo["modes"]["api"]["configure"] is True
    champs = {c["id"]: c for c in brevo["modes"]["api"]["champs"]}
    assert champs["api_key"]["variable"] == "BREVO_API_KEY" and "valeur" not in champs["api_key"]
    assert champs["liste_attente"]["valeur"] == "12" and champs["expediteur"]["variable"] == "BREVO_SENDER_EMAIL"


def test_selection_refusee_si_incomplete_et_saisie_chiffree_en_base(client, compte, env, email_propre):
    _, h = compte(role="admin")
    env(USER_BD_EMAIL_KEYS="true", FERNET_KEY="")
    r = client.put("/api/admin/email/resend/identifiants", headers=h, json={"valeurs": {"api_key": "re_secret", "expediteur": "a@exemple.test"}})
    assert r.status_code == 503 and "FERNET_KEY" in r.json()["detail"]      # aucune clé générée
    env(FERNET_KEY=Fernet.generate_key().decode())
    assert client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "resend", "mode": "api"}).status_code == 409
    assert client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "gmail_smtp", "mode": "api"}).status_code == 422
    assert client.put("/api/admin/email/resend/identifiants", headers=h, json={"valeurs": {"expediteur": "pas-une-adresse"}}).status_code == 422
    assert client.put("/api/admin/email/resend/identifiants", headers=h, json={"valeurs": {"pirate": "x"}}).status_code == 422
    r = client.put("/api/admin/email/resend/identifiants", headers=h, json={"valeurs": {"api_key": "re_secret", "expediteur": "a@exemple.test"}})
    assert r.status_code == 200 and "re_secret" not in r.text

    async def lire():
        async with server.async_session() as db:
            return await db.get(E.EmailConfig, "resend")
    ligne = client.portal.call(lire)
    assert "re_secret" not in (ligne.secrets_chiffres or "") and "api_key" in json.loads(ligne.secrets_chiffres)
    r = client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "resend", "mode": "api"})
    assert r.status_code == 200 and r.json()["selection"] == {**r.json()["selection"], "fournisseur": "resend", "mode": "api"}
    assert r.json()["operationnel"] is True
    # Le fournisseur actif ne peut être ni vidé ni effacé.
    assert client.put("/api/admin/email/resend/identifiants", headers=h, json={"valeurs": {"expediteur": ""}}).status_code == 409
    assert client.delete("/api/admin/email/resend/identifiants", headers=h).status_code == 409
    # Journal admin : aucun secret.
    journal = client.get("/api/admin/journal", headers=h).json()["items"]
    assert "re_secret" not in json.dumps(journal)


def test_send_email_passe_par_le_fournisseur_choisi(client, compte, env, email_propre, monkeypatch):
    _, h = compte(role="admin")
    env(USER_BD_EMAIL_KEYS="true", FERNET_KEY=Fernet.generate_key().decode())
    client.put("/api/admin/email/smtp_perso/identifiants", headers=h, json={"valeurs": {
        "hote": "smtp.exemple.test", "port": "2525", "securite": "starttls", "utilisateur": "u", "mot_de_passe": "mdp-smtp",
        "expediteur": "noreply@exemple.test", "nom": "Zayado Test"}})
    assert client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "smtp_perso", "mode": "smtp"}).status_code == 200
    envoyes = []

    def faux_smtp(hote, port, securite, utilisateur, mdp, msg):
        envoyes.append((hote, port, securite, utilisateur, mdp, msg["To"], msg["From"]))
        return "<id@exemple.test>"
    monkeypatch.setattr(E, "_smtp_envoyer", faux_smtp)
    ident = client.portal.call(lambda: server.send_email(to="dest@exemple.test", subject="Essai", html="<p>ok</p>"))
    assert ident == "<id@exemple.test>"
    assert envoyes == [("smtp.exemple.test", 2525, "starttls", "u", "mdp-smtp", "dest@exemple.test", "Zayado Test <noreply@exemple.test>")]
    # Lien magique opérationnel des deux côtés, avec le même service.
    vue = client.get("/api/admin/sso/config", headers=h).json()
    lien = next(m for m in vue["methodes"] if m["id"] == "lien_magique")
    assert lien["applications"]["app"]["operationnel"] and lien["applications"]["marketplace"]["operationnel"]
    # Échec du fournisseur : message clair, sans secret.

    def refus(*a):
        raise smtplib.SMTPAuthenticationError(535, b"bad")
    monkeypatch.setattr(E, "_smtp_envoyer", refus)
    r = client.post("/api/admin/email/tester", headers=h)
    assert r.status_code == 502 and "authentification" in r.json()["detail"] and "mdp-smtp" not in r.text
    # Destinataire de test facultatif : adresse saisie, sinon l'administrateur ; adresse invalide refusée.
    monkeypatch.setattr(E, "_smtp_envoyer", faux_smtp)
    r = client.post("/api/admin/email/tester", headers=h, json={"destinataire": "Essai@Exemple.test"})
    assert r.status_code == 200 and r.json()["destinataire"] == "essai@exemple.test" and envoyes[-1][5] == "essai@exemple.test"
    assert client.post("/api/admin/email/tester", headers=h, json={"destinataire": ""}).json()["destinataire"].endswith("@zayado.test")
    assert client.post("/api/admin/email/tester", headers=h, json={"destinataire": "pas-une-adresse"}).status_code == 422


def test_sans_aucun_service_le_lien_magique_n_est_pas_operationnel(client, compte, env, email_propre, monkeypatch):
    _, h = compte(role="admin")
    monkeypatch.delenv("BREVO_API_KEY", raising=False)
    monkeypatch.delenv("EMERGENT_EMAIL_KEY", raising=False)
    d = client.get("/api/admin/email/config", headers=h).json()
    assert d["operationnel"] is False and d["raisons"]
    assert client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "automatique"}).status_code == 409
    vue = client.get("/api/admin/sso/config", headers=h).json()
    lien = next(m for m in vue["methodes"] if m["id"] == "lien_magique")
    assert lien["applications"]["app"]["operationnel"] is False


def test_api_brevo_et_resend_formats(monkeypatch):
    import asyncio
    vus = []

    class Rep:
        status_code = 201

        def __init__(self, data):
            self._d = data

        def raise_for_status(self):
            pass

        def json(self):
            return self._d

    class Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, json=None, headers=None, data=None):
            vus.append((url, json, headers))
            return Rep({"messageId": "b-1", "id": "r-1"})
    monkeypatch.setattr(E.httpx, "AsyncClient", Client)
    assert asyncio.run(E._via_api("brevo", {"api_key": "k"}, "a@x.test", "Z", "d@x.test", "S", "<p>h</p>")) == "b-1"
    assert vus[-1][0] == "https://api.brevo.com/v3/smtp/email" and vus[-1][2] == {"api-key": "k"}
    assert asyncio.run(E._via_api("resend", {"api_key": "k"}, "a@x.test", "Z", "d@x.test", "S", "<p>h</p>")) == "r-1"
    assert vus[-1][1]["from"] == "Z <a@x.test>" and vus[-1][1]["to"] == ["d@x.test"]
