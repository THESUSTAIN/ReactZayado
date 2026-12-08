"""Page Builder visuel (marketplace_builder_ext, 2026-12-08) : droits, validation et assainissement du JSON,
brouillon / publication / conflits / versions, composants système protégés, séparation stricte avec Pages
(aucune donnée administrative, SEO ou GEO écrasée), lecture publique limitée à la version publiée."""
import pytest

B = "/api/admin/marketplace/builder"
CMS = "/api/admin/marketplace/cms"


@pytest.fixture
def admin_mp(client, compte):
    from tests.test_marketplace_identite import _accorder_admin_mp
    email, h = compte(role="admin")
    _accorder_admin_mp(client, email)
    return email, h


def _w(wid, typ, **settings):
    return {"id": wid, "type": typ, "settings": settings}


def _doc(*widgets, sid="s1"):
    return {"settings": {}, "sections": [
        {"id": sid, "type": "section", "settings": {}, "children": [
            {"id": f"{sid}-c1", "type": "colonne", "settings": {}, "children": list(widgets)}]}]}


def _page_libre(client, h, titre="Page builder"):
    corps = {"titre": titre, "contenu": "## Texte géré par Pages", "seo_titre": "SEO conservé", "seo_description": "Desc",
             "geo_resume": "Résumé GEO", "geo_faq": [{"question": "Q ?", "reponse": "R."}]}
    p = client.post(CMS + "/pages", headers=h, json=corps).json()
    assert client.post(f"{CMS}/pages/{p['id']}/statut", headers=h, json={"statut": "publie"}).status_code == 200
    return p


def test_builder_reserve_a_l_admin_marketplace(client, compte):
    _, client_h = compte(role="client")
    _, admin_central = compte(role="admin")
    for chemin in ("/pages", "/documents/site", "/modeles", "/templates"):
        assert client.get(B + chemin).status_code == 401
        for h in (client_h, admin_central):
            assert client.get(B + chemin, headers=h).status_code == 403, chemin
    assert client.put(B + "/documents/vitrine:accueil", headers=client_h,
                      json={"contenu": _doc(), "revision": 0}).status_code == 403


def test_brouillon_publication_conflit_et_versions(client, admin_mp):
    _, h = admin_mp
    p = _page_libre(client, h)
    cle = f"page:{p['id']}"
    d = client.get(f"{B}/documents/{cle}", headers=h).json()
    assert d["existe"] is False and d["revision"] == 0 and d["page"]["titre"] == "Page builder"

    contenu = _doc(_w("t1", "titre", texte="Bienvenue", balise="h2"), _w("b1", "bouton", texte="Voir", lien="/shop"))
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": 0}).json()
    assert d["statut"] == "brouillon" and d["revision"] == 1
    # Brouillon jamais visible publiquement.
    assert client.get("/api/cms/builder/rendu", params={"slug": p["slug"]}).status_code == 404

    # Conflit : une révision dépassée est refusée, sauf « forcer ».
    assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": 0}).status_code == 409
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": 0, "forcer": True}).json()
    assert d["revision"] == 2

    assert client.post(f"{B}/documents/{cle}/publier", headers=h, json={"revision": 1}).status_code == 409
    d = client.post(f"{B}/documents/{cle}/publier", headers=h, json={"revision": 2}).json()
    assert d["statut"] == "publie" and d["publie"] is True
    public = client.get("/api/cms/builder/rendu", params={"slug": p["slug"]}).json()
    assert public["contenu"]["sections"][0]["children"][0]["children"][0]["settings"]["texte"] == "Bienvenue"

    # Nouvelle modification : statut « modification », la vitrine garde la version publiée.
    modifie = _doc(_w("t1", "titre", texte="Nouveau titre"))
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": modifie, "revision": d["revision"]}).json()
    assert d["statut"] == "modification" and d["brouillon_differe"] is True
    assert client.get("/api/cms/builder/rendu", params={"slug": p["slug"]}).json()["contenu"]["sections"][0][
        "children"][0]["children"][0]["settings"]["texte"] == "Bienvenue"

    versions = client.get(f"{B}/documents/{cle}/versions", headers=h).json()["items"]
    assert {v["type"] for v in versions} >= {"sauvegarde", "publication"}
    publication = next(v for v in versions if v["type"] == "publication")
    assert client.get(f"{B}/versions/{publication['id']}", headers=h).json()["donnees"]["sections"]
    d = client.post(f"{B}/documents/{cle}/versions/{publication['id']}/restaurer", headers=h).json()
    assert d["statut"] == "publie" and d["contenu"]["sections"][0]["children"][0]["children"][0]["settings"]["texte"] == "Bienvenue"

    # Archiver : la vitrine revient à son rendu d'origine, rien n'est supprimé.
    client.post(f"{B}/documents/{cle}/archiver", headers=h)
    assert client.get("/api/cms/builder/rendu", params={"slug": p["slug"]}).status_code == 404
    assert len(client.get(f"{B}/documents/{cle}/versions", headers=h).json()["items"]) >= 3


