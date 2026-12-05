"""Vérification de l'adresse e-mail des inscriptions par mot de passe (verification_email_ext).

  • l'inscription aboutit et ouvre une vérification ; en local (adresse http://localhost) le lien est renvoyé directement ;
  • le lien est à usage unique, expire, et ne s'ouvre pas sur une autre adresse que celle du compte ;
  • tant que l'adresse n'est pas confirmée : pas de commande Marketplace, pas de demande VENDEUR ;
  • preuve par Google ou par lien magique : adresse confirmée ET mot de passe d'inscription neutralisé (pas de prise de
    contrôle par quelqu'un qui aurait créé le compte avec l'adresse d'un autre) ;
  • les comptes existants (sans vérification ouverte) ne changent pas.
"""
from datetime import timedelta

from sqlalchemy import select, update

import server
from tests.conftest import MDP, nouvel_email
from tests.test_marketplace_identite import DEMANDE, MP, _demarrer_google, _echanger, _retour, _uid, cle_google, google, marketplace  # noqa: F401
from verification_email_ext import VerificationEmail


def _inscrire(client, origine=MP):
    email = nouvel_email("verif")
    r = client.post("/api/auth/register", json={"email": email, "password": MDP}, headers={"Origin": origine})
    assert r.status_code == 200, r.text
    return email, {"Authorization": "Bearer " + r.json()["access_token"]}, r.json()


def _jeton(lien):
    assert "/auth/verifier-email#jeton=" in lien, lien
    return lien.split("#jeton=", 1)[1]


def test_inscription_ouvre_la_verification_et_le_lien_confirme_une_seule_fois(client, marketplace):
    email, h, rep = _inscrire(client)
    v = rep["verification_email"]
    assert v["envoye"] is False and v["lien_direct"].startswith(MP + "/auth/verifier-email#jeton=")  # local : pas d'e-mail
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is False
    assert client.get("/api/marketplace/moi", headers=h).json()["compte"]["email_verifie"] is False
    # Faux jeton : refusé.
    assert client.post("/api/auth/verification-email/confirmer", json={"jeton": "x" * 43}).status_code == 400
    jeton = _jeton(v["lien_direct"])
    r = client.post("/api/auth/verification-email/confirmer", json={"jeton": jeton})   # sans session : le lien suffit
    assert r.status_code == 200 and r.json()["email"] == email
    assert client.post("/api/auth/verification-email/confirmer", json={"jeton": jeton}).status_code == 400   # usage unique
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is True
    assert client.post("/api/auth/verification-email/envoyer", headers=h, json={}).status_code == 409
    # Le mot de passe reste valable après une confirmation par le lien.
    assert client.post("/api/auth/login", json={"email": email, "password": MDP}).status_code == 200


def test_renvoi_limite_et_ancien_lien_invalide(client, marketplace):
    _, h, rep = _inscrire(client)
    ancien = _jeton(rep["verification_email"]["lien_direct"])
    assert client.post("/api/auth/verification-email/envoyer", headers=h, json={}).status_code == 429   # moins d'une minute

    async def vieillir():
        async with server.async_session() as db:
            await db.execute(update(VerificationEmail).values(envoye_le=server.utcnow() - timedelta(minutes=5)))
            await db.commit()
    client.portal.call(vieillir)
    r = client.post("/api/auth/verification-email/envoyer", headers=h, json={"espace": "marketplace"})
    assert r.status_code == 200
    assert client.post("/api/auth/verification-email/confirmer", json={"jeton": ancien}).status_code == 400
    assert client.post("/api/auth/verification-email/confirmer",
                       json={"jeton": _jeton(r.json()["lien_direct"])}).status_code == 200


def test_lien_expire(client, marketplace):
    _, h, rep = _inscrire(client)

    async def expirer():
        async with server.async_session() as db:
            await db.execute(update(VerificationEmail).values(jeton_expire=server.utcnow() - timedelta(minutes=1)))
            await db.commit()
    client.portal.call(expirer)
    assert client.post("/api/auth/verification-email/confirmer",
                       json={"jeton": _jeton(rep["verification_email"]["lien_direct"])}).status_code == 400
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is False


def test_adresse_non_confirmee_bloque_achat_et_demande_vendeur(client, marketplace):
    _, h, rep = _inscrire(client)
    r = client.post("/api/marketplace/vendeur/demande", headers=h, json=DEMANDE)
    assert r.status_code == 403 and "Confirmez" in r.json()["detail"]
    r = client.post("/api/marketplace/commandes", headers=h, json={"lignes": [{"produit_id": "p", "quantite": 1}],
                                                                   "cgv_acceptees": True})
    assert r.status_code in (403, 422) and (r.status_code == 422 or "Confirmez" in r.json()["detail"])
    client.post("/api/auth/verification-email/confirmer", json={"jeton": _jeton(rep["verification_email"]["lien_direct"])})
    assert client.post("/api/marketplace/vendeur/demande", headers=h, json=DEMANDE).status_code == 200


def test_compte_existant_sans_verification_ouverte_inchange(client, compte):
    _, h = compte()   # l'aide de test confirme l'adresse comme un clic sur le lien
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is True

    async def supprimer():
        async with server.async_session() as db:
            for v in (await db.execute(select(VerificationEmail))).scalars():
                await db.delete(v)
            await db.commit()
    client.portal.call(supprimer)   # comptes d'avant la fonction : aucune ligne
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is True


def test_google_prouve_l_adresse_et_neutralise_le_mot_de_passe_d_inscription(client, marketplace, google):
    """Quelqu'un crée un compte avec l'adresse d'un autre ; la vraie personne se connecte avec Google : l'intrus perd l'accès."""
    email, h_intrus, _ = _inscrire(client)
    state = _demarrer_google(client, google, {"sub": "g-vrai-" + email, "email": email})
    h, _ = _echanger(client, _retour(client, "google", state).headers["location"])
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is True
    assert client.post("/api/auth/login", json={"email": email, "password": MDP}).status_code == 401


def test_lien_magique_prouve_l_adresse(client, marketplace):
    email, h, _ = _inscrire(client)

    async def lien_magique():
        async with server.async_session() as db:
            db.add(server.LoginToken(token="t" * 32, email=email, expires_at=server.utcnow() + timedelta(minutes=10)))
            await db.commit()
    client.portal.call(lien_magique)
    r = client.post("/api/connexion/verifier", json={"token": "t" * 32})
    assert r.status_code == 200
    assert client.get("/api/auth/verification-email", headers=h).json()["verifie"] is True
    assert client.post("/api/auth/login", json={"email": email, "password": MDP}).status_code == 401


def test_inscription_depuis_l_app_ouvre_le_lien_dans_l_app(client, env):
    env(URL_ESPACE_APP="http://localhost:8080", URL_ESPACE_MARKETPLACE=MP)
    _, _, rep = _inscrire(client, origine="http://localhost:8080")
    assert rep["verification_email"]["lien_direct"].startswith("http://localhost:8080/auth/verifier-email#jeton=")
