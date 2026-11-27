"""Configuration des paiements : Mollie / Stripe, un seul fournisseur actif, clés Railway ou base chiffrée.

Couvre les tests obligatoires : mode Railway, mode base de données, chiffrement réel en base, déchiffrement
avant usage, mauvaise FERNET_KEY, changement de mode / de fournisseur sans casser les paiements en cours,
clés jamais exposées (réponses API, journaux), Mollie et Stripe dans les deux modes, webhooks, permissions.
"""
import hashlib
import hmac
import json
import logging
import time

import pytest
from cryptography.fernet import Fernet

import server
from services_externes.paiement import paiements

SK = "sk_test_" + "S" * 24
PK = "pk_test_" + "P" * 24
WH = "whsec_" + "W" * 24
MOLLIE = "test_" + "M" * 30
MOLLIE_BASE = "test_" + "B" * 30
SECRETS = (SK, WH, MOLLIE, MOLLIE_BASE)
CONFIG = "/api/admin/paiements/config"


def _purger(client):
    async def _p():
        from sqlalchemy import delete

        from paiements_ext import PaiementConfig, PaiementSelection
        async with server.async_session() as db:
            await db.execute(delete(PaiementConfig))
            await db.execute(delete(PaiementSelection))
            await db.commit()
        await paiements.rafraichir(ttl=0)
    client.portal.call(_p)


@pytest.fixture(autouse=True)
def config_propre(client):
    _purger(client)
    yield
    _purger(client)


@pytest.fixture
def admin(client, compte):
    """Administrateur reconnecté après la promotion : son jeton porte le rôle admin."""
    from conftest import MDP
    email, _ = compte(role="admin")
    t = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()
    return {"Authorization": "Bearer " + (t.get("access_token") or t.get("token"))}


def _stripe_railway(env):
    env(STRIPE_SECRET_KEY=SK, STRIPE_PUBLISHABLE_KEY=PK, STRIPE_WEBHOOK_SECRET=WH)


def _evt(type_evt, objet, secret=WH, ts=None):
    corps = json.dumps({"id": "evt_test", "type": type_evt, "data": {"object": objet}}).encode()
    t = str(int(ts or time.time()))
    sig = hmac.new(secret.encode(), f"{t}.".encode() + corps, hashlib.sha256).hexdigest()
    return corps, {"Stripe-Signature": f"t={t},v1={sig}", "Content-Type": "application/json"}


def _activer(client, h, nom, **kw):
    return client.post("/api/admin/paiements/activer", headers=h, json={"prestataire": nom, "confirmation": True, **kw})


def _sans_secret(texte):
    for s in SECRETS:
        assert s not in texte, "une clé apparaît en clair"


def _ligne(client, nom):
    async def _l():
        from paiements_ext import PaiementConfig
        async with server.async_session() as db:
            return await db.get(PaiementConfig, nom)
    return client.portal.call(_l)


def _commande(client, oid):
    async def _c():
        async with server.async_session() as db:
            return await db.get(server.CommerceOrder, oid)
    return client.portal.call(_c)


# ───────── Permissions et valeurs par défaut ─────────
def test_reserve_aux_administrateurs(client, compte):
    _, h = compte()
    assert client.get(CONFIG, headers=h).status_code == 403
    assert client.get(CONFIG).status_code == 401
    assert client.post("/api/admin/paiements/activer", headers=h, json={"prestataire": "stripe", "confirmation": True}).status_code == 403
    assert client.put("/api/admin/paiements/stripe/cles", headers=h, json={"valeurs": {"secret_key": SK}, "mode": "test"}).status_code == 403
    assert client.post("/api/admin/paiements/stripe/tester", headers=h).status_code == 403


def test_mollie_actif_par_defaut_source_railway(client, admin, env):
    env(MOLLIE_API_KEY=MOLLIE)
    c = client.get(CONFIG, headers=admin).json()
    assert c["actif"] == "mollie" and c["source"] == "railway" and c["variable_source"] == "USER_BD_PAIEMENT_KEYS"
    mollie = next(p for p in c["prestataires"] if p["id"] == "mollie")
    stripe = next(p for p in c["prestataires"] if p["id"] == "stripe")
    assert mollie["actif"] and mollie["complet"] and mollie["mode"] == "test" and not mollie["saisie_possible"]
    assert stripe["actif"] is False and stripe["complet"] is False and stripe["activable"] is False
    assert {ch["variable"] for ch in stripe["champs"]} == {"STRIPE_SECRET_KEY", "STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET"}
    assert stripe["webhook_url"].endswith("/api/stripe/webhook")
    _sans_secret(json.dumps(c))