def test_pages_jamais_ecrasees_par_le_builder(client, admin_mp):
    """Sauvegarde et publication visuelles : titre, adresse, contenu, SEO et GEO de Pages restent intacts."""
    _, h = admin_mp
    p = _page_libre(client, h, titre="Séparation stricte")
    avant = client.get(f"{CMS}/pages/{p['id']}", headers=h).json()
    cle = f"page:{p['id']}"
    contenu = _doc(_w("sc", "systeme-contenu"), _w("t", "titre", texte="Autre titre visuel", titre="Pirate", slug="pirate"))
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": 0}).json()
    client.post(f"{B}/documents/{cle}/publier", headers=h, json={"revision": d["revision"]})
    apres = client.get(f"{CMS}/pages/{p['id']}", headers=h).json()
    for k in ("titre", "slug", "contenu", "statut", "seo_titre", "seo_description", "geo_resume", "geo_faq"):
        assert apres[k] == avant[k], k
    # Et la rubrique Pages reste servie telle quelle à son adresse.
    assert client.get("/api/cms/adresse", params={"chemin": p["slug"]}).json()["seo_titre"] == "SEO conservé"


def test_assainissement_html_css_urls_et_structure(client, admin_mp):
    _, h = admin_mp
    cle = "vitrine:accueil"
    module = _w("m", "systeme-module")
    html = '<p onclick="x()">Bonjour <script>alert(1)</script><a href="javascript:alert(1)">lien</a>' \
           '<img src="/a.jpg" onerror="x()"><iframe src="https://x"></iframe><a href="/shop" target="_blank">ok</a></p>'
    d = client.put(f"{B}/documents/{cle}", headers=h,
                   json={"contenu": _doc(module, _w("h", "html", html=html)), "revision": 0}).json()
    propre = d["contenu"]["sections"][0]["children"][0]["children"][1]["settings"]["html"]
    assert "script" not in propre and "onclick" not in propre and "onerror" not in propre and "iframe" not in propre
    assert "javascript" not in propre and 'href="/shop"' in propre and 'rel="noopener noreferrer"' in propre
    rev = d["revision"]
    refus = [
        _doc(module, _w("x", "bouton", lien="javascript:alert(1)")),
        _doc(module, _w("x", "html", css="body{background:url(javascript:alert(1))}")),
        _doc(module, _w("x", "html", css="@import url(https://pirate.test/x.css);")),
        _doc(module, _w("x", "html", css="p{}</style><script>alert(1)</script>")),
        _doc(module, _w("x", "titre", classes='a" onclick="x')),
        _doc(module, _w("x", "titre", animation="script")),
        _doc(module, _w("x", "inconnu")),
        _doc(module, {"id": "c", "type": "colonne", "settings": {}, "children": []}),          # colonne dans une colonne
        _doc(module, _w("x", "titre", couleur="red;}</style>")),
    ]
    for contenu in refus:
        assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": rev}).status_code == 422, contenu
    # Identifiants en double refusés.
    assert client.put(f"{B}/documents/{cle}", headers=h,
                      json={"contenu": _doc(module, _w("m", "titre")), "revision": rev}).status_code == 422


