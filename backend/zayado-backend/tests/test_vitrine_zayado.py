"""Vitrine Zayado (2026-12-19) : l'accueil « / » présente l'écosystème (document vitrine:zayado, sections Zayado
modifiables dans le Page Builder) ; l'ancien accueil de la Marketplace garde sa clé « accueil » et passe sur
/marketplace ; la recherche globale couvre les pages et articles publiés."""
import pytest

from tests.test_marketplace_builder import B, CMS, _doc, _page_libre, _w, admin_mp  # noqa: F401


def test_pages_vitrine_zayado_et_marketplace(client, admin_mp):  # noqa: F811
    _, h = admin_mp
    vitrine = {v["id"]: v for v in client.get(B + "/pages", headers=h).json()["vitrine"]}
    assert vitrine["zayado"]["adresse"] == "/" and vitrine["accueil"]["adresse"] == "/marketplace"


def test_sections_zayado_acceptees_et_publiees(client, admin_mp):  # noqa: F811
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
