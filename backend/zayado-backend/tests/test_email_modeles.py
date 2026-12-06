"""E-mails par application (Admin › Paramètres › E-mails) : paramètres, templates versionnés, liens magiques, journal.

  • isolation : un template de la Marketplace est introuvable côté Zayado App (et inversement) ;
  • contrôle : variables connues, {{lien}} obligatoire, liens https (règles de sécurité des e-mails) ;
  • versions : publier fige une version, restaurer la recopie (et peut la republier) ;
  • lien magique : template ET durée propres à chaque application, jeton long à usage unique ;
  • journal : application, type, destinataire, fournisseur, statut — jamais de lien, de jeton ni de secret ;
  • vérification de connexion au fournisseur sans envoi, statut mémorisé.
"""
import smtplib
from datetime import datetime, timezone

import pytest
from cryptography.fernet import Fernet
from sqlalchemy import delete, select

import email_config_ext as E
import email_modeles_ext as M
import server
from tests.conftest import nouvel_email
MP = "https://marketplace.exemple.test"  # https : le lien magique ne se construit que sur une adresse https


@pytest.fixture
def propre(client):
    async def vider():
        async with server.async_session() as db:
            for t in (M.EmailModeleVersion, M.EmailModele, M.EmailAppParametres, M.EmailJournal, E.EmailConfig):
                await db.execute(delete(t))
            await db.commit()
        await E.rafraichir(ttl=0)
    client.portal.call(vider)
    yield
    client.portal.call(vider)


def _smtp(client, h, env, monkeypatch):
    """Fournisseur global SMTP (faux serveur) ; renvoie la liste des messages « envoyés »."""
    env(USER_BD_EMAIL_KEYS="true", FERNET_KEY=Fernet.generate_key().decode())
    r = client.put("/api/admin/email/smtp_perso/identifiants", headers=h, json={"valeurs": {
        "hote": "smtp.exemple.test", "port": "2525", "utilisateur": "u", "mot_de_passe": "mdp-tres-secret",
        "expediteur": "noreply@exemple.test", "nom": "Fournisseur"}})
    assert r.status_code == 200, r.text
    assert client.put("/api/admin/email/selection", headers=h, json={"fournisseur": "smtp_perso", "mode": "smtp"}).status_code == 200
    envoyes = []

    def faux(hote, port, securite, utilisateur, mdp, msg):
        envoyes.append(msg)
        return f"<id{len(envoyes)}@exemple.test>"
    monkeypatch.setattr(E, "_smtp_envoyer", faux)
    return envoyes


def _corps(msg) -> str:
    parts = msg.get_payload() if msg.is_multipart() else [msg]
    return "\n".join(p.get_payload(decode=True).decode("utf-8") for p in parts)


def test_isolation_entre_applications_et_controle_des_templates(client, compte, propre):
    _, h = compte(role="admin")
    _, h_client = compte()
    assert client.get("/api/admin/email/apps/marketplace/modeles", headers=h_client).status_code == 403
    assert client.get("/api/admin/email/apps/autre/modeles", headers=h).status_code == 404
    # Textes d'origine proposés de chaque côté, sans être encore personnalisés.
    for app in ("marketplace", "app"):
        d = client.get(f"/api/admin/email/apps/{app}/modeles", headers=h).json()
        assert {(m["cle"], m["langue"]) for m in d["modeles"] if m["par_defaut"]} >= {("lien_magique", "fr"), ("lien_magique", "en")}
        assert "lien" in d["types"]["lien_magique"]["variables"]
    m = client.post("/api/admin/email/apps/marketplace/modeles", headers=h, json={"cle": "lien_magique", "langue": "fr"}).json()
    assert m["application"] == "marketplace" and "Marketplace" in m["sujet"] and "{{lien}}" in m["html"]
    # Le même identifiant est introuvable côté Zayado App (lecture, modification, publication, duplication).
    assert client.get(f"/api/admin/email/apps/app/modeles/{m['id']}", headers=h).status_code == 404
    assert client.put(f"/api/admin/email/apps/app/modeles/{m['id']}", headers=h, json={"sujet": "x", "html": "{{lien}}"}).status_code == 404
    assert client.post(f"/api/admin/email/apps/app/modeles/{m['id']}/publier", headers=h, json={}).status_code == 404
    assert client.post(f"/api/admin/email/apps/app/modeles/{m['id']}/dupliquer", headers=h, json={}).status_code == 404
    assert all(x["id"] != m["id"] for x in client.get("/api/admin/email/apps/app/modeles", headers=h).json()["modeles"])
    url = f"/api/admin/email/apps/marketplace/modeles/{m['id']}"
    # Contrôles : variable inconnue, {{lien}} absent, lien non https.
    r = client.put(url, headers=h, json={"sujet": "Bonjour {{prenom}}", "html": "<p>{{lien}}</p>"})
    assert r.status_code == 422 and "{{prenom}}" in r.json()["detail"]
    r = client.put(url, headers=h, json={"sujet": "Connexion", "html": "<p>Sans lien</p>"})
    assert r.status_code == 422 and "{{lien}}" in r.json()["detail"]
    r = client.put(url, headers=h, json={"sujet": "Connexion", "html": '<p><a href="{{lien}}">Go</a> <a href="http://exemple.test">x</a></p>'})
    assert r.status_code == 422 and "sécurité" in r.json()["detail"]
    # Aperçu : rendu réel avec valeurs d'exemple, avertissement sans blocage.
    a = client.post("/api/admin/email/apps/marketplace/apercu", headers=h,
                    json={"cle": "lien_magique", "sujet": "Pour {{email}}", "html": '<p><a href="{{lien}}">Entrer</a> {{inconnue}}</p>'}).json()
    assert a["sujet"] == "Pour exemple@zayado.net" and "https://zayado.net/login?token=exemple" in a["html"] and a["avertissements"]
    assert "Entrer (https://zayado.net/login?token=exemple)" in a["texte"]


