"""
Suite de tests Zayado — autonome.

• L'API FastAPI tourne dans le processus de test (TestClient), sur une base
  SQLite temporaire : pas de serveur à lancer, pas de compte de démo requis.
• Tous les services externes (Mammouth, Apollo, DataForSEO, geo.api.gouv.fr,
  DVF, Shopify, Mollie, Stripe) sont simulés : aucun appel réseau, aucun paiement.
• Chaque test crée ses propres comptes avec des e-mails uniques.
"""
import base64
import json
import os
import sys
import tempfile
import uuid

import pytest

_DB = os.path.join(tempfile.mkdtemp(prefix="zayado-tests-"), "test.db")
os.environ.update({
    # Base jetable SQLite par défaut ; ZAYADO_TEST_DATABASE_URL permet de rejouer la suite sur MariaDB/MySQL
    # (base dédiée aux tests, jamais celle de production).
    "DATABASE_URL": os.environ.get("ZAYADO_TEST_DATABASE_URL") or f"sqlite+aiosqlite:///{_DB}",
    "JWT_SECRET": "tests-secret-" + "x" * 40,
    "REQUIRE_AUTH": "1",
    "VISION_WEEKLY_EMAIL": "0",
    "ADMIN_EMAILS": "admin.tests@zayado.test",
    "PUBLIC_FRONTEND_URL": "https://app.zayado.net",
})
# Aucune vraie clé pendant les tests (les tests qui en ont besoin les posent).
# Valeur vide (et non pop) : sinon load_dotenv() de server.py recharge la clé de backend/.env.
for _k in ("MAMMOTH_API_KEY", "MAMMOUTH_API_KEY", "EMERGENT_LLM_KEY", "OPENAI_API_KEY", "IMAGE_API_KEY", "APOLLO_API_KEY",
           "DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD", "SHOPIFY_SHOP_DOMAIN", "SHOPIFY_ADMIN_TOKEN", "MOLLIE_API_KEY"):
    os.environ[_k] = ""

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
# Racine du dépôt : services_partages/, services_externes/, visionact/ (architecture cible).
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..")))

collect_ignore_glob = [] if os.environ.get("ZAYADO_LIVE_TESTS") == "1" else ["archive_serveur_distant/*"]

import httpx  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200


