"""CMS de /espace-admin (marketplace_cms_ext, 2026-12-07) : droits, bannières, blog et versions, pages système,
catalogue (attributs, variantes) et lecture publique /api/cms/* limitée aux contenus publiés."""
import pytest

from tests.test_commandes_marketplace import _vendeur
from tests.test_marketplace_offre import _publier

CMS = "/api/admin/marketplace/cms"
TEXTE = "## Bienvenue\n\nUn texte assez long pour être publié sur le blog de la vitrine Zayado."


@pytest.fixture
def admin_mp(client, compte):
    from tests.test_marketplace_identite import _accorder_admin_mp
    email, h = compte(role="admin")
    _accorder_admin_mp(client, email)
    return email, h


def test_cms_reserve_a_l_admin_marketplace(client, compte):
    _, client_h = compte(role="client")
    _, vendeur_h = compte(role="vendeur")
    _, admin_central = compte(role="admin")   # administrateur central sans autorisation Marketplace
    for chemin in ("/bannieres", "/articles", "/pages", "/attributs", "/catalogue", "/categories-articles"):
        assert client.get(CMS + chemin).status_code == 401
        for h in (client_h, vendeur_h, admin_central):
            assert client.get(CMS + chemin, headers=h).status_code == 403, chemin
    assert client.post(CMS + "/articles", headers=client_h, json={"titre": "Pirate"}).status_code == 403


def test_bannieres_lien_sur_et_lecture_publique(client, admin_mp):
    _, h = admin_mp
    corps = {"emplacement": "accueil_principal", "image": "/static/img/a.jpg", "titre": "Soldes", "statut": "publie"}
    assert client.post(CMS + "/bannieres", headers=h, json={**corps, "lien": "javascript:alert(1)"}).status_code == 422
    assert client.post(CMS + "/bannieres", headers=h, json={**corps, "emplacement": "inconnu"}).status_code == 422
    assert client.post(CMS + "/bannieres", headers=h, json={**corps, "debut": "2030-01-02T00:00:00Z",
                                                             "fin": "2030-01-01T00:00:00Z"}).status_code == 422
    b = client.post(CMS + "/bannieres", headers=h, json={**corps, "lien": "/shop"}).json()
    futur = client.post(CMS + "/bannieres", headers=h, json={**corps, "titre": "Plus tard", "debut": "2099-01-01T00:00:00Z"}).json()
    brouillon = client.post(CMS + "/bannieres", headers=h, json={**corps, "titre": "Brouillon", "statut": "brouillon"}).json()
    publics = {x["id"] for x in client.get("/api/cms/bannieres", params={"emplacement": "accueil_principal"}).json()["items"]}
    assert b["id"] in publics and futur["id"] not in publics and brouillon["id"] not in publics
    assert client.delete(f"{CMS}/bannieres/{b['id']}", headers=h).status_code == 200


def test_article_versions_publication_et_restauration(client, admin_mp):
    _, h = admin_mp
    cat = client.post(CMS + "/categories-articles", headers=h, json={"nom": "Conseils"}).json()
    a = client.post(CMS + "/articles", headers=h, json={"titre": "Premier article", "contenu": "court",
                                                        "categorie_ids": [cat["id"]], "tags": "bien-être, bougies"}).json()
    assert a["statut"] == "brouillon" and a["slug"] == "premier-article"
    assert client.post(f"{CMS}/articles/{a['id']}/statut", headers=h, json={"statut": "publie"}).status_code == 422
    assert client.get("/api/cms/articles/premier-article").status_code == 404   # brouillon invisible
    client.put(f"{CMS}/articles/{a['id']}", headers=h, json={"titre": "Premier article", "contenu": TEXTE,
                                                            "categorie_ids": [cat["id"]], "tags": "bien-être, bougies"})
    assert client.post(f"{CMS}/articles/{a['id']}/statut", headers=h, json={"statut": "publie"}).json()["statut"] == "publie"
    public = client.get("/api/cms/articles/premier-article").json()
    assert public["contenu"] == TEXTE and public["categories"][0]["nom"] == "Conseils"
    assert client.get("/api/cms/articles", params={"categorie": cat["slug"]}).json()["total"] == 1
    assert client.get("/api/cms/articles", params={"tag": "bougies"}).json()["total"] == 1
    # lien dangereux refusé dans le contenu
    assert client.put(f"{CMS}/articles/{a['id']}", headers=h,
                      json={"titre": "Premier article", "contenu": "[x](javascript:alert(1))"}).status_code == 422
    # versions : création + enregistrement ; restaurer la 1re remet le contenu court
    detail = client.get(f"{CMS}/articles/{a['id']}", headers=h).json()
    assert [v["numero"] for v in detail["versions"]] == [2, 1]
    r = client.post(f"{CMS}/articles/{a['id']}/versions/{detail['versions'][1]['id']}/restaurer", headers=h).json()
    assert r["contenu"] == "court" and r["versions"][0]["numero"] == 3
    # un article publié ne se supprime pas ; archivé, il disparaît du blog puis se supprime
    assert client.delete(f"{CMS}/articles/{a['id']}", headers=h).status_code == 409
    client.post(f"{CMS}/articles/{a['id']}/statut", headers=h, json={"statut": "archive"})
    assert client.get("/api/cms/articles/premier-article").status_code == 404
    assert client.delete(f"{CMS}/articles/{a['id']}", headers=h).status_code == 200