def test_versions_publier_restaurer_dupliquer(client, compte, propre):
    _, h = compte(role="admin")
    m = client.post("/api/admin/email/apps/app/modeles", headers=h, json={"cle": "lien_magique", "langue": "fr"}).json()
    url = f"/api/admin/email/apps/app/modeles/{m['id']}"
    assert m["version_publiee"] == 0 and m["brouillon_modifie"] is True
    v1 = client.post(f"{url}/publier", headers=h, json={"note": "Première"}).json()
    assert v1["version_publiee"] == 1 and v1["brouillon_modifie"] is False
    client.put(url, headers=h, json={"sujet": "Nouveau sujet", "html": '<p><a href="{{lien}}">Entrer</a></p>', "editeur": "html"})
    v2 = client.post(f"{url}/publier", headers=h, json={}).json()
    assert v2["version_publiee"] == 2 and [v["numero"] for v in v2["versions"]] == [2, 1]
    r = client.post(f"{url}/restaurer", headers=h, json={"numero": 1, "publier": True}).json()
    assert r["version_publiee"] == 1 and r["sujet"] == "Ton lien de connexion Zayado" and r["brouillon_modifie"] is False
    # Duplication dans la même application : autre langue, puis copie du même identifiant.
    en = client.post(f"{url}/dupliquer", headers=h, json={"langue": "en"}).json()
    assert en["application"] == "app" and en["langue"] == "en" and en["version_publiee"] == 0
    copie = client.post(f"{url}/dupliquer", headers=h, json={}).json()
    assert copie["cle"] == "lien_magique_copie" and copie["type_connu"] is False
    assert client.post(f"{url}/dupliquer", headers=h, json={"langue": "en"}).status_code == 409


def test_envoi_de_test_d_un_template_vers_un_destinataire_facultatif(client, compte, env, propre, monkeypatch):
    admin, h = compte(role="admin")
    envoyes = _smtp(client, h, env, monkeypatch)
    m = client.post("/api/admin/email/apps/app/modeles", headers=h, json={"cle": "lien_magique", "langue": "fr"}).json()
    url = f"/api/admin/email/apps/app/modeles/{m['id']}/tester"
    r = client.post(url, headers=h, json={"destinataire": "testeur@exemple.test"})
    assert r.status_code == 200 and r.json()["destinataire"] == "testeur@exemple.test" and envoyes[-1]["To"] == "testeur@exemple.test"
    assert envoyes[-1]["Subject"].startswith("[Essai] ")
    assert client.post(url, headers=h, json={}).json()["destinataire"] == admin
    assert client.post(url, headers=h, json={"destinataire": "faux"}).status_code == 422


