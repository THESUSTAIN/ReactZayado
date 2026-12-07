"""Contenus repris de Shopify (migration manuelle 2026-12-07_marketplace_cms_contenus_shopify.sql) :
ce que la production recevra doit passer les règles du CMS et trouver ses images dans la vitrine."""
import json
import re
from pathlib import Path

from marketplace_cms_ext import ADRESSES_RESERVEES, SLUGS_SYSTEME

RACINE = Path(__file__).resolve().parents[3]
SQL = RACINE / "bases_de_donnees" / "schemas" / "migrations_manuelles" / "2026-12-07_marketplace_cms_contenus_shopify.sql"
PUBLIC = RACINE / "frontend" / "zayado-marketplace" / "public"
REDIRECTIONS = RACINE / "frontend" / "zayado-marketplace" / "src" / "zayado" / "cms" / "redirections-shopify.json"
URL_SURE = re.compile(r"^(https?://[^\s<>\"']+|/(?!/)[^\s<>\"']*)$", re.I)   # même règle que url_sure / ContenuCms


def _sql() -> str:
    return SQL.read_text(encoding="utf-8")


def _slugs(table: str) -> set:
    return set(re.findall(rf"INSERT (?:IGNORE )?INTO {table} \(id, slug, [^)]*\) VALUES \('[^']+', '([^']+)'", _sql()))


def test_contenus_sans_html_et_liens_acceptes_par_le_cms():
    texte = _sql().replace("\\n", "\n")
    assert not re.search(r"<(p|div|span|h\d|ul|li|a|img|strong|em|br)\b", texte, re.I), "HTML resté dans un contenu"
    cibles = re.findall(r"\]\(([^)\s]+)\)", texte)
    assert len(cibles) > 100
    refusees = [c for c in cibles if not URL_SURE.match(c)]
    assert not refusees, f"liens refusés par le CMS à l'enregistrement : {refusees[:5]}"


def test_images_locales_presentes_dans_la_vitrine():
    images = set(re.findall(r"(/static/img/zayado/contenus/[A-Za-z0-9._-]+)", _sql()))
    assert len(images) >= 30
    manquantes = [i for i in images if not (PUBLIC / i.lstrip("/")).is_file()]
    assert not manquantes, manquantes
    # couvertures d'articles téléchargées du CDN Shopify : plus aucune image servie par Shopify
    inserts = [l for l in _sql().splitlines() if l.startswith("INSERT")]
    assert not [l for l in inserts if "cdn.shopify.com" in l]
    assert images >= set(re.findall(r"^UPDATE cms_articles SET image = '([^']+)'", _sql(), re.M))


def test_pages_et_articles_importes():
    pages, articles = _slugs("cms_pages"), _slugs("cms_articles")
    assert len(articles) == 27
    assert len(pages) >= 88
    # pages système complétées, jamais recréées sous une autre adresse
    assert {"a-propos", "contact", "faq", "devenir-vendeur"} <= pages
    assert not ({"vendre-sur-zayado", "favoris", "mes-commandes", "mon-espace"} & pages)
    # les pages système ne sont complétées que si leur contenu est vide (rejouable sans écraser)
    assert _sql().count("contenu = IF(TRIM(cms_pages.contenu) = '', VALUES(contenu), cms_pages.contenu)") == 4


def test_liens_internes_menent_a_un_contenu():
    texte = _sql().replace("\\n", "\n")
    contenus = _slugs("cms_pages") | SLUGS_SYSTEME | _slugs("cms_articles")
    assert not re.search(r"\]\(/(page|blog)/", texte), "ancien préfixe /page/ ou /blog/ dans un lien"
    for c in re.findall(r"\]\((/[^)\s]*)\)", texte):
        chemin = c.split("?")[0].split("#")[0].strip("/")
        if chemin and chemin.split("/")[0] not in ADRESSES_RESERVEES and "." not in chemin:
            assert chemin in contenus, c          # pages et articles à la racine : « /{adresse} »


def test_adresses_libres_sans_collision():
    pages, articles = _slugs("cms_pages"), _slugs("cms_articles")
    assert not pages & articles, "même adresse pour une page et un article"
    assert not {s.split("/")[0] for s in pages | articles} & ADRESSES_RESERVEES


def test_redirections_des_anciennes_adresses():
    r = json.loads(REDIRECTIONS.read_text(encoding="utf-8"))
    sources = {x["source"]: x["destination"] for x in r}
    assert sources["/pages/vendre-sur-zayado"] == "/devenir-vendeur"
    assert sources["/pages/favoris"] == "/account/wishlist"
    assert sources["/blogs/journal/:slug"] == "/:slug"
    contenus = _slugs("cms_pages") | SLUGS_SYSTEME | _slugs("cms_articles")
    for src, dest in sources.items():
        assert src.startswith(("/pages/", "/blogs/", "/policies/")), src
        chemin = dest.split("?")[0].strip("/")
        if dest.startswith("/") and ":" not in dest and chemin and chemin.split("/")[0] not in ADRESSES_RESERVEES:
            assert chemin in contenus, (src, dest)