def test_pages_systeme_protegees(client, admin_mp):
    _, h = admin_mp
    pages = {p["slug"]: p for p in client.get(CMS + "/pages", headers=h).json()["items"]}
    for slug in ("panier", "commande", "favoris", "comparateur", "suivi-commande", "a-propos", "contact", "faq",
                 "404", "devenir-vendeur", "boutique-vendeur"):
        assert pages[slug]["systeme"] and pages[slug]["statut"] == "publie", slug
    faq, panier = pages["faq"], pages["panier"]
    assert client.post(f"{CMS}/pages/{faq['id']}/statut", headers=h, json={"statut": "brouillon"}).status_code == 409
    assert client.delete(f"{CMS}/pages/{faq['id']}", headers=h).status_code == 409
    assert client.put(f"{CMS}/pages/{faq['id']}", headers=h, json={"titre": "FAQ", "slug": "autre"}).status_code == 409
    assert client.put(f"{CMS}/pages/{panier['id']}", headers=h, json={"titre": "Panier", "contenu": "texte"}).status_code == 409
    assert client.put(f"{CMS}/pages/{faq['id']}", headers=h, json={"titre": "FAQ", "contenu": "## Livraison\n\nSous 48 h."}).status_code == 200
    assert "Livraison" in client.get("/api/cms/pages/faq").json()["contenu"]
    # page libre : adresse système refusée, brouillon invisible, publiée visible
    assert client.post(CMS + "/pages", headers=h, json={"titre": "Panier bis", "slug": "panier"}).status_code in (409, 422)
    p = client.post(CMS + "/pages", headers=h, json={"titre": "Nos engagements", "contenu": "Texte"}).json()
    assert client.get("/api/cms/pages/nos-engagements").status_code == 404
    client.post(f"{CMS}/pages/{p['id']}/statut", headers=h, json={"statut": "publie"})
    assert client.get("/api/cms/pages/nos-engagements").json()["titre"] == "Nos engagements"


def test_catalogue_attributs_variantes_et_options_publiques(client, compte, admin_mp):
    _, h = admin_mp
    _, hv, url = _vendeur(client, compte, "Atelier Couleurs")
    p = _publier(client, hv, {"titre": "Tee-shirt coton", "prix": "20", "categorie": "Mode", "images": [url]})
    client.post(CMS + "/attributs", headers=h, json={"nom": "Couleur", "valeurs": ["Rouge", "Bleu", "Rouge"]})
    assert client.get(CMS + "/attributs", headers=h).json()["items"][0]["valeurs"] == ["Rouge", "Bleu"]
    fiche = client.get(f"{CMS}/catalogue/{p['id']}", headers=h).json()
    assert fiche["statut"] == "publie" and fiche["attributs_disponibles"][0]["nom"] == "Couleur"
    corps = {"titre": "Tee-shirt coton bio", "prix": "22", "prix_barre": "29", "images": [url], "mis_en_avant": True,
             "attributs": [{"nom": "Couleur", "valeurs": ["Rouge", "Bleu"], "variation": True},
                           {"nom": "Interne", "valeurs": ["x"], "visible": False}]}
    assert client.put(f"{CMS}/catalogue/{p['id']}", headers=h, json={**corps, "prix": "0"}).status_code == 422
    r = client.put(f"{CMS}/catalogue/{p['id']}", headers=h, json=corps).json()
    assert r["titre"] == "Tee-shirt coton bio" and r["statut"] == "publie" and r["prix_barre"] == "29.00"
    assert client.post(f"{CMS}/catalogue/{p['id']}/variantes", headers=h, json={}).status_code == 422
    r = client.post(f"{CMS}/catalogue/{p['id']}/variantes", headers=h, json={"attributs": {"Couleur": "Rouge"}, "stock": 3}).json()
    v = r["variantes"][0]
    assert v["nom"] == "Rouge"
    client.post(f"{CMS}/catalogue/{p['id']}/variantes", headers=h, json={"attributs": {"Couleur": "Bleu"}, "actif": False})
    opts = client.get(f"/api/cms/produits/{p['id']}/options").json()
    assert [a["nom"] for a in opts["attributs"]] == ["Couleur"]          # attribut masqué absent
    assert [x["nom"] for x in opts["variantes"]] == ["Rouge"]            # variante inactive absente
    assert opts["mis_en_avant"] and opts["prix_barre"] == "29.00"
    # le vendeur voit la fiche corrigée ; la liste admin compte les variantes
    assert client.get(f"/api/catalogue/produits/{p['id']}").json()["titre"] == "Tee-shirt coton bio"
    item = next(x for x in client.get(CMS + "/catalogue", headers=h, params={"q": "Tee-shirt"}).json()["items"] if x["id"] == p["id"])
    assert item["variantes"] == 2
    assert client.delete(f"{CMS}/catalogue/{p['id']}/variantes/{v['id']}", headers=h).status_code == 200


