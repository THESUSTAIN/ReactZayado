"""Vitrine Zayado (2026-12-19) : l'accueil « / » présente l'écosystème (document vitrine:zayado, sections Zayado
modifiables dans le Page Builder) ; l'ancien accueil de la Marketplace garde sa clé « accueil » et passe sur
/marketplace ; la recherche globale couvre les pages et articles publiés."""
import pytest

from tests.test_marketplace_builder import B, CMS, _doc, _page_libre, _w, admin_mp  # noqa: F401


def test_pages_vitrine_zayado_et_marketplace(client, admin_mp):  # noqa: F811
    _, h = admin_mp
    vitrine = {v["id"]: v for v in client.get(B + "/pages", headers=h).json()["vitrine"]}
    assert vitrine["zayado"]["adresse"] == "/" and vitrine["accueil"]["adresse"] == "/marketplace"


def test_sections_zayado_acceptees_et_publiees(client, admin_mp, documents_propres):  # noqa: F811
    _, h = admin_mp
    contenu = _doc(
        _w("h", "zayado-hero", contenu={"titre": "La maison des entrepreneurs", "image": "/static/img/a.jpg",
                                        "boutons": [{"texte": "Découvrir", "lien": "#services"}]}),
        _w("c", "zayado-cartes", contenu={"cartes": [{"titre": "VisionAct", "lien": "/visionact", "etiquette": "Disponible"}]}),
        _w("l", "zayado-liste-attente", contenu={"liste": "sejours", "bouton_texte": "Être prévenu"}),
        _w("e", "zayado-etapes"), _w("n", "zayado-chiffres"), _w("i", "zayado-image-texte"), _w("b", "zayado-bandeau"),
    )
    d = client.put(f"{B}/documents/vitrine:zayado", headers=h, json={"contenu": contenu, "revision": 0})
    assert d.status_code == 200, d.text
    # aucune obligation de « module métier » sur l'accueil Zayado
    assert client.post(f"{B}/documents/vitrine:zayado/publier", headers=h, json={"revision": d.json()["revision"]}).status_code == 200
    rendu = client.get("/api/cms/builder/rendu", params={"cle": "vitrine:zayado"}).json()
    types = [w["type"] for w in rendu["contenu"]["sections"][0]["children"][0]["children"]]
    assert types[:3] == ["zayado-hero", "zayado-cartes", "zayado-liste-attente"]


def test_liens_des_sections_zayado_assainis(client, admin_mp):  # noqa: F811
    _, h = admin_mp
    mauvais = _doc(_w("c", "zayado-cartes", contenu={"cartes": [{"titre": "x", "lien": "javascript:alert(1)"}]}))
    assert client.put(f"{B}/documents/vitrine:zayado", headers=h, json={"contenu": mauvais, "revision": 0}).status_code == 422


def test_accueil_marketplace_garde_son_module(client, admin_mp):  # noqa: F811
    _, h = admin_mp
    d = client.put(f"{B}/documents/vitrine:accueil", headers=h, json={"contenu": _doc(_w("m", "systeme-module")), "revision": 0})
    assert d.status_code == 200, d.text


def _article(client, h, titre, resume, contenu):
    a = client.post(CMS + "/articles", headers=h, json={"titre": titre, "resume": resume, "contenu": contenu})
    assert a.status_code == 200, a.text
    a = a.json()
    assert client.post(f"{CMS}/articles/{a['id']}/statut", headers=h, json={"statut": "publie"}).status_code == 200
    return a


def test_recherche_globale_pages_et_articles(client, admin_mp):  # noqa: F811
    _, h = admin_mp
    p = _page_libre(client, h, titre="Déléguer sereinement")
    _article(client, h, "Trésorerie : trois réflexes", "Anticiper sans stress.", "<p>Un plan de <b>trésorerie</b> simple.</p>")
    brouillon = client.post(CMS + "/articles", headers=h, json={"titre": "Trésorerie secrète", "contenu": "brouillon"}).json()
    r = client.get("/api/cms/recherche", params={"q": "deleguer"}).json()        # sans accent ni majuscule
    assert any(x["adresse"] == f"/{p['slug']}" for x in r["pages"])
    r = client.get("/api/cms/recherche", params={"q": "tresorerie"}).json()
    titres = [x["titre"] for x in r["articles"]]
    assert "Trésorerie : trois réflexes" in titres and brouillon["titre"] not in titres   # jamais de brouillon
    assert all("<" not in x["extrait"] for x in r["articles"])
    assert client.get("/api/cms/recherche", params={"q": "a"}).json()["total"] == 0     # trop court
    # tous les mots doivent être présents
    assert client.get("/api/cms/recherche", params={"q": "tresorerie introuvablexyz"}).json()["total"] == 0


def test_recherche_exclut_les_pages_fonctionnelles():
    from types import SimpleNamespace as N
    from marketplace_cms_ext import chercher_contenus
    pages = [N(statut="publie", editable=False, slug="panier", seo_indexer=True, systeme=True, contenu="", titre="Panier",
               seo_description="", geo_resume="", seo_mots_cles=""),
             N(statut="publie", editable=True, slug="404", seo_indexer=True, systeme=True, contenu="Panier introuvable",
               titre="Page introuvable", seo_description="", geo_resume="", seo_mots_cles="")]
    assert chercher_contenus("panier", pages, [])["total"] == 0


# ── Le document par défaut de l'accueil (frontend) reste publiable tel quel ──
from pathlib import Path  # noqa: E402
import re  # noqa: E402

FRONT = Path(__file__).resolve().parents[3] / "frontend" / "zayado-marketplace"
MODELE = FRONT / "src" / "page-builder" / "templates" / "accueilZayado.js"