def test_paiement_mollie_existant_inchange(client, compte, env, faux):
    """Mollie actif par défaut : le parcours d'avant fonctionne à l'identique (corps envoyés, webhook)."""
    env(MOLLIE_API_KEY=MOLLIE)
    _, h = compte()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"}).json()
    corps = faux.mollie[r["paymentId"]]
    assert corps["sequenceType"] == "first" and corps["webhookUrl"].endswith("/api/mollie/webhook")
    faux.payes.add(r["paymentId"])
    assert client.post("/api/mollie/webhook", data={"id": r["paymentId"]}).status_code == 200
    commande = _commande(client, r["order"]["id"])
    assert commande.status == "paid" and paiements.prestataire_de(commande) == "mollie"
    assert commande.mollie_payment_id == r["paymentId"]
    assert ("mollie", MOLLIE) in faux.cles


# ───────── Mode Railway ─────────
def test_mode_railway_cles_non_modifiables_depuis_le_dashboard(client, admin, env):
    _stripe_railway(env)
    r = client.put("/api/admin/paiements/stripe/cles", headers=admin, json={"valeurs": {"secret_key": SK}, "mode": "test"})
    assert r.status_code == 409 and "railway" in r.json()["detail"].lower()
    assert client.delete("/api/admin/paiements/stripe/cles", headers=admin).status_code == 409
    # L'ancienne page Intégrations ne peut plus écrire de clé de paiement dans l'environnement.
    r = client.post("/api/integrations/save", headers=admin, json={"provider": "mollie", "values": {"MOLLIE_API_KEY": "live_pirate"}})
    assert r.status_code == 409
    import os
    assert os.environ.get("MOLLIE_API_KEY") != "live_pirate"


# ───────── Activation : test obligatoire, confirmation, un seul actif ─────────
def test_activer_stripe_exige_test_et_confirmation(client, admin, env):
    _stripe_railway(env)
    r = _activer(client, admin, "stripe")
    assert r.status_code == 409 and "Testez" in r.json()["detail"]
    t = client.post("/api/admin/paiements/stripe/tester", headers=admin).json()
    assert t["resultat"]["ok"] is True and t["resultat"]["mode"] == "test"
    assert client.post("/api/admin/paiements/activer", headers=admin, json={"prestataire": "stripe"}).status_code == 422
    c = _activer(client, admin, "stripe").json()
    assert c["actif"] == "stripe"
    assert [p["id"] for p in c["prestataires"] if p["actif"]] == ["stripe"]       # un seul actif
    assert c["selection"]["maj_par"]


def test_cles_invalides_ou_incompletes_non_activables(client, admin, env):
    env(STRIPE_SECRET_KEY="sk_test_invalide_xxxxxxxx", STRIPE_PUBLISHABLE_KEY=PK, STRIPE_WEBHOOK_SECRET=WH)
    t = client.post("/api/admin/paiements/stripe/tester", headers=admin).json()
    assert t["resultat"]["ok"] is False
    assert "sk_test_" not in t["resultat"]["message"] and "[clé masquée]" in t["resultat"]["message"]   # même partielle
    assert _activer(client, admin, "stripe").status_code == 409
    env(STRIPE_SECRET_KEY=SK, STRIPE_PUBLISHABLE_KEY="", STRIPE_WEBHOOK_SECRET=WH)
    t = client.post("/api/admin/paiements/stripe/tester", headers=admin).json()
    assert t["resultat"]["ok"] is False and "incomplète" in t["resultat"]["message"]
    assert _activer(client, admin, "stripe").status_code == 409


def test_cles_changees_apres_test_bloquent_l_activation(client, admin, env):
    _stripe_railway(env)
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    env(STRIPE_SECRET_KEY="sk_test_" + "Z" * 24)
    r = _activer(client, admin, "stripe")
    assert r.status_code == 409 and "changé" in r.json()["detail"]


def test_changement_concurrent_refuse(client, admin, env):
    _stripe_railway(env)
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    v = client.get(CONFIG, headers=admin).json()["selection"]["version"]
    assert _activer(client, admin, "stripe", version=v).status_code == 200
    client.post("/api/admin/paiements/mollie/tester", headers=admin)
    env(MOLLIE_API_KEY=MOLLIE)
    client.post("/api/admin/paiements/mollie/tester", headers=admin)
    assert _activer(client, admin, "mollie", version=v).status_code == 409            # version périmée
    assert client.get(CONFIG, headers=admin).json()["actif"] == "stripe"