def test_lien_magique_template_et_duree_propres_a_chaque_application(client, compte, env, propre, monkeypatch):
    _, h = compte(role="admin")
    env(URL_ESPACE_MARKETPLACE=MP)
    envoyes = _smtp(client, h, env, monkeypatch)
    r = client.put("/api/admin/email/apps/marketplace/parametres", headers=h, json={
        "expediteur_nom": "Marketplace Zayado", "expediteur_email": "market@exemple.test", "repondre_a": "support@exemple.test",
        "langue_defaut": "fr", "lien_magique_minutes": 45})
    assert r.status_code == 200 and r.json()["lien_magique_minutes"] == 45
    assert client.put("/api/admin/email/apps/marketplace/parametres", headers=h, json={"lien_magique_minutes": 2}).status_code == 422
    m = client.post("/api/admin/email/apps/marketplace/modeles", headers=h, json={"cle": "lien_magique", "langue": "fr"}).json()
    url = f"/api/admin/email/apps/marketplace/modeles/{m['id']}"
    client.put(url, headers=h, json={"sujet": "Marketplace : entrez", "html": '<p><a href="{{lien}}">Entrer</a> ({{duree_minutes}} min)</p>',
                                     "texte": "Lien : {{lien}}"})
    # Brouillon non publié : le texte d'origine de la Marketplace part encore.
    email_mp, email_app = nouvel_email("mp"), nouvel_email("app")
    r = client.post("/api/connexion/lien", headers={"Origin": MP}, json={"email": email_mp, "origin": MP})
    assert r.status_code == 200 and r.json()["envoye"] is True and r.json()["duree_minutes"] == 45
    assert envoyes[-1]["Subject"] == "Votre lien de connexion à la Marketplace Zayado"
    client.post(f"{url}/publier", headers=h, json={})
    client.post("/api/connexion/lien", headers={"Origin": MP}, json={"email": email_mp, "origin": MP})
    msg = envoyes[-1]
    assert msg["Subject"] == "Marketplace : entrez" and msg["From"] == "Marketplace Zayado <market@exemple.test>"
    assert msg["Reply-To"] == "support@exemple.test" and "(45 min)" in _corps(msg) and "Lien : https://" in _corps(msg)
    # Zayado App : son propre texte d'origine et sa propre durée (15 min), jamais le template Marketplace.
    r = client.post("/api/connexion/lien", json={"email": email_app, "origin": "https://app.exemple.test"})
    assert r.json()["duree_minutes"] == 15 and envoyes[-1]["Subject"] == "Ton lien de connexion Zayado"
    assert envoyes[-1]["From"] == "Fournisseur <noreply@exemple.test>"

    async def jetons():
        async with server.async_session() as db:
            return (await db.execute(select(server.LoginToken).where(server.LoginToken.email.in_([email_mp, email_app])))).scalars().all()
    lignes = client.portal.call(jetons)
    maintenant = datetime.now(timezone.utc).replace(tzinfo=None)
    for t in lignes:
        minutes = ((t.expires_at.replace(tzinfo=None) if t.expires_at.tzinfo else t.expires_at) - maintenant).total_seconds() / 60
        assert len(t.token) >= 43 and (40 < minutes <= 45 if t.email == email_mp else 10 < minutes <= 15)
    # Usage unique.
    t = next(x for x in lignes if x.email == email_app)
    assert client.post("/api/connexion/verifier", json={"token": t.token}).status_code == 200
    assert client.post("/api/connexion/verifier", json={"token": t.token}).status_code == 400
    # Journal : origine, type, fournisseur, statut — aucun jeton.
    j = client.get("/api/admin/email/journal", headers=h, params={"application": "marketplace"}).json()["envois"]
    assert j and all(e["application"] == "marketplace" for e in j)
    assert j[0]["type"] == "lien_magique" and j[0]["statut"] == "envoye" and j[0]["fournisseur"] == "SMTP personnalisé (SMTP)"
    assert j[0]["destinataire"] == email_mp and j[0]["message_id"]
    tout = client.get("/api/admin/email/journal", headers=h).text
    assert all(x.token not in tout for x in lignes) and "mdp-tres-secret" not in tout


def test_journal_des_echecs_et_verification_de_connexion(client, compte, env, propre, monkeypatch):
    _, h = compte(role="admin")
    _smtp(client, h, env, monkeypatch)

    def refus(*a):
        raise smtplib.SMTPAuthenticationError(535, b"bad")
    monkeypatch.setattr(E, "_smtp_envoyer", refus)
    dest = nouvel_email("echec")
    with pytest.raises(Exception):
        client.portal.call(lambda: server.send_email(to=dest, subject="Essai", html="<p>ok</p>", application="marketplace", type_email="essai"))
    j = client.get("/api/admin/email/journal", headers=h, params={"statut": "echec"}).json()["envois"]
    e = next(x for x in j if x["destinataire"] == dest)
    assert e["application"] == "marketplace" and "authentification" in e["erreur"] and "mdp-tres-secret" not in str(e)

    class Faux:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def noop(self):
            pass
    monkeypatch.setattr(E, "_smtp_connexion", lambda *a: Faux())
    r = client.post("/api/admin/email/verifier", headers=h, json={"fournisseur": "smtp_perso", "mode": "smtp"}).json()
    assert r["ok"] is True and "réussies" in r["message"]
    f = next(x for x in r["config"]["fournisseurs"] if x["id"] == "smtp_perso")
    assert f["modes"]["smtp"]["verification"]["ok"] is True

    def ko(*a):
        raise smtplib.SMTPAuthenticationError(535, b"bad")
    monkeypatch.setattr(E, "_smtp_connexion", ko)
    r = client.post("/api/admin/email/verifier", headers=h, json={"fournisseur": "smtp_perso", "mode": "smtp"}).json()
    assert r["ok"] is False and "authentification" in r["message"] and "mdp-tres-secret" not in str(r)
    # Identifiants modifiés : l'ancien statut ne vaut plus.
    client.put("/api/admin/email/smtp_perso/identifiants", headers=h, json={"valeurs": {"port": "587"}})
    d = client.get("/api/admin/email/config", headers=h).json()
    assert next(x for x in d["fournisseurs"] if x["id"] == "smtp_perso")["modes"]["smtp"]["verification"] is None