def test_adresses_libres_a_la_racine(client, admin_mp):
    """Pages et articles servis sur « /{adresse} » : adresse libre (plusieurs segments), unique entre pages et
    articles, jamais une route de la vitrine ; l'ancienne adresse redirige après un changement."""
    _, h = admin_mp
    p = client.post(CMS + "/pages", headers=h, json={"titre": "Aide au financement", "slug": "/Financement/Aide Création/",
                                                     "contenu": TEXTE}).json()
    assert p["slug"] == "financement/aide-creation"
    client.post(f"{CMS}/pages/{p['id']}/statut", headers=h, json={"statut": "publie"})
    r = client.get("/api/cms/adresse", params={"chemin": "financement/aide-creation"}).json()
    assert r["type"] == "page" and r["titre"] == "Aide au financement"
    assert client.get("/api/cms/adresse", params={"chemin": "Financement/Aide-Creation/"}).json() == {"redirection": "/financement/aide-creation"}
    # routes de la vitrine et anciens préfixes refusés
    for reservee in ("shop", "page/x", "blog/mon-article", "account", "espace-admin/test", "api"):
        assert client.post(CMS + "/pages", headers=h, json={"titre": "Essai", "slug": reservee}).status_code == 409, reservee
        assert client.post(CMS + "/articles", headers=h, json={"titre": "Essai", "slug": reservee}).status_code == 409, reservee
    # une adresse n'appartient qu'à un seul contenu, page ou article
    assert client.post(CMS + "/articles", headers=h, json={"titre": "Doublon", "slug": "financement/aide-creation"}).status_code == 409
    a = client.post(CMS + "/articles", headers=h, json={"titre": "Guide du financement", "contenu": TEXTE}).json()
    assert a["slug"] == "guide-du-financement"
    assert client.post(CMS + "/pages", headers=h, json={"titre": "Guide du financement"}).status_code == 409
    client.post(f"{CMS}/articles/{a['id']}/statut", headers=h, json={"statut": "publie"})
    assert client.get("/api/cms/adresse", params={"chemin": "guide-du-financement"}).json()["type"] == "article"
    # changement d'adresse : l'ancienne redirige vers la nouvelle
    corps = {"titre": "Aide au financement", "slug": "aide-financement", "contenu": TEXTE}
    assert client.put(f"{CMS}/pages/{p['id']}", headers=h, json=corps).json()["slug"] == "aide-financement"
    assert client.get("/api/cms/adresse", params={"chemin": "financement/aide-creation"}).json() == {"redirection": "/aide-financement"}
    assert client.get("/api/cms/adresse", params={"chemin": "aide-financement"}).json()["type"] == "page"
    # l'ancienne adresse redevient libre : un nouveau contenu qui la prend remplace la redirection
    n = client.post(CMS + "/articles", headers=h, json={"titre": "Nouveau", "slug": "financement/aide-creation", "contenu": TEXTE}).json()
    client.post(f"{CMS}/articles/{n['id']}/statut", headers=h, json={"statut": "publie"})
    assert client.get("/api/cms/adresse", params={"chemin": "financement/aide-creation"}).json()["id"] == n["id"]
    assert client.get("/api/cms/adresse", params={"chemin": "rien-par-ici"}).status_code == 404