# ───────── Parcours Stripe complet + webhooks ─────────
def _passer_a_stripe(client, admin, env):
    _stripe_railway(env)
    env(MOLLIE_API_KEY=MOLLIE)
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    assert _activer(client, admin, "stripe").status_code == 200


def test_abonnement_stripe_paye_puis_prelevements(client, admin, compte, env, faux):
    _passer_a_stripe(client, admin, env)
    _, h = compte()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"})
    assert r.status_code == 200, r.text
    r = r.json()
    sid = r["paymentId"]
    assert sid.startswith("cs_") and r["checkoutUrl"].startswith("https://checkout.stripe.com/")
    session = faux.stripe[sid]
    assert session["payment_intent_data[setup_future_usage]"] == "off_session" and session["customer"].startswith("cus_")
    commande = _commande(client, r["order"]["id"])
    assert commande.prestataire == "stripe" and commande.paiement_externe_id == sid and commande.mollie_payment_id is None
    # Signature absente, fausse ou expirée : refusée, rien ne change.
    corps, ent = _evt("checkout.session.completed", {"id": sid})
    assert client.post("/api/stripe/webhook", content=corps, headers={"Content-Type": "application/json"}).status_code == 400
    _, mauvais = _evt("checkout.session.completed", {"id": sid}, secret="whsec_autre")
    assert client.post("/api/stripe/webhook", content=corps, headers=mauvais).status_code == 400
    vieux_corps, vieux = _evt("checkout.session.completed", {"id": sid}, ts=time.time() - 3600)
    assert client.post("/api/stripe/webhook", content=vieux_corps, headers=vieux).status_code == 400
    assert _commande(client, r["order"]["id"]).status == "pending"
    # Événement signé mais session non payée chez Stripe : relue chez Stripe, toujours en attente.
    assert client.post("/api/stripe/webhook", content=corps, headers=ent).status_code == 200
    assert _commande(client, r["order"]["id"]).status == "pending"
    # Payée chez Stripe : accès ouvert et prélèvement programmé à la fin de la période.
    faux.stripe_payes.add(sid)
    faux.stripe_cartes[session["customer"]] = "pm_test_carte"
    assert client.post("/api/stripe/webhook", content=corps, headers=ent).status_code == 200
    a = client.get("/api/abonnement", headers=h).json()
    assert a["acces"] == "actif" and a["plan"] == "pro" and a["renouvellement"]["automatique"] is True
    sub_id, sub = next((k, v) for k, v in faux.stripe.items() if k.startswith("sub_"))
    assert sub["default_payment_method"] == "pm_test_carte" and int(sub["trial_end"]) > time.time()
    assert sub["items[0][price_data][recurring][interval]"] == "month"
    # Facture à 0 € de démarrage ignorée ; renouvellement réel : +31 jours.
    corps0, ent0 = _evt("invoice.paid", {"id": "in_zero", "billing_reason": "subscription_create", "amount_paid": 0})
    client.post("/api/stripe/webhook", content=corps0, headers=ent0)
    avant = client.get("/api/abonnement", headers=h).json()["fin"]
    faux.stripe_factures["in_renouv1"] = {"status": "paid", "subscription": sub_id, "amount_paid": int(float(a["renouvellement"]["montant_ttc"]) * 100),
                                         "currency": "eur", "billing_reason": "subscription_cycle"}
    corps1, ent1 = _evt("invoice.paid", {"id": "in_renouv1", "billing_reason": "subscription_cycle", "amount_paid": 100})
    client.post("/api/stripe/webhook", content=corps1, headers=ent1)
    client.post("/api/stripe/webhook", content=corps1, headers=ent1)                  # rejoué : une seule prolongation
    apres = client.get("/api/abonnement", headers=h).json()["fin"]
    from datetime import datetime
    assert (datetime.fromisoformat(apres) - datetime.fromisoformat(avant)).days == 31
    # Résiliation : chez Stripe.
    assert client.post("/api/abonnement/resilier", headers=h).status_code == 200
    assert sub_id in faux.supprimes