def test_modele_accueil_zayado_publiable_et_honnete():
    import marketplace_builder_ext as mb
    src = MODELE.read_text(encoding="utf-8")
    # chaque section utilise un type de widget accepté par le serveur
    types = set(re.findall(r"widget\('[^']+',\s*'([a-z0-9-]+)'", src))
    assert types and types <= set(mb.WIDGETS), types - set(mb.WIDGETS)
    # chaque image existe dans la vitrine
    for img in set(re.findall(r"\$\{IMG\}([A-Za-z0-9._-]+)", src)):
        assert (FRONT / "public" / "static" / "img" / "zayado" / "contenus" / img).is_file(), img
    # liens internes, ancres ou https uniquement (validation du Page Builder)
    for lien in re.findall(r"lien(?:_tout)?:\s*'([^']*)'", src):
        assert lien.startswith(("/", "#", "https://")) and not lien.startswith("//"), lien
    # séjours : jamais présentés comme disponibles, aucun prix
    assert "Bientôt" in src and "Sur demande" in src
    assert not re.search(r"\d+\s?€", src)


# ── Restauration des paramètres par défaut et pied de page configurable (20/12/2026) ──
CLES_TOUCHEES = ("site", "vitrine:zayado", "vitrine:accueil")


@pytest.fixture
def documents_propres(client):
    """Ces tests publient des documents partagés (site, accueils) : ils sont retirés ensuite, pour ne pas changer
    l'état attendu par les autres tests du Page Builder."""
    yield

    async def _nettoyer():
        from sqlalchemy import delete, select
        from services_partages.socle.db import async_session
        from marketplace_builder_ext import BuilderDocument, BuilderVersion
        async with async_session() as db:
            ids = [d.id for d in (await db.execute(select(BuilderDocument).where(BuilderDocument.cle.in_(CLES_TOUCHEES)))).scalars()]
            if ids:
                await db.execute(delete(BuilderVersion).where(BuilderVersion.document_id.in_(ids)))
                await db.execute(delete(BuilderDocument).where(BuilderDocument.id.in_(ids)))
                await db.commit()
    client.portal.call(_nettoyer)


def _publier(client, h, cle, contenu):
    d = client.put(f"{B}/documents/{cle}", headers=h, json={"contenu": contenu, "revision": 0, "forcer": True})
    assert d.status_code == 200, d.text
    r = client.post(f"{B}/documents/{cle}/publier", headers=h, json={"revision": d.json()["revision"]})
    assert r.status_code == 200, r.text


def test_pied_de_page_configurable_enregistre(client, admin_mp, documents_propres):  # noqa: F811
    _, h = admin_mp
    pied = {"afficher": True, "modele": "colonnes", "logo": "/static/img/zayado-logo.png", "logo_largeur": 140,
            "couleur_fond": "#0D1F38", "couleur_liens": "#DEC2A3", "newsletter_actif": True, "newsletter_titre": "Restez informé",
            "menus": [{"niveau": "titre", "texte": "Services"}, {"niveau": "lien", "texte": "VisionAct", "lien": "/visionact"}]}
    _publier(client, h, "site", {"pied": pied})
    lu = client.get("/api/cms/builder/site").json()["contenu"]["pied"]
    assert lu["modele"] == "colonnes" and lu["menus"][1]["lien"] == "/visionact" and lu["newsletter_actif"] is True
    # un logo en javascript: est refusé par la validation générique
    r = client.put(f"{B}/documents/site", headers=h, json={"contenu": {"pied": {"logo": "javascript:alert(1)"}}, "revision": 0, "forcer": True})
    assert r.status_code == 422


def test_restauration_page_seule_puis_site(client, admin_mp, documents_propres):  # noqa: F811
    _, h = admin_mp
    _publier(client, h, "vitrine:zayado", _doc(_w("h", "zayado-hero", contenu={"titre": "Ma page"})))
    _publier(client, h, "vitrine:accueil", _doc(_w("t", "titre", contenu={"texte": "Autre page"})))
    _publier(client, h, "site", {"pied": {"modele": "compact"}})
    # confirmation exigée par le serveur
    assert client.post(f"{B}/documents/vitrine:zayado/reinitialiser", headers=h, json={}).status_code == 422
    r = client.post(f"{B}/documents/vitrine:zayado/reinitialiser", headers=h, json={"confirme": True})
    assert r.status_code == 200 and r.json()["par_defaut"] is True and r.json()["publie"] is False
    assert client.get("/api/cms/builder/rendu", params={"cle": "vitrine:zayado"}).status_code == 404   # rendu d'origine
    # les autres pages et les paramètres du site ne bougent pas
    assert client.get("/api/cms/builder/rendu", params={"cle": "vitrine:accueil"}).status_code == 200
    assert client.get("/api/cms/builder/site").json()["contenu"]["pied"]["modele"] == "compact"
    # l'état précédent reste dans l'historique
    versions = client.get(f"{B}/documents/vitrine:zayado/versions", headers=h).json()["items"]
    assert any("Avant restauration" in v["note"] for v in versions)
    # paramètres du site
    assert client.post(f"{B}/documents/site/reinitialiser", headers=h, json={"confirme": True}).status_code == 200
    assert client.get("/api/cms/builder/site").json()["contenu"] is None
    assert client.get("/api/cms/builder/rendu", params={"cle": "vitrine:accueil"}).status_code == 200


def test_restauration_reservee_aux_admins(client, compte):
    _, h = compte(plan="serenite")
    assert client.post(f"{B}/documents/site/reinitialiser", headers=h, json={"confirme": True}).status_code in (401, 403)