def test_bloc_seo_geo_enregistre_et_public(client, admin_mp):
    _, h = admin_mp
    seo = {"seo_titre": "Financer son entreprise", "seo_description": "Les aides pour lancer son activité.",
           "seo_mots_cles": "financement, aide création", "seo_image": "/static/img/a.jpg", "seo_indexer": False,
           "geo_resume": "Zayado oriente les créateurs vers les aides adaptées.",
           "geo_faq": [{"question": "Qui peut demander une aide ?", "reponse": "Tout créateur d'entreprise."},
                       {"question": "", "reponse": "ignorée car sans question"}]}
    p = client.post(CMS + "/pages", headers=h, json={"titre": "Financer", "contenu": TEXTE, **seo}).json()
    assert client.post(CMS + "/pages", headers=h, json={"titre": "Piège", "seo_image": "javascript:alert(1)"}).status_code == 422
    client.post(f"{CMS}/pages/{p['id']}/statut", headers=h, json={"statut": "publie"})
    public = client.get("/api/cms/adresse", params={"chemin": "financer"}).json()
    assert public["seo_mots_cles"] == "financement, aide création" and public["seo_indexer"] is False
    assert public["geo_faq"] == [{"question": "Qui peut demander une aide ?", "reponse": "Tout créateur d'entreprise."}]
    # restaurer la 1re version garde les champs SEO de cette version
    client.put(f"{CMS}/pages/{p['id']}", headers=h, json={"titre": "Financer", "contenu": TEXTE})
    v = client.get(f"{CMS}/pages/{p['id']}", headers=h).json()["versions"]
    r = client.post(f"{CMS}/pages/{p['id']}/versions/{v[-1]['id']}/restaurer", headers=h).json()
    assert r["geo_resume"] == seo["geo_resume"] and r["seo_indexer"] is False


def test_baguette_ia_propose_le_referencement(client, admin_mp, monkeypatch):
    import marketplace_cms_ext
    _, h = admin_mp
    demandes = []

    class FauxClient:
        async def send_message(self, m):
            demandes.append(m.text)
            return ('```json\n{"seo_titre":"Aide au financement **Zayado**","seo_description":"<b>Trouvez</b> les aides.",'
                    '"seo_mots_cles":"aide, financement","geo_resume":"Zayado aide les créateurs.",'
                    '"geo_faq":[{"question":"Qui ?","reponse":"Les créateurs."},{"question":"","reponse":"x"}]}\n```')

    corps = {"type": "page", "titre": "Aide au financement", "adresse": "aide-financement",
             "contenu": TEXTE + " Les aides régionales, les prêts d'honneur et les subventions sont présentés ici. ![x](/static/a.jpg)"}
    assert client.post(CMS + "/ia/seo", headers=h, json={**corps, "contenu": "court"}).status_code == 422
    monkeypatch.setattr(marketplace_cms_ext, "client_ia", lambda systeme: None)
    assert client.post(CMS + "/ia/seo", headers=h, json=corps).status_code == 503
    monkeypatch.setattr(marketplace_cms_ext, "client_ia", lambda systeme: FauxClient())
    r = client.post(CMS + "/ia/seo", headers=h, json=corps)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["seo_titre"] == "Aide au financement Zayado" and d["seo_description"] == "Trouvez les aides."
    assert d["geo_faq"] == [{"question": "Qui ?", "reponse": "Les créateurs."}]
    assert "ADRESSE : /aide-financement" in demandes[0] and "![x]" not in demandes[0]


def test_plan_du_site_sans_noindex_ni_brouillon(client, admin_mp):
    _, h = admin_mp
    vue = client.post(CMS + "/pages", headers=h, json={"titre": "Visible partout", "contenu": TEXTE}).json()
    cachee = client.post(CMS + "/pages", headers=h, json={"titre": "Hors moteurs", "contenu": TEXTE, "seo_indexer": False}).json()
    client.post(CMS + "/pages", headers=h, json={"titre": "Encore brouillon", "contenu": TEXTE})
    for p in (vue, cachee):
        client.post(f"{CMS}/pages/{p['id']}/statut", headers=h, json={"statut": "publie"})
    adresses = {x["adresse"] for x in client.get("/api/cms/plan-du-site").json()["items"]}
    assert "/visible-partout" in adresses
    assert not {"/hors-moteurs", "/encore-brouillon", "/panier", "/404"} & adresses