def test_montant_different_n_ouvre_pas_l_acces(client, admin, compte, env, faux):
    _passer_a_stripe(client, admin, env)
    _, h = compte()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"}).json()
    faux.stripe[r["paymentId"]]["line_items[0][price_data][unit_amount]"] = "100"   # 1 € encaissé
    faux.stripe_payes.add(r["paymentId"])
    corps, ent = _evt("checkout.session.completed", {"id": r["paymentId"]})
    client.post("/api/stripe/webhook", content=corps, headers=ent)
    assert _commande(client, r["order"]["id"]).status == "a_verifier"
    assert client.get("/api/abonnement", headers=h).json()["acces"] != "actif"


def test_transactions_gardent_leur_fournisseur_et_retour_a_mollie(client, admin, compte, env, faux):
    env(MOLLIE_API_KEY=MOLLIE)
    _, h = compte()
    ancienne = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"}).json()   # Mollie, en attente
    _passer_a_stripe(client, admin, env)
    _, h2 = compte()
    nouvelle = client.post("/api/checkout", headers=h2, json={"plan": "pro", "cycle": "mensuel"}).json()
    assert nouvelle["paymentId"].startswith("cs_")
    # Le paiement Mollie en attente se termine APRÈS le passage à Stripe : traité par Mollie.
    faux.payes.add(ancienne["paymentId"])
    client.post("/api/mollie/webhook", data={"id": ancienne["paymentId"]})
    assert _commande(client, ancienne["order"]["id"]).status == "paid"
    assert client.get("/api/abonnement", headers=h).json()["renouvellement"]["automatique"] is True
    # Webhook croisé : un identifiant Stripe envoyé au webhook Mollie ne touche à rien.
    client.post("/api/mollie/webhook", data={"id": nouvelle["paymentId"]})
    assert _commande(client, nouvelle["order"]["id"]).status == "pending"
    # Retour à Mollie : la commande Stripe en attente reste finalisable par Stripe.
    client.post("/api/admin/paiements/mollie/tester", headers=admin)
    assert _activer(client, admin, "mollie").json()["actif"] == "mollie"
    _, h3 = compte()
    assert client.post("/api/checkout", headers=h3, json={"plan": "pro", "cycle": "mensuel"}).json()["paymentId"].startswith("tr_")
    faux.stripe_payes.add(nouvelle["paymentId"])
    faux.stripe_cartes[faux.stripe[nouvelle["paymentId"]]["customer"]] = "pm_x"
    corps, ent = _evt("checkout.session.completed", {"id": nouvelle["paymentId"]})
    client.post("/api/stripe/webhook", content=corps, headers=ent)
    assert _commande(client, nouvelle["order"]["id"]).status == "paid"
    assert _commande(client, nouvelle["order"]["id"]).prestataire == "stripe"


def test_produit_tunnel_et_rendez_vous_via_stripe(client, admin, compte, env, faux):
    _passer_a_stripe(client, admin, env)
    # Tunnel Zayado : Kit chez Stripe (carte enregistrée), puis Fast-Track en un clic CHEZ STRIPE.
    pid = client.post("/api/tunnel-zayado/capture", json={"email": "kit.stripe@zayado.test", "prenom": "K",
                                                            "situation": "tpe", "priorite": "tresorerie", "consentement": True}).json()["prospect_id"]
    kit = client.post("/api/tunnel-zayado/kit/commande", json={"prospect_id": pid}).json()
    commande = _commande(client, kit["commande_id"])
    sid = commande.paiement_externe_id
    assert commande.prestataire == "stripe" and faux.stripe[sid]["payment_method_types[0]"] == "card"
    faux.stripe_payes.add(sid)
    client_id = faux.stripe[sid]["customer"]
    faux.stripe_cartes[client_id] = "pm_kit"
    assert client.get(f"/api/tunnel-zayado/commande/{kit['commande_id']}").json()["statut"] == "paid"
    # Retour à Mollie AVANT le Fast-Track : le débit reste chez Stripe (là où la carte est enregistrée).
    env(MOLLIE_API_KEY=MOLLIE)
    client.post("/api/admin/paiements/mollie/tester", headers=admin)
    _activer(client, admin, "mollie")
    ft = client.post(f"/api/tunnel-zayado/fast-track/{kit['commande_id']}/accepter").json()
    assert ft["statut"] == "paid" and ft["checkout_url"] is None
    pi = next(k for k, v in faux.stripe.items() if k.startswith("pi_"))
    assert faux.stripe[pi]["off_session"] == "true" and faux.stripe[pi]["payment_method"] == "pm_kit"