def test_composants_systeme_proteges(client, admin_mp):
    _, h = admin_mp
    pages = client.get(f"{B}/pages", headers=h).json()
    panier = next(p for p in pages["pages"] if p["slug"] == "panier")
    contact = next(p for p in pages["pages"] if p["slug"] == "contact")
    assert {v["id"] for v in pages["vitrine"]} >= {"accueil", "boutique", "produit", "blog", "article", "boutiques"}
    # Panier : le module métier est obligatoire, une seule fois.
    cle = f"page:{panier['id']}"
    assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": _doc(_w("t", "titre")), "revision": 0}).status_code == 409
    assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": _doc(
        _w("m1", "systeme-module"), _w("m2", "systeme-module")), "revision": 0}).status_code == 409
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": _doc(
        _w("t", "titre", texte="Votre panier"), _w("m", "systeme-module")), "revision": 0}).json()
    assert d["exigences"] == {"systeme-module": 1}
    # Accueil : l'accueil d'origine est facultatif (page entièrement reconstruite), jamais en double ;
    # les autres vitrines gardent leur module métier obligatoire.
    for vitrine, attendu in (("accueil", 200), ("boutique", 409)):
        rev = client.get(f"{B}/documents/vitrine:{vitrine}", headers=h).json()["revision"]
        assert client.put(f"{B}/documents/vitrine:{vitrine}", headers=h,
                          json={"contenu": _doc(_w("t", "titre")), "revision": rev}).status_code == attendu, vitrine
    client.post(f"{B}/documents/{cle}/publier", headers=h, json={"revision": d["revision"]})
    assert client.get("/api/cms/builder/rendu", params={"cle": "systeme:panier"}).status_code == 200
    # Contact (page système à contenu) : le contenu géré dans Pages reste affiché.
    cle = f"page:{contact['id']}"
    assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": _doc(_w("t", "titre")), "revision": 0}).status_code == 409
    assert client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": _doc(_w("c", "systeme-contenu")),
                                                               "revision": 0}).status_code == 200
    # Un modèle ne peut pas embarquer de composant système.
    assert client.post(f"{B}/modeles", headers=h, json={"nom": "Pirate", "noeud": _w("m", "systeme-module")}).status_code == 422


def test_site_templates_modeles_et_selections(client, admin_mp):
    _, h = admin_mp
    site = {"logo_marketplace": "/static/img/zayado-logo.png", "entete": {"modele": "standard"},
            "pied": {"modele": "complet", "email": "contact@zayado.net"}}
    assert client.put(f"{B}/documents/site", headers=h, json={"contenu": {**site, "logo_marketplace": "javascript:x"},
                                                              "revision": 0}).status_code == 422
    assert client.get("/api/cms/builder/site").json()["contenu"] is None
    d = client.put(f"{B}/documents/site", headers=h, json={"contenu": site, "revision": 0}).json()
    client.post(f"{B}/documents/site/publier", headers=h, json={"revision": d["revision"]})
    assert client.get("/api/cms/builder/site").json()["contenu"]["entete"]["modele"] == "standard"

    t = client.put(f"{B}/templates/home-marketplace-v1", headers=h, json={"nom": "Ma home", "contenu": _doc(
        _w("t", "titre", texte="Perso"))}).json()
    assert t["id"] == "home-marketplace-v1"
    assert [x["id"] for x in client.get(f"{B}/templates", headers=h).json()["items"]] == ["home-marketplace-v1"]
    assert client.delete(f"{B}/templates/home-marketplace-v1", headers=h).status_code == 200
    assert client.get(f"{B}/templates", headers=h).json()["items"] == []

    m = client.post(f"{B}/modeles", headers=h, json={"nom": "Bandeau", "noeud": _doc(_w("t", "titre"))["sections"][0]}).json()
    assert client.get(f"{B}/modeles", headers=h).json()["items"][0]["id"] == m["id"]
    assert client.delete(f"{B}/modeles/{m['id']}", headers=h).status_code == 200

    for source in ("vedettes", "promotions", "meilleures-ventes"):
        assert isinstance(client.get("/api/cms/builder/selections", params={"source": source}).json()["ids"], list)
    assert client.get("/api/cms/builder/selections", params={"source": "pirate"}).status_code == 422


def test_page_systeme_designee_par_son_adresse(client, admin_mp):
    """La vitrine désigne une page système par son adresse figée (« systeme:panier ») : même document que page:{id}."""
    _, h = admin_mp
    panier = next(p for p in client.get(f"{B}/pages", headers=h).json()["pages"] if p["slug"] == "panier")
    d = client.get(f"{B}/documents/systeme:panier", headers=h).json()
    assert d["cle"] == f"page:{panier['id']}" and d["exigences"] == {"systeme-module": 1}
    assert client.get(f"{B}/documents/systeme:inconnue", headers=h).status_code == 404