class FauxHttp:
    """Réponses simulées des services externes. `appels` garde la trace des requêtes."""

    def __init__(self):
        self.appels = []
        self.mollie = {}      # paiements simulés : id → corps envoyé
        self.payes = set()    # ids que Mollie déclare « paid »
        self.abonnements = {}  # sub_id → corps envoyé (abonnements Mollie simulés)
        self.recurrents = {}   # paiement récurrent simulé : tr_id → {subscriptionId, status, amount}
        self.supprimes = []    # abonnements annulés
        # Stripe simulé : objets créés (id → données envoyées), sessions payées, factures, moyens enregistrés.
        self.stripe = {}
        self.stripe_payes = set()
        self.stripe_factures = {}
        self.stripe_cartes = {}   # cus_… → pm_…
        self.cles = []            # (fournisseur, clé utilisée) — vérifie la source des identifiants

    def _cle(self, fournisseur, kw):
        auth = (kw.get("headers") or {}).get("Authorization", "")
        cle = auth.replace("Bearer ", "")
        self.cles.append((fournisseur, cle))
        return cle

    def stripe_post(self, url, kw):
        cle = self._cle("stripe", kw)
        if "invalide" in cle:
            return self.rep(401, {"error": {"message": f"Invalid API Key provided: {cle[:8]}****{cle[-4:]}", "type": "invalid_request_error"}})
        donnees = dict(kw.get("data") or [])
        self.appels.append(("POST", url, donnees))
        chemin = url.split("/v1/", 1)[1]
        prefixe = {"customers": "cus", "checkout/sessions": "cs_test", "products": "prod", "subscriptions": "sub",
                   "payment_intents": "pi"}.get(chemin, "obj")
        oid = f"{prefixe}_{uuid.uuid4().hex[:10]}"
        self.stripe[oid] = donnees
        if chemin == "checkout/sessions":
            return self.rep(200, {"id": oid, "url": f"https://checkout.stripe.com/c/pay/{oid}", "status": "open"})
        if chemin == "payment_intents":
            return self.rep(200, {"id": oid, "status": "succeeded"})
        return self.rep(200, {"id": oid, "status": "trialing" if chemin == "subscriptions" else "ok"})

    def stripe_get(self, url, kw):
        cle = self._cle("stripe", kw)
        if "invalide" in cle:
            return self.rep(401, {"error": {"message": f"Invalid API Key provided: {cle[:8]}****{cle[-4:]}", "type": "invalid_request_error"}})
        self.appels.append(("GET", url, None))
        chemin = url.split("/v1/", 1)[1]
        if chemin == "balance":
            return self.rep(200, {"object": "balance"})
        morceaux = chemin.split("/")
        if morceaux[0] == "checkout":
            sid = morceaux[2]
            d = self.stripe.get(sid, {})
            paye = sid in self.stripe_payes
            return self.rep(200, {"id": sid, "status": "complete" if paye else "open",
                                  "payment_status": "paid" if paye else "unpaid",
                                  "amount_total": int(d.get("line_items[0][price_data][unit_amount]", "0")),
                                  "currency": d.get("line_items[0][price_data][currency]", "eur"),
                                  "customer": d.get("customer"),
                                  "metadata": {k[9:-1]: v for k, v in d.items() if k.startswith("metadata[")}})
        if morceaux[0] == "customers" and len(morceaux) == 2:
            return self.rep(200, {"id": morceaux[1], "invoice_settings": {"default_payment_method": self.stripe_cartes.get(morceaux[1])}})
        if morceaux[0] == "customers":
            pm = self.stripe_cartes.get(morceaux[1])
            return self.rep(200, {"data": [{"id": pm}] if pm else []})
        if morceaux[0] == "invoices":
            return self.rep(200, {"id": morceaux[1], **self.stripe_factures.get(morceaux[1], {"status": "open"})})
        if morceaux[0] == "payment_intents":
            return self.rep(200, {"id": morceaux[1], "status": "succeeded", "amount": int(self.stripe.get(morceaux[1], {}).get("amount", "0")),
                                  "currency": "eur"})
        return self.rep(404, {"error": {"message": "No such object"}})

    @staticmethod
    def rep(code, data):
        r = httpx.Response(code, content=json.dumps(data).encode(), headers={"content-type": "application/json"},
                           request=httpx.Request("GET", "https://test.local"))
        return r

    def post(self, url, kw):
        corps = kw.get("json")
        self.appels.append(("POST", url, corps))
        if "mammouth" in url:
            if "image" in str((corps or {}).get("model")):
                data = "data:image/png;base64," + base64.b64encode(PNG).decode()
                return self.rep(200, {"choices": [{"message": {"content": "", "images": [{"image_url": {"url": data}}]}}]})
            return self.rep(503, {"error": "IA texte désactivée pendant les tests"})
        if "dataforseo" in url:
            mots = corps[0]["keywords"]
            return self.rep(200, {"tasks": [{"result": [
                {"keyword": k, "search_volume": 500 - i * 40, "cpc": 1.1, "competition": "MEDIUM",
                 "monthly_searches": [{"year": 2026, "month": m, "search_volume": 100 + 10 * m} for m in range(1, 13)]}
                for i, k in enumerate(mots)]}]})
        if "apollo.io" in url:
            if "api_search" in url:
                titre = ((corps or {}).get("person_titles") or ["CEO"])[0]
                return self.rep(200, {"people": [{"id": f"ap-{uuid.uuid4().hex[:8]}", "first_name": f"P{i}", "title": titre,
                                                  "organization": {"name": f"Société {i}"}} for i in range(8)]})
            if "bulk_match" in url:
                return self.rep(200, {"matches": [{"id": d["id"], "first_name": "Claire", "last_name": "Martin", "title": "Notaire",
                                                   "linkedin_url": "https://linkedin.com/in/test", "email": "claire@office.fr",
                                                   "organization": {"name": "Office", "primary_domain": "office.fr"}}
                                                  for d in corps["details"]]})
        if "api.stripe.com" in url:
            return self.stripe_post(url, kw)
        if "api.mollie.com" in url:
            self._cle("mollie", kw)
        if "api.mollie.com" in url and url.rstrip("/").endswith("/customers"):
            return self.rep(201, {"id": f"cst_{uuid.uuid4().hex[:8]}"})
        if "api.mollie.com" in url and "/subscriptions" in url:
            sid = f"sub_{uuid.uuid4().hex[:8]}"
            self.abonnements[sid] = corps
            return self.rep(201, {"id": sid, "status": "active"})
        if "api.mollie.com" in url:
            pid = f"tr_{uuid.uuid4().hex[:10]}"
            self.mollie[pid] = corps
            return self.rep(201, {"id": pid, "_links": {"checkout": {"href": f"https://www.mollie.com/checkout/{pid}"}}})
        if "myshopify.com" in url:
            q = corps["query"]
            if "productSet" in q:
                return self.rep(200, {"data": {"productSet": {"product": {"id": "gid://shopify/Product/1", "handle": "produit"}, "userErrors": []}}})
            if "publishablePublish" in q:
                return self.rep(200, {"data": {"publishablePublish": {"userErrors": []}}})
            return self.rep(200, {"data": {"publications": {"nodes": [{"id": "gid://shopify/Publication/1", "name": "Online Store"}]}}})
        return None

    def get(self, url, kw):
        self.appels.append(("GET", url, kw.get("params")))
        if "geo.api" in url:
            return self.rep(200, [{"code": "69266", "nom": "Villeurbanne", "codesPostaux": ["69100"],
                                   "centre": {"coordinates": [4.88, 45.77]}, "departement": {"nom": "Rhône"}}])
        if "api.stripe.com" in url:
            return self.stripe_get(url, kw)
        if "api.mollie.com" in url and "invalide" in self._cle("mollie", kw):
            return self.rep(401, {"status": 401, "title": "Unauthorized Request", "detail": "Missing authentication, or failed to authenticate"})
        if "api.mollie.com" in url:
            pid = url.rsplit("/", 1)[-1]
            if pid in self.recurrents:
                return self.rep(200, {"id": pid, **self.recurrents[pid]})
            return self.rep(200, {"id": pid, "status": "paid" if pid in self.payes else "open"})
        if "cerema" in url:
            return self.rep(200, {"count": 3, "next": None, "results": [
                {"valeurfonc": 250000, "sbati": 60, "libtypbien": "UN APPARTEMENT"},
                {"valeurfonc": 420000, "sbati": 110, "libtypbien": "UNE MAISON"},
                {"valeurfonc": 180000, "sbati": 45, "libtypbien": "UN APPARTEMENT"}]})
        return None