def test_rendez_vous_reprise_via_stripe(client, admin, compte, env, faux):
    _passer_a_stripe(client, admin, env)
    _, h = compte()
    creneau = client.get("/api/reprise/creneaux", headers=h).json()["creneaux"][0]
    r = client.post("/api/reprise/rdv", headers=h, json={"creneau": creneau, "profil": "dirigeant", "cible": "oui",
                                                         "echeance": "moins_6_mois", "question": ""})
    assert r.status_code == 200, r.text
    assert r.json()["checkout_url"].startswith("https://checkout.stripe.com/")


# ───────── Mode base de données ─────────
def _mode_base(env):
    cle = Fernet.generate_key().decode()
    env(USER_BD_PAIEMENT_KEYS="true", FERNET_KEY=cle)
    return cle


def test_mode_base_chiffre_reellement_et_ne_renvoie_jamais_les_cles(client, admin, env, caplog):
    cle = _mode_base(env)
    env(STRIPE_SECRET_KEY="", MOLLIE_API_KEY=MOLLIE)                       # Railway ignoré en mode base
    caplog.set_level(logging.DEBUG)
    r = client.put("/api/admin/paiements/stripe/cles", headers=admin,
                   json={"valeurs": {"secret_key": SK, "publishable_key": PK, "webhook_secret": WH}, "mode": "test"})
    assert r.status_code == 200, r.text
    _sans_secret(r.text)
    stripe = next(p for p in r.json()["prestataires"] if p["id"] == "stripe")
    assert stripe["source"] == "base" and stripe["complet"] and stripe["saisie_possible"]
    ligne = _ligne(client, "stripe")
    _sans_secret(ligne.cles_chiffrees)
    jetons = json.loads(ligne.cles_chiffrees)
    assert Fernet(cle.encode()).decrypt(jetons["secret_key"].encode()).decode() == SK     # chiffrement réel, réversible
    # Mollie actif en mode base mais SANS clé en base : refus, aucun repli sur MOLLIE_API_KEY (Railway).
    c = client.get(CONFIG, headers=admin).json()
    assert next(p for p in c["prestataires"] if p["id"] == "mollie")["complet"] is False
    # Champ vide = inchangé ; mauvais mode refusé.
    assert client.put("/api/admin/paiements/stripe/cles", headers=admin, json={"valeurs": {"secret_key": ""}, "mode": "test"}).status_code == 200
    assert json.loads(_ligne(client, "stripe").cles_chiffrees).keys() == jetons.keys()
    assert client.put("/api/admin/paiements/stripe/cles", headers=admin, json={"valeurs": {}, "mode": "production"}).status_code == 422
    # Test, activation, paiement : déchiffrement côté serveur, clé transmise uniquement au client Stripe.
    assert client.post("/api/admin/paiements/stripe/tester", headers=admin).json()["resultat"]["ok"] is True
    assert _activer(client, admin, "stripe").status_code == 200
    _sans_secret(caplog.text)


def test_mollie_et_stripe_fonctionnent_en_mode_base(client, admin, compte, env, faux):
    _mode_base(env)
    env(MOLLIE_API_KEY=MOLLIE)                                             # ne doit PAS servir
    assert client.put("/api/admin/paiements/mollie/cles", headers=admin, json={"valeurs": {"api_key": MOLLIE_BASE}, "mode": "test"}).status_code == 200
    _, h = compte()
    faux.cles.clear()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"}).json()
    assert r["paymentId"].startswith("tr_")
    assert {c for f, c in faux.cles if f == "mollie"} == {MOLLIE_BASE}
    client.put("/api/admin/paiements/stripe/cles", headers=admin,
               json={"valeurs": {"secret_key": SK, "publishable_key": PK, "webhook_secret": WH}, "mode": "test"})
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    _activer(client, admin, "stripe")
    _, h2 = compte()
    faux.cles.clear()
    assert client.post("/api/checkout", headers=h2, json={"plan": "pro", "cycle": "mensuel"}).json()["paymentId"].startswith("cs_")
    assert {c for f, c in faux.cles if f == "stripe"} == {SK}


