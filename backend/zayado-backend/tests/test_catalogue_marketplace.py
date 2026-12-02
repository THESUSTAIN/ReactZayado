"""Catalogue public de la vitrine marketplace (marketplace_ext) : seules les fiches réellement en ligne,
sans compte, sans aucune donnée privée du vendeur."""
import base64

import server

JPG = b"\xff\xd8\xff\xe0" + b"0" * 3000
DESCRIPTION = "Fiche de test suffisamment longue pour passer la validation de la boutique en ligne."


def _vendeur(client, compte, nom, email_contact="contact@vendeur.fr"):
    email, h = compte(role="vendeur")
    client.put("/api/vendeur/profil", headers=h, json={
        "nom_boutique": nom, "email_contact": email_contact, "telephone": "0600000000", "siret": "12345678900011",
        "description": f"Boutique {nom}", "site": "javascript:alert(1)", "conditions_acceptees": True})
    url = client.post("/api/vendeur/images", headers=h, json={
        "data": "data:image/jpeg;base64," + base64.b64encode(JPG).decode()}).json()["url"]
    return email, h, url


def _produit(client, h, url, titre, prix, categorie, en_ligne=True, stock=None):
    p = client.post("/api/vendeur/produits", headers=h, json={
        "titre": titre, "prix": prix, "categorie": categorie, "images": [url], "stock": stock,
        "description": DESCRIPTION}).json()
    if en_ligne:
        r = client.post(f"/api/vendeur/produits/{p['id']}/mettre-en-ligne", headers=h)
        assert r.status_code == 200, r.text
    return p["id"]


def _shopify(env):
    env(SHOPIFY_SHOP_DOMAIN="test.myshopify.com", SHOPIFY_ADMIN_TOKEN="shpat_test")


def test_catalogue_public_ne_montre_que_les_fiches_en_ligne(client, compte, env, faux):
    _shopify(env)
    _, h, url = _vendeur(client, compte, "Atelier Âme & Corps")
    en_ligne = _produit(client, h, url, "Bougie du soir", "24,90", "Rituel", stock=3)
    brouillon = _produit(client, h, url, "Bougie brouillon", "10", "Rituel", en_ligne=False)

    r = client.get("/api/catalogue/produits")  # sans jeton
    assert r.status_code == 200
    ids = [p["id"] for p in r.json()["items"]]
    assert en_ligne in ids and brouillon not in ids

    fiche = client.get(f"/api/catalogue/produits/{en_ligne}").json()
    assert fiche["prix"] == 24.9 and fiche["devise"] == "EUR" and fiche["disponible"] is True
    assert fiche["categorie"] == {"slug": "rituel", "nom": "Rituel"}
    assert fiche["boutique"]["nom"] == "Atelier Âme & Corps" and fiche["boutique"]["slug"].startswith("atelier-ame-corps-")
    assert client.get(f"/api/catalogue/produits/{brouillon}").status_code == 404


def test_aucune_donnee_privee_du_vendeur(client, compte, env, faux):
    _shopify(env)
    email, h, url = _vendeur(client, compte, "Maison Privée", email_contact="secret@vendeur.fr")
    pid = _produit(client, h, url, "Tisane calme", "12.50", "Corps")
    import json
    fiche = client.get(f"/api/catalogue/produits/{pid}").json()
    dans_liste = next(p for p in client.get("/api/catalogue/produits", params={"taille": 48, "q": "Tisane calme"}).json()["items"] if p["id"] == pid)
    sa_boutique = next(b for b in client.get("/api/catalogue/boutiques").json()["items"] if b["nom"] == "Maison Privée")
    textes = [json.dumps(x, ensure_ascii=False) for x in (fiche, dans_liste, sa_boutique)]  # autres tests : autres fiches
    for t in textes:
        for secret in ("secret@vendeur.fr", email, "0600000000", "12345678900011", "user_id", "motif_refus", "shopify"):
            assert secret not in t
    boutique = next(b for b in client.get("/api/catalogue/boutiques").json()["items"] if b["nom"] == "Maison Privée")
    assert boutique["site"] == ""  # lien javascript: refusé
    assert client.get(f"/api/catalogue/boutiques/{boutique['slug']}").json()["nombre_produits"] == 1


def test_filtres_tri_pagination_et_recherche(client, compte, env, faux):
    _shopify(env)
    _, h, url = _vendeur(client, compte, "Papeterie Filtres")
    a = _produit(client, h, url, "Carnet Clarté", "19", "Organisation")
    b = _produit(client, h, url, "Agenda Énergie", "35.5", "Organisation")
    c = _produit(client, h, url, "Huile Massage", "8", "Corps", stock=0)
    boutique = client.get(f"/api/catalogue/produits/{a}").json()["boutique"]["slug"]

    r = client.get("/api/catalogue/produits", params={"boutique": boutique, "tri": "prix_asc"}).json()
    assert [p["id"] for p in r["items"]] == [c, a, b] and r["prix"] == {"min": 8.0, "max": 35.5}
    r = client.get("/api/catalogue/produits", params={"boutique": boutique, "categorie": "organisation", "tri": "prix_desc"}).json()
    assert [p["id"] for p in r["items"]] == [b, a]
    r = client.get("/api/catalogue/produits", params={"boutique": boutique, "taille": 2, "page": 2, "tri": "prix_asc"}).json()
    assert [p["id"] for p in r["items"]] == [b] and r["total"] == 3 and r["pages"] == 2
    r = client.get("/api/catalogue/produits", params={"boutique": boutique, "prix_min": 10, "prix_max": 20}).json()
    assert [p["id"] for p in r["items"]] == [a]
    r = client.get("/api/catalogue/produits", params={"q": "energie agenda"}).json()  # accents et ordre des mots ignorés
    assert [p["id"] for p in r["items"]] == [b]
    r = client.get("/api/catalogue/produits", params={"ids": f"{c},{a},inconnu"}).json()
    assert [p["id"] for p in r["items"]] == [c, a]  # ordre demandé conservé (panier, favoris)
    assert next(p for p in r["items"] if p["id"] == c)["disponible"] is False
    assert client.get("/api/catalogue/produits", params={"tri": "hasard"}).status_code == 422
    assert client.get("/api/catalogue/produits", params={"taille": 500}).status_code == 422

    rayons = {x["slug"]: x for x in client.get("/api/catalogue/categories").json()["items"]}
    assert rayons["organisation"]["nombre"] >= 2 and rayons["corps"]["nom"] == "Corps"


def test_vendeur_suspendu_retire_du_catalogue(client, compte, env, faux):
    _shopify(env)
    email, h, url = _vendeur(client, compte, "Boutique Suspendue")
    pid = _produit(client, h, url, "Produit suspendu", "9", "Pack")
    assert client.get(f"/api/catalogue/produits/{pid}").status_code == 200

    async def suspendre():
        from sqlalchemy import select
        async with server.async_session() as db:
            u = (await db.execute(select(server.User).where(server.User.email == email))).scalar_one()
            u.bloque = True
            await db.commit()
    client.portal.call(suspendre)

    assert client.get(f"/api/catalogue/produits/{pid}").status_code == 404
    assert all(b["nom"] != "Boutique Suspendue" for b in client.get("/api/catalogue/boutiques").json()["items"])