FAUX = FauxHttp()
_post, _get = httpx.AsyncClient.post, httpx.AsyncClient.get


async def _faux_post(self, url, *a, **kw):
    r = FAUX.post(str(url), kw)
    if r is not None:
        return r
    # Local uniquement : URL absolue du TestClient, ou relative (forcément ASGI en
    # mémoire via base_url — aucune URL relative ne peut sortir du processus).
    if str(url).startswith(("http://testserver", "/")):
        return await _post(self, url, *a, **kw)
    raise httpx.ConnectError(f"Réseau coupé pendant les tests : {url}")


async def _faux_get(self, url, *a, **kw):
    r = FAUX.get(str(url), kw)
    if r is not None:
        return r
    if str(url).startswith(("http://testserver", "/")):
        return await _get(self, url, *a, **kw)
    raise httpx.ConnectError(f"Réseau coupé pendant les tests : {url}")


async def _faux_delete(self, url, *a, **kw):
    FAUX.appels.append(("DELETE", str(url), None))
    if "api.mollie.com" in str(url) or "api.stripe.com" in str(url):
        FAUX.supprimes.append(str(url).rsplit("/", 1)[-1])
        return FauxHttp.rep(204 if "mollie" in str(url) else 200, {})
    raise httpx.ConnectError(f"Réseau coupé pendant les tests : {url}")


httpx.AsyncClient.post, httpx.AsyncClient.get, httpx.AsyncClient.delete = _faux_post, _faux_get, _faux_delete

import server  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(server.app) as c:
        yield c


@pytest.fixture
def faux():
    FAUX.appels.clear()
    return FAUX


MDP = "Motdepasse-Test-2026!"


def nouvel_email(prefixe="user"):
    return f"{prefixe}.{uuid.uuid4().hex[:10]}@zayado.test"


@pytest.fixture
def compte(client):
    """Crée un compte et renvoie (email, en-têtes d'authentification)."""
    def _creer(email=None, prenom="Test", role=None, plan=None, verifie=True):
        email = email or nouvel_email()
        r = client.post("/api/auth/register", json={"email": email, "password": MDP, "firstName": prenom})
        assert r.status_code == 200, r.text
        if verifie:   # adresse confirmée comme après le clic sur le lien (verification_email_ext)
            async def confirmer():
                from sqlalchemy import select, update
                from verification_email_ext import VerificationEmail
                async with server.async_session() as db:
                    uid = (await db.execute(select(server.User.id).where(server.User.email == email))).scalar_one()
                    await db.execute(update(VerificationEmail).where(VerificationEmail.user_id == uid)
                                     .values(verifie_le=server.utcnow(), methode="lien", jeton_hash=None))
                    await db.commit()
            client.portal.call(confirmer)
        t = client.post("/api/auth/login", json={"email": email, "password": MDP}).json()
        h = {"Authorization": "Bearer " + (t.get("access_token") or t.get("token"))}
        if role or plan:
            async def maj():
                from sqlalchemy import select
                async with server.async_session() as db:
                    u = (await db.execute(select(server.User).where(server.User.email == email))).scalar_one()
                    if role:
                        u.role = role
                    if plan:
                        p = await server._profil(db, u.id)
                        p.plan = plan
                    await db.commit()
            client.portal.call(maj)
        return email, h
    return _creer


@pytest.fixture
def env(monkeypatch):
    """Pose des variables d'environnement pour un test (retirées ensuite)."""
    def _poser(**kv):
        for k, v in kv.items():
            monkeypatch.setenv(k, v)
    return _poser