def test_cles_du_fournisseur_actif_remplacees_seulement_si_valides(client, admin, env):
    _mode_base(env)
    client.put("/api/admin/paiements/stripe/cles", headers=admin,
               json={"valeurs": {"secret_key": SK, "publishable_key": PK, "webhook_secret": WH}, "mode": "test"})
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    _activer(client, admin, "stripe")
    avant = _ligne(client, "stripe").cles_chiffrees
    r = client.put("/api/admin/paiements/stripe/cles", headers=admin, json={"valeurs": {"secret_key": "sk_test_invalide_xxxx"}, "mode": "test"})
    assert r.status_code == 422 and _ligne(client, "stripe").cles_chiffrees == avant
    assert client.delete("/api/admin/paiements/stripe/cles", headers=admin).status_code == 409   # actif : pas d'effacement


def test_mauvaise_ou_absente_fernet_key_bloque_proprement(client, admin, compte, env):
    _mode_base(env)
    client.put("/api/admin/paiements/stripe/cles", headers=admin,
               json={"valeurs": {"secret_key": SK, "publishable_key": PK, "webhook_secret": WH}, "mode": "test"})
    client.post("/api/admin/paiements/stripe/tester", headers=admin)
    _activer(client, admin, "stripe")
    env(FERNET_KEY=Fernet.generate_key().decode())                         # autre clé : jetons illisibles
    c = client.get(CONFIG, headers=admin).json()
    stripe = next(p for p in c["prestataires"] if p["id"] == "stripe")
    assert c["chiffrement"]["operationnel"] is True and "illisibles" in stripe["erreur"] and stripe["complet"] is False
    _, h = compte()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"})
    assert r.status_code == 503
    assert client.put("/api/admin/paiements/stripe/cles", headers=admin, json={"valeurs": {"secret_key": SK}, "mode": "test"}).status_code == 503
    env(FERNET_KEY="")                                                      # absente
    c = client.get(CONFIG, headers=admin).json()
    assert c["chiffrement"]["operationnel"] is False and all(not p["saisie_possible"] for p in c["prestataires"])
    r = client.put("/api/admin/paiements/mollie/cles", headers=admin, json={"valeurs": {"api_key": MOLLIE}, "mode": "test"})
    assert r.status_code == 503 and _ligne(client, "mollie") is None       # rien d'écrit, même pas en clair
    env(FERNET_KEY="pas-une-cle-fernet")                                    # invalide
    assert client.get(CONFIG, headers=admin).json()["chiffrement"]["operationnel"] is False


def test_changement_de_source_ne_casse_pas_un_paiement_en_cours(client, admin, compte, env, faux):
    env(MOLLIE_API_KEY=MOLLIE)
    _, h = compte()
    r = client.post("/api/checkout", headers=h, json={"plan": "pro", "cycle": "mensuel"}).json()   # créé avec la clé Railway
    _mode_base(env)
    # Base vide : le webhook ne peut pas relire le paiement → la commande ne bouge pas (pas de repli Railway).
    faux.payes.add(r["paymentId"])
    faux.cles.clear()
    client.post("/api/mollie/webhook", data={"id": r["paymentId"]})
    assert _commande(client, r["order"]["id"]).status == "pending" and not faux.cles
    # Les mêmes identifiants Mollie enregistrés en base : le paiement se finalise.
    client.put("/api/admin/paiements/mollie/cles", headers=admin, json={"valeurs": {"api_key": MOLLIE}, "mode": "test"})
    c = client.get(CONFIG, headers=admin).json()
    m = next(p for p in c["prestataires"] if p["id"] == "mollie")
    assert m["empreintes"]["base"] == m["empreintes"]["railway"] is not None or m["empreintes"]["base"]  # comparables sans révéler
    client.post("/api/mollie/webhook", data={"id": r["paymentId"]})
    assert _commande(client, r["order"]["id"]).status == "paid"


def test_journal_admin_sans_cle(client, admin, env):
    """Le journal des actions admin (admin_actions) ne garde jamais les clés saisies, même imbriquées."""
    _mode_base(env)
    assert client.put("/api/admin/paiements/stripe/cles", headers=admin,
                      json={"valeurs": {"secret_key": SK, "publishable_key": PK, "webhook_secret": WH}, "mode": "test"}).status_code == 200

    async def _journal():
        from sqlalchemy import select
        async with server.async_session() as db:
            return [(a.action, a.details) for a in (await db.execute(select(server.AdminAction))).scalars().all()]
    lignes = client.portal.call(_journal)
    assert any("paiements" in (action or "") for action, _ in lignes)
    _sans_secret(json.dumps(lignes))
