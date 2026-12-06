"""MARKETPLACE_ACTIVE_Shopify (false si absente ou vide) : à false, tout Shopify est fermé côté serveur.

  • routes Shopify (webhooks, état, commandes, déploiement, recopie des prix, articles / témoignages vers Shopify,
    commandes Shopify du vendeur) → 404, même pour un administrateur ;
  • aucune publication Shopify, même avec des identifiants présents : la Marketplace Zayado seule ;
  • GET /api/fonctionnalites (public, sans secret) dit aux interfaces quoi masquer.
"""
import pytest

ROUTES = [
    ("get", "/api/shopify/etat"), ("get", "/api/shopify/mes-commandes"), ("post", "/api/webhooks/shopify"),
    ("get", "/api/admin/shopify/verifier"), ("post", "/api/admin/shopify/synchroniser"), ("get", "/api/admin/shopify/themes"),
    ("post", "/api/admin/shopify/installer-boutique"), ("post", "/api/admin/prix/shopify"),
    ("post", "/api/admin/articles/x/shopify"), ("post", "/api/admin/temoignages/x/shopify"), ("get", "/api/vendeur/commandes"),
]


@pytest.mark.parametrize("valeur", [None, "", "false", "non"])
def test_desactive_par_defaut(client, compte, monkeypatch, valeur):
    if valeur is None:
        monkeypatch.delenv("MARKETPLACE_ACTIVE_Shopify", raising=False)
    else:
        monkeypatch.setenv("MARKETPLACE_ACTIVE_Shopify", valeur)
    assert client.get("/api/fonctionnalites").json() == {"shopify": False}
    _, h = compte(role="admin")
    for methode, chemin in ROUTES:
        r = getattr(client, methode)(chemin, headers=h)
        assert r.status_code == 404 and "MARKETPLACE_ACTIVE_Shopify" in r.json()["detail"], (chemin, r.status_code)


def test_identifiants_presents_mais_shopify_desactive(client, compte, env):
    env(SHOPIFY_SHOP_DOMAIN="test.myshopify.com", SHOPIFY_ADMIN_TOKEN="shpat_test", MARKETPLACE_ACTIVE_Shopify="false")
    _, hv = compte(role="vendeur")
    etat = client.get("/api/vendeur/etat", headers=hv).json()["shopify"]
    assert etat == {"configure": False, "actif": False, "boutique": None}
    _, ha = compte(role="admin")
    noms = [b["cle"] for b in client.get("/api/admin/diagnostics", headers=ha).json().get("branchements", [])]
    assert "shopify" not in noms


def test_active_par_la_variable(client, compte, env):
    env(MARKETPLACE_ACTIVE_Shopify="true", SHOPIFY_SHOP_DOMAIN="test.myshopify.com", SHOPIFY_ADMIN_TOKEN="shpat_test")
    assert client.get("/api/fonctionnalites").json() == {"shopify": True}
    _, hv = compte(role="vendeur")
    assert client.get("/api/shopify/etat", headers=hv).status_code != 404
    assert client.get("/api/vendeur/etat", headers=hv).json()["shopify"]["configure"] is True
