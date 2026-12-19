"""CMS de la Marketplace (2026-12-07, étape 3 de l'espace /espace-admin).

Modèle de contenu repris du back-office Kyper (Strapi v5 du package Martfury : banner, post, post-category, product
attributes / variants) et réécrit ici en Python, sur les tables de la Marketplace :
  • Bannières (`cms_bannieres`) : un emplacement (accueil, promotions, rayons…), une image, un lien, un ordre,
    une période d'affichage facultative ; brouillon → publiée → archivée.
  • Articles du blog (`cms_articles`) et leurs catégories (`cms_categories_articles`).
  • Pages de contenu (`cms_pages`) : pages libres et pages SYSTÈME (panier, commande, favoris, comparateur, suivi,
    à propos, contact, FAQ, 404, devenir vendeur, boutique vendeur) créées d'office, jamais supprimées, adresse figée.
  • Historique (`cms_versions`) : chaque enregistrement d'un article ou d'une page garde une version restaurable.
  • Catalogue : l'ADMIN Marketplace modifie les fiches produits et services des vendeurs (journalisé), leurs
    attributs descriptifs et leurs variantes (`marketplace_attributs` = attributs réutilisables avec leurs valeurs,
    `marketplace_variantes` = déclinaisons d'une fiche, `marketplace_fiches_cms` = attributs, mise en avant et prix
    barré d'une fiche). La publication et le refus des fiches restent ceux de la modération existante (part2_ext).

Contenu rédactionnel : texte balisé simple (titres « ## », listes « - », liens [texte](url), images ![alt](url)),
affiché par la vitrine SANS HTML injecté. Les adresses (images, liens) sont limitées à http(s) et aux chemins « / ».

Adresses (2026-12-07, demande de l'utilisateur) : pages ET articles sont servis à la racine de la vitrine,
« /{adresse} », adresse choisie librement par l'ADMIN (un ou plusieurs segments : « financement/aide-creation »).
Une adresse est unique entre pages et articles et ne peut pas commencer par une route de la vitrine
(ADRESSES_RESERVEES). Quand une adresse change, l'ancienne est gardée (`cms_redirections`) et redirige vers la
nouvelle. Bloc « Référencement SEO / GEO » : titre, description, mots-clés, image de partage, indexation, résumé
pour les moteurs IA et questions-réponses (FAQPage) ; POST /admin/marketplace/cms/ia/seo les propose par l'IA.

Lecture publique (vitrine) : /api/cms/adresse?chemin=… (page, article ou redirection), /api/cms/bannieres,
/api/cms/articles, /api/cms/articles/{slug}, /api/cms/categories-articles, /api/cms/pages/{slug},
/api/cms/produits/{pid}/options — contenu publié seulement.
Administration : /api/admin/marketplace/cms/* — ADMIN Marketplace uniquement, chaque action journalisée.
"""

import asyncio
import json
import logging
import re
import uuid
from datetime import datetime
from typing import Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import admin_marketplace, journaliser
from marketplace_offre_ext import MarketplaceCategorie, slugifier

log = logging.getLogger("zayado.marketplace.cms")

STATUTS_CONTENU = ("brouillon", "publie", "archive")
EMPLACEMENTS = {
    "accueil_principal": "Accueil — grand carrousel",
    "accueil_secondaire": "Accueil — bannières à côté du carrousel",
    "accueil_promotions": "Accueil — bandeau promotions",
    "rayons": "Pages rayons et catalogue",
    "blog": "Blog",
}
# Pages système : adresse figée, jamais supprimées. « contenu » = la page affiche un texte éditable ;
# sinon la page est fonctionnelle (panier, commande…) et seuls son titre et son référencement se règlent.
PAGES_SYSTEME = [
    ("panier", "Panier", False), ("commande", "Commande et paiement", False), ("favoris", "Favoris", False),
    ("comparateur", "Comparateur", False), ("suivi-commande", "Suivi de commande", False),
    ("a-propos", "À propos", True), ("contact", "Contact", True), ("faq", "Questions fréquentes", True),
    ("404", "Page introuvable", True), ("devenir-vendeur", "Devenir vendeur", True),
    ("boutique-vendeur", "Boutique d'un vendeur", False),
]
SLUGS_SYSTEME = {s for s, _, _ in PAGES_SYSTEME}
# Premier segment interdit pour une adresse de page ou d'article : routes de la vitrine
# (frontend/zayado-marketplace/src/app) et chemins techniques. « page » et « blog » : anciennes adresses redirigées.
ADRESSES_RESERVEES = {
    "account", "api", "auth", "blog", "category", "espace-admin", "espace-client", "espace-vendeur", "login",
    "page", "product", "search", "shop", "store", "stores", "vendor", "static", "_next", "favicon-ico",
    "robots-txt", "sitemap-xml", "admin", "app",
}
ADRESSE_MAX, SEGMENTS_MAX, FAQ_MAX = 180, 5, 12
VERSIONS_GARDEES = 30


def _id() -> str:
    return str(uuid.uuid4())


def _iso(d) -> Optional[str]:
    return d.isoformat() if hasattr(d, "isoformat") else (str(d) if d else None)


def url_sure(u: str) -> str:
    """Adresse d'image ou de lien acceptée : vide, chemin du site (« /… », pas « // ») ou http(s)://."""
    u = (u or "").strip()
    if not u:
        return ""
    if (u.startswith("/") and not u.startswith("//")) or re.match(r"^https?://[^\s<>\"']+$", u, re.I):
        return u
    raise HTTPException(422, f"Adresse refusée : {u[:80]} (http(s):// ou chemin commençant par /).")


def normaliser_adresse(brut: str) -> str:
    """« /Aide/Financement 2026 » → « aide/financement-2026 » : segments en minuscules sans accents, séparés par « / »."""
    segments = [slugifier(x) for x in (brut or "").replace("\\", "/").split("/")]
    return "/".join(x for x in segments if x)


def verifier_adresse(adresse: str) -> str:
    if not adresse:
        raise HTTPException(422, "Adresse invalide.")
    segments = adresse.split("/")
    if len(adresse) > ADRESSE_MAX or len(segments) > SEGMENTS_MAX:
        raise HTTPException(422, f"Adresse trop longue ({ADRESSE_MAX} caractères et {SEGMENTS_MAX} segments au plus).")
    if segments[0] in ADRESSES_RESERVEES:
        raise HTTPException(409, f"L'adresse « /{adresse} » est réservée à la Marketplace (/{segments[0]}).")
    return adresse


def _faq(liste) -> list:
    out = []
    for x in liste or []:
        q = str((x or {}).get("question", "")).strip()[:300] if isinstance(x, dict) else ""
        r = str((x or {}).get("reponse", "")).strip()[:2000] if isinstance(x, dict) else ""
        if q and r:
            out.append({"question": q, "reponse": r})
    return out[:FAQ_MAX]


def client_ia(systeme: str):
    """Client IA texte (llm_mammouth, comme le reste de Zayado) : Mammouth AI avec MAMMOTH_API_KEY, sinon la clé
    Emergent ; None si aucune clé n'est configurée."""
    from llm_mammouth import EmergentChat, MammouthChat, cle_emergent, cle_mammouth
    if cle_mammouth():
        return MammouthChat(api_key=cle_mammouth(), system_message=systeme, max_tokens=1500)
    if cle_emergent():
        return EmergentChat(system_message=systeme, session_id=f"cms-seo-{uuid.uuid4().hex[:8]}")
    return None


def _liens_du_contenu(texte: str) -> None:
    for u in re.findall(r"\]\(([^)\s]+)\)", texte or ""):
        url_sure(u)


def _prix(v: Optional[str]) -> Optional[str]:
    if v in (None, ""):
        return None
    try:
        n = round(float(str(v).replace(",", ".")), 2)
    except ValueError:
        raise HTTPException(422, "Prix invalide.")
    if n < 0:
        raise HTTPException(422, "Le prix ne peut pas être négatif.")
    return f"{n:.2f}"


# ═══════════════════════════════ Tables ═══════════════════════════════

class CmsBanniere(Base):
    __tablename__ = "cms_bannieres"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    emplacement: Mapped[str] = mapped_column(String(30), index=True)
    titre: Mapped[str] = mapped_column(String(160), default="")
    sous_titre: Mapped[str] = mapped_column(String(255), default="")
    texte_bouton: Mapped[str] = mapped_column(String(60), default="")
    lien: Mapped[str] = mapped_column(String(500), default="")
    image: Mapped[str] = mapped_column(String(500), default="")
    image_mobile: Mapped[str] = mapped_column(String(500), default="")
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    statut: Mapped[str] = mapped_column(String(20), default="brouillon", index=True)
    debut: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    fin: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class CmsCategorieArticle(Base):
    __tablename__ = "cms_categories_articles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True)
    nom: Mapped[str] = mapped_column(String(120))
    resume: Mapped[str] = mapped_column(String(500), default="")
    image: Mapped[str] = mapped_column(String(500), default="")
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CmsArticle(Base):
    __tablename__ = "cms_articles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    titre: Mapped[str] = mapped_column(String(255), default="")
    resume: Mapped[str] = mapped_column(Text, default="")
    contenu: Mapped[str] = mapped_column(Text, default="")
    image: Mapped[str] = mapped_column(String(500), default="")
    auteur: Mapped[str] = mapped_column(String(120), default="")
    tags: Mapped[str] = mapped_column(String(255), default="")
    categorie_ids: Mapped[list] = mapped_column(JSON, default=list)
    seo_titre: Mapped[str] = mapped_column(String(255), default="")
    seo_description: Mapped[str] = mapped_column(String(500), default="")
    seo_mots_cles: Mapped[str] = mapped_column(String(255), default="")
    seo_image: Mapped[str] = mapped_column(String(500), default="")
    seo_indexer: Mapped[bool] = mapped_column(Boolean, default=True)
    geo_resume: Mapped[str] = mapped_column(Text, default="")
    geo_faq: Mapped[list] = mapped_column(JSON, default=list)
    statut: Mapped[str] = mapped_column(String(20), default="brouillon", index=True)
    publie_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class CmsPage(Base):
    __tablename__ = "cms_pages"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    titre: Mapped[str] = mapped_column(String(255), default="")
    contenu: Mapped[str] = mapped_column(Text, default="")
    seo_titre: Mapped[str] = mapped_column(String(255), default="")
    seo_description: Mapped[str] = mapped_column(String(500), default="")
    seo_mots_cles: Mapped[str] = mapped_column(String(255), default="")
    seo_image: Mapped[str] = mapped_column(String(500), default="")
    seo_indexer: Mapped[bool] = mapped_column(Boolean, default=True)
    geo_resume: Mapped[str] = mapped_column(Text, default="")
    geo_faq: Mapped[list] = mapped_column(JSON, default=list)
    statut: Mapped[str] = mapped_column(String(20), default="brouillon", index=True)
    systeme: Mapped[bool] = mapped_column(Boolean, default=False)
    editable: Mapped[bool] = mapped_column(Boolean, default=True)   # page système fonctionnelle : contenu non éditable
    publie_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class CmsRedirection(Base):
    """Ancienne adresse d'une page ou d'un article → son adresse actuelle (redirection permanente de la vitrine)."""
    __tablename__ = "cms_redirections"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    source: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    cible_type: Mapped[str] = mapped_column(String(20))            # page | article
    cible_id: Mapped[str] = mapped_column(String(36), index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CmsVersion(Base):
    __tablename__ = "cms_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    type: Mapped[str] = mapped_column(String(20), index=True)          # article | page
    cible_id: Mapped[str] = mapped_column(String(36), index=True)
    numero: Mapped[int] = mapped_column(Integer, default=1)
    donnees: Mapped[dict] = mapped_column(JSON, default=dict)
    note: Mapped[str] = mapped_column(String(120), default="")
    auteur_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceAttribut(Base):
    __tablename__ = "marketplace_attributs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    nom: Mapped[str] = mapped_column(String(80))
    valeurs: Mapped[list] = mapped_column(JSON, default=list)
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceFicheCms(Base):
    __tablename__ = "marketplace_fiches_cms"
    produit_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    attributs: Mapped[list] = mapped_column(JSON, default=list)     # [{nom, valeurs[], visible, variation}]
    mis_en_avant: Mapped[bool] = mapped_column(Boolean, default=False)
    prix_barre: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class MarketplaceVariante(Base):
    __tablename__ = "marketplace_variantes"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    produit_id: Mapped[str] = mapped_column(String(36), index=True)
    nom: Mapped[str] = mapped_column(String(160), default="")
    attributs: Mapped[dict] = mapped_column(JSON, default=dict)     # {« Couleur » : « Rouge », « Taille » : « M »}
    sku: Mapped[str] = mapped_column(String(80), default="")
    prix: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)       # vide = prix de la fiche
    prix_barre: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    stock: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    image: Mapped[str] = mapped_column(String(500), default="")
    actif: Mapped[bool] = mapped_column(Boolean, default=True)
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ═══════════════════════════════ Formats ═══════════════════════════════

class BanniereIn(BaseModel):
    emplacement: str = Field(max_length=30)
    titre: str = Field(default="", max_length=160)
    sous_titre: str = Field(default="", max_length=255)
    texte_bouton: str = Field(default="", max_length=60)
    lien: str = Field(default="", max_length=500)
    image: str = Field(min_length=1, max_length=500)
    image_mobile: str = Field(default="", max_length=500)
    ordre: int = Field(default=0, ge=0, le=9999)
    statut: str = Field(default="brouillon", max_length=20)
    debut: Optional[datetime] = None
    fin: Optional[datetime] = None


class CategorieArticleIn(BaseModel):
    nom: str = Field(min_length=2, max_length=120)
    resume: str = Field(default="", max_length=500)
    image: str = Field(default="", max_length=500)
    ordre: int = Field(default=0, ge=0, le=9999)


class FaqIn(BaseModel):
    question: str = Field(default="", max_length=300)
    reponse: str = Field(default="", max_length=2000)


class ArticleIn(BaseModel):
    titre: str = Field(min_length=3, max_length=255)
    slug: str = Field(default="", max_length=250)
    resume: str = Field(default="", max_length=2000)
    contenu: str = Field(default="", max_length=200000)
    image: str = Field(default="", max_length=500)
    auteur: str = Field(default="", max_length=120)
    tags: str = Field(default="", max_length=255)
    categorie_ids: list[str] = Field(default_factory=list, max_length=20)
    seo_titre: str = Field(default="", max_length=255)
    seo_description: str = Field(default="", max_length=500)
    seo_mots_cles: str = Field(default="", max_length=255)
    seo_image: str = Field(default="", max_length=500)
    seo_indexer: bool = True
    geo_resume: str = Field(default="", max_length=2000)
    geo_faq: list[FaqIn] = Field(default_factory=list, max_length=FAQ_MAX)


class PageIn(BaseModel):
    titre: str = Field(min_length=2, max_length=255)
    slug: str = Field(default="", max_length=250)
    contenu: str = Field(default="", max_length=200000)
    seo_titre: str = Field(default="", max_length=255)
    seo_description: str = Field(default="", max_length=500)
    seo_mots_cles: str = Field(default="", max_length=255)
    seo_image: str = Field(default="", max_length=500)
    seo_indexer: bool = True
    geo_resume: str = Field(default="", max_length=2000)
    geo_faq: list[FaqIn] = Field(default_factory=list, max_length=FAQ_MAX)


class SeoIaIn(BaseModel):
    type: str = Field(default="page", max_length=10)              # page | article
    titre: str = Field(default="", max_length=255)
    resume: str = Field(default="", max_length=2000)
    contenu: str = Field(default="", max_length=200000)
    adresse: str = Field(default="", max_length=250)


class AttributIn(BaseModel):
    nom: str = Field(min_length=1, max_length=80)
    valeurs: list[str] = Field(default_factory=list, max_length=100)
    ordre: int = Field(default=0, ge=0, le=9999)


class AttributFicheIn(BaseModel):
    nom: str = Field(min_length=1, max_length=80)
    valeurs: list[str] = Field(default_factory=list, max_length=100)
    visible: bool = True
    variation: bool = False


class FicheIn(BaseModel):
    titre: str = Field(min_length=3, max_length=255)
    description: str = Field(default="", max_length=20000)
    prix: str = Field(max_length=20)
    prix_barre: Optional[str] = Field(default=None, max_length=20)
    stock: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    sku: str = Field(default="", max_length=80)
    categorie_id: Optional[str] = Field(default=None, max_length=36)
    images: list[str] = Field(default_factory=list, max_length=12)
    mis_en_avant: bool = False
    attributs: list[AttributFicheIn] = Field(default_factory=list, max_length=20)


class VarianteIn(BaseModel):
    nom: str = Field(default="", max_length=160)
    attributs: dict[str, str] = Field(default_factory=dict)
    sku: str = Field(default="", max_length=80)
    prix: Optional[str] = Field(default=None, max_length=20)
    prix_barre: Optional[str] = Field(default=None, max_length=20)
    stock: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    image: str = Field(default="", max_length=500)
    actif: bool = True
    ordre: int = Field(default=0, ge=0, le=9999)


class StatutIn(BaseModel):
    statut: str = Field(max_length=20)


def _valeurs(liste: list[str]) -> list[str]:
    vues, out = set(), []
    for v in liste:
        v = (v or "").strip()[:80]
        if v and v.lower() not in vues:
            vues.add(v.lower())
            out.append(v)
    return out


def banniere_json(b: CmsBanniere) -> dict:
    return {"id": b.id, "emplacement": b.emplacement, "titre": b.titre, "sous_titre": b.sous_titre,
            "texte_bouton": b.texte_bouton, "lien": b.lien, "image": b.image, "image_mobile": b.image_mobile,
            "ordre": b.ordre, "statut": b.statut, "debut": _iso(b.debut), "fin": _iso(b.fin), "maj_le": _iso(b.maj_le)}


def categorie_json(c: CmsCategorieArticle, nombre: Optional[int] = None) -> dict:
    out = {"id": c.id, "slug": c.slug, "nom": c.nom, "resume": c.resume, "image": c.image, "ordre": c.ordre}
    if nombre is not None:
        out["nombre"] = nombre
    return out


def seo_json(c) -> dict:
    """Champs SEO / GEO (colonnes ajoutées après coup : NULL sur une base migrée → valeurs par défaut)."""
    return {"seo_mots_cles": c.seo_mots_cles or "", "seo_image": c.seo_image or "",
            "seo_indexer": c.seo_indexer is not False, "geo_resume": c.geo_resume or "", "geo_faq": _faq(c.geo_faq)}


def article_json(a: CmsArticle, complet: bool = True) -> dict:
    out = {"id": a.id, "slug": a.slug, "titre": a.titre, "resume": a.resume, "image": a.image, "auteur": a.auteur,
           "tags": [t.strip() for t in (a.tags or "").split(",") if t.strip()], "categorie_ids": a.categorie_ids or [],
           "statut": a.statut, "publie_le": _iso(a.publie_le), "maj_le": _iso(a.maj_le)}
    if complet:
        out.update({"contenu": a.contenu, "seo_titre": a.seo_titre, "seo_description": a.seo_description, **seo_json(a)})
    return out


def page_json(p: CmsPage, complet: bool = True) -> dict:
    out = {"id": p.id, "slug": p.slug, "titre": p.titre, "statut": p.statut, "systeme": bool(p.systeme),
           "editable": bool(p.editable), "publie_le": _iso(p.publie_le), "maj_le": _iso(p.maj_le)}
    if complet:
        out.update({"contenu": p.contenu, "seo_titre": p.seo_titre, "seo_description": p.seo_description, **seo_json(p)})
    return out


# ─── Recherche globale de la vitrine (pages et articles publiés) — 2026-12-19 ───────────────────────────
# La vitrine Zayado cherche dans tout l'écosystème : ce module couvre les CONTENUS (pages de services, pages
# d'information, articles du blog) ; la vitrine y ajoute les produits et les boutiques par l'API du catalogue.

def _sans_accents(t: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", t.lower()).strip()


def _texte_contenu(html: str) -> str:
    t = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", str(html or ""), flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"&nbsp;|&#160;", " ", t)
    t = re.sub(r"&[a-z]+;|&#\d+;", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def _extrait(texte: str, termes: list, n: int = 170) -> str:
    """Passage du texte autour du premier terme trouvé (ou le début du texte)."""
    bas = _sans_accents(texte)
    pos = min([i for i in (bas.find(t) for t in termes) if i >= 0] or [0])
    debut = max(0, pos - 60)
    morceau = texte[debut:debut + n].strip()
    return ("…" if debut > 0 else "") + morceau + ("…" if debut + n < len(texte) else "")


def chercher_contenus(q: str, pages: list, articles: list, limite: int = 8) -> dict:
    """Pages et articles PUBLIÉS correspondant à `q` (tous les mots, sans tenir compte des accents ni de la casse),
    classés : titre > résumé et référencement > texte. Les pages fonctionnelles (panier, commande…) et la page 404
    sont exclues, comme dans le plan du site."""
    termes = [t for t in _sans_accents(q).split(" ") if len(t) >= 2][:8]
    if not termes:
        return {"pages": [], "articles": [], "total": 0}

    def score(titre: str, accroche: str, corps: str) -> int:
        champs = (_sans_accents(titre), _sans_accents(accroche), _sans_accents(corps))
        if not all(any(t in c for c in champs) for t in termes):
            return 0
        return sum(5 * (t in champs[0]) + 2 * (t in champs[1]) + (t in champs[2]) for t in termes)

    trouves_pages = []
    for p in pages:
        if p.statut != "publie" or not p.editable or p.slug == "404" or p.seo_indexer is False:
            continue
        corps = _texte_contenu(p.contenu)
        if p.systeme and not corps:
            continue
        accroche = " ".join(filter(None, [p.seo_description, p.geo_resume, p.seo_mots_cles]))
        sc = score(p.titre, accroche, corps)
        if sc:
            trouves_pages.append((sc, {"type": "page", "titre": p.titre, "adresse": f"/{p.slug}",
                                       "extrait": p.seo_description or _extrait(corps or accroche, termes)}))
    trouves_articles = []
    for a in articles:
        if a.statut != "publie" or a.seo_indexer is False:
            continue
        corps = _texte_contenu(a.contenu)
        accroche = " ".join(filter(None, [a.resume, a.seo_description, a.geo_resume, a.tags]))
        sc = score(a.titre, accroche, corps)
        if sc:
            trouves_articles.append((sc, {"type": "article", "titre": a.titre, "adresse": f"/{a.slug}",
                                          "image": a.image or "", "date": _iso(a.publie_le),
                                          "extrait": a.resume or a.seo_description or _extrait(corps, termes)}))
    trier = lambda l: [x for _, x in sorted(l, key=lambda e: -e[0])][:limite]  # noqa: E731
    return {"pages": trier(trouves_pages), "articles": trier(trouves_articles),
            "total": len(trouves_pages) + len(trouves_articles)}


def variante_json(v: MarketplaceVariante) -> dict:
    return {"id": v.id, "nom": v.nom, "attributs": v.attributs or {}, "sku": v.sku, "prix": v.prix,
            "prix_barre": v.prix_barre, "stock": v.stock, "image": v.image, "actif": bool(v.actif), "ordre": v.ordre}


async def assurer_pages_systeme(db: AsyncSession) -> None:
    """Crée les pages système manquantes (publiées, contenu vide) : leur adresse ne change jamais."""
    presentes = set((await db.execute(select(CmsPage.slug).where(CmsPage.slug.in_(SLUGS_SYSTEME)))).scalars())
    for slug, titre, editable in PAGES_SYSTEME:
        if slug not in presentes:
            db.add(CmsPage(slug=slug, titre=titre, systeme=True, editable=editable, statut="publie", publie_le=utcnow()))
    if len(presentes) < len(SLUGS_SYSTEME):
        await db.commit()


def install_marketplace_cms(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    VendorProduct = g["VendorProduct"]

    async def exiger_admin_mp(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous avec votre compte Zayado.")
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(401, "Session invalide.")
        if getattr(u, "bloque", False):
            raise HTTPException(403, "Votre compte est suspendu.")
        if not await admin_marketplace(db, u):
            raise HTTPException(403, "Réservé aux administrateurs de la Marketplace.")
        return u

    async def _versionner(db, type_: str, cible_id: str, donnees: dict, auteur_id: str, note: str) -> None:
        dernier = (await db.execute(select(func.max(CmsVersion.numero)).where(CmsVersion.type == type_,
                                                                              CmsVersion.cible_id == cible_id))).scalar()
        db.add(CmsVersion(type=type_, cible_id=cible_id, numero=(dernier or 0) + 1, donnees=donnees,
                          note=note[:120], auteur_id=auteur_id))
        anciennes = (await db.execute(select(CmsVersion).where(CmsVersion.type == type_, CmsVersion.cible_id == cible_id)
                                      .order_by(CmsVersion.numero.desc()).offset(VERSIONS_GARDEES - 1))).scalars().all()
        for v in anciennes:
            await db.delete(v)

    async def _versions(db, type_: str, cible_id: str) -> list:
        rows = (await db.execute(select(CmsVersion).where(CmsVersion.type == type_, CmsVersion.cible_id == cible_id)
                                 .order_by(CmsVersion.numero.desc()))).scalars().all()
        emails = {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_({r.auteur_id for r in rows if r.auteur_id})))).scalars()} if rows else {}
        return [{"id": r.id, "numero": r.numero, "note": r.note, "auteur": emails.get(r.auteur_id, ""),
                 "le": _iso(r.cree_le), "titre": (r.donnees or {}).get("titre", "")} for r in rows]

    # ══════════ Bannières ══════════
    def _valider_banniere(body: BanniereIn) -> None:
        if body.emplacement not in EMPLACEMENTS:
            raise HTTPException(422, "Emplacement inconnu.")
        if body.statut not in STATUTS_CONTENU:
            raise HTTPException(422, "Statut inconnu.")
        url_sure(body.image), url_sure(body.image_mobile), url_sure(body.lien)
        if body.debut and body.fin and body.fin <= body.debut:
            raise HTTPException(422, "La fin d'affichage doit suivre le début.")

    def _remplir_banniere(b: CmsBanniere, body: BanniereIn, auteur_id: str) -> None:
        for k in ("emplacement", "titre", "sous_titre", "texte_bouton", "lien", "image", "image_mobile", "ordre", "statut"):
            v = getattr(body, k)
            setattr(b, k, v.strip() if isinstance(v, str) else v)
        b.debut, b.fin, b.maj_le, b.maj_par = body.debut, body.fin, utcnow(), auteur_id

    @api.get("/admin/marketplace/cms/bannieres")
    async def cms_bannieres(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        rows = (await db.execute(select(CmsBanniere).order_by(CmsBanniere.emplacement, CmsBanniere.ordre))).scalars().all()
        return {"items": [banniere_json(b) for b in rows], "emplacements": EMPLACEMENTS}

    @api.post("/admin/marketplace/cms/bannieres")
    async def cms_banniere_creer(body: BanniereIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        _valider_banniere(body)
        b = CmsBanniere(id=_id())
        _remplir_banniere(b, body, u.id)
        db.add(b)
        await journaliser(db, u.id, "cms.banniere.creee", b.id, b.titre or b.emplacement)
        await db.commit()
        return banniere_json(b)

    @api.put("/admin/marketplace/cms/bannieres/{bid}")
    async def cms_banniere_modifier(bid: str, body: BanniereIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        b = await db.get(CmsBanniere, bid)
        if b is None:
            raise HTTPException(404, "Bannière introuvable.")
        _valider_banniere(body)
        ancien = b.statut
        _remplir_banniere(b, body, u.id)
        await journaliser(db, u.id, "cms.banniere.modifiee", b.id,
                          f"{b.titre or b.emplacement}" + (f" : {ancien} → {b.statut}" if ancien != b.statut else ""))
        await db.commit()
        return banniere_json(b)

    @api.delete("/admin/marketplace/cms/bannieres/{bid}")
    async def cms_banniere_supprimer(bid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        b = await db.get(CmsBanniere, bid)
        if b is None:
            raise HTTPException(404, "Bannière introuvable.")
        await journaliser(db, u.id, "cms.banniere.supprimee", b.id, b.titre or b.emplacement)
        await db.delete(b)
        await db.commit()
        return {"ok": True}

    # ══════════ Catégories d'articles ══════════
    @api.get("/admin/marketplace/cms/categories-articles")
    async def cms_categories(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        cats = (await db.execute(select(CmsCategorieArticle).order_by(CmsCategorieArticle.ordre, CmsCategorieArticle.nom))).scalars().all()
        articles = (await db.execute(select(CmsArticle.categorie_ids))).scalars().all()
        compte = {}
        for ids in articles:
            for i in ids or []:
                compte[i] = compte.get(i, 0) + 1
        return {"items": [categorie_json(c, compte.get(c.id, 0)) for c in cats]}

    async def _slug_categorie(db, nom: str, cid: Optional[str] = None) -> str:
        slug = slugifier(nom)[:140]
        if not slug:
            raise HTTPException(422, "Nom invalide.")
        doublon = (await db.execute(select(CmsCategorieArticle).where(CmsCategorieArticle.slug == slug))).scalars().first()
        if doublon and doublon.id != cid:
            raise HTTPException(409, f"La catégorie « {doublon.nom} » existe déjà.")
        return slug

    @api.post("/admin/marketplace/cms/categories-articles")
    async def cms_categorie_creer(body: CategorieArticleIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        c = CmsCategorieArticle(id=_id(), slug=await _slug_categorie(db, body.nom), nom=body.nom.strip(),
                                resume=body.resume.strip(), image=url_sure(body.image), ordre=body.ordre)
        db.add(c)
        await journaliser(db, u.id, "cms.categorie.creee", c.id, c.nom)
        await db.commit()
        return categorie_json(c)

    @api.put("/admin/marketplace/cms/categories-articles/{cid}")
    async def cms_categorie_modifier(cid: str, body: CategorieArticleIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        c = await db.get(CmsCategorieArticle, cid)
        if c is None:
            raise HTTPException(404, "Catégorie introuvable.")
        c.slug = await _slug_categorie(db, body.nom, cid)
        c.nom, c.resume, c.image, c.ordre, c.maj_le = body.nom.strip(), body.resume.strip(), url_sure(body.image), body.ordre, utcnow()
        await journaliser(db, u.id, "cms.categorie.modifiee", c.id, c.nom)
        await db.commit()
        return categorie_json(c)

    @api.delete("/admin/marketplace/cms/categories-articles/{cid}")
    async def cms_categorie_supprimer(cid: str, db: AsyncSession = Depends(get_db)):
        """Supprime la catégorie et la retire des articles qui la portaient (les articles restent)."""
        u = await exiger_admin_mp(db)
        c = await db.get(CmsCategorieArticle, cid)
        if c is None:
            raise HTTPException(404, "Catégorie introuvable.")
        for a in (await db.execute(select(CmsArticle))).scalars():
            if cid in (a.categorie_ids or []):
                a.categorie_ids = [i for i in a.categorie_ids if i != cid]
        await journaliser(db, u.id, "cms.categorie.supprimee", c.id, c.nom)
        await db.delete(c)
        await db.commit()
        return {"ok": True}

    # ══════════ Articles ══════════
    async def _slug_libre(db, modele, souhaite: str, titre: str, ident: Optional[str]) -> str:
        """Adresse libre à la racine de la vitrine, unique entre pages et articles, hors routes réservées."""
        slug = verifier_adresse(normaliser_adresse(souhaite) or slugifier(titre))
        for m in (CmsPage, CmsArticle):
            doublon = (await db.execute(select(m).where(m.slug == slug))).scalars().first()
            if doublon and not (m is modele and doublon.id == ident):
                quoi = "une page" if m is CmsPage else "un article"
                raise HTTPException(409, f"L'adresse « /{slug} » est déjà utilisée par {quoi} (« {doublon.titre} »).")
        return slug

    async def _changer_adresse(db, type_: str, c, nouvelle: str) -> None:
        """Pose la nouvelle adresse ; l'ancienne (si le contenu en avait une) redirige désormais vers lui."""
        ancienne = c.slug
        c.slug = nouvelle
        await db.execute(CmsRedirection.__table__.delete().where(CmsRedirection.source == nouvelle))
        if ancienne and ancienne != nouvelle:
            r = (await db.execute(select(CmsRedirection).where(CmsRedirection.source == ancienne))).scalars().first()
            if r is None:
                db.add(CmsRedirection(id=_id(), source=ancienne, cible_type=type_, cible_id=c.id))
            else:
                r.cible_type, r.cible_id = type_, c.id

    def _remplir_seo(c, body) -> None:
        c.seo_titre, c.seo_description = body.seo_titre.strip(), body.seo_description.strip()
        c.seo_mots_cles, c.seo_image = body.seo_mots_cles.strip(), url_sure(body.seo_image)
        c.seo_indexer, c.geo_resume = bool(body.seo_indexer), body.geo_resume.strip()
        c.geo_faq = _faq([f.model_dump() for f in body.geo_faq])

    async def _effacer_redirections(db, type_: str, cible_id: str) -> None:
        await db.execute(CmsRedirection.__table__.delete().where(CmsRedirection.cible_type == type_,
                                                                CmsRedirection.cible_id == cible_id))

    async def _article(db, aid: str) -> CmsArticle:
        a = await db.get(CmsArticle, aid)
        if a is None:
            raise HTTPException(404, "Article introuvable.")
        return a

    def _donnees_article(a: CmsArticle) -> dict:
        return {k: getattr(a, k) for k in ("titre", "slug", "resume", "contenu", "image", "auteur", "tags",
                                           "categorie_ids", "seo_titre", "seo_description", "seo_mots_cles", "seo_image", "seo_indexer", "geo_resume", "geo_faq")}

    async def _remplir_article(db, a: CmsArticle, body: ArticleIn) -> None:
        _liens_du_contenu(body.contenu)
        connues = set((await db.execute(select(CmsCategorieArticle.id))).scalars())
        await _changer_adresse(db, "article", a, await _slug_libre(db, CmsArticle, body.slug, body.titre, a.id))
        a.titre, a.resume, a.contenu = body.titre.strip(), body.resume.strip(), body.contenu
        a.image, a.auteur, a.tags = url_sure(body.image), body.auteur.strip(), body.tags.strip()
        a.categorie_ids = [i for i in dict.fromkeys(body.categorie_ids) if i in connues]
        _remplir_seo(a, body)

    @api.get("/admin/marketplace/cms/articles")
    async def cms_articles(q: str = Query("", max_length=120), statut: str = Query("", max_length=20),
                           categorie: str = Query("", max_length=36), page: int = 1, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        req = select(CmsArticle)
        if statut in STATUTS_CONTENU:
            req = req.where(CmsArticle.statut == statut)
        terme = q.strip()
        if terme:
            req = req.where(or_(CmsArticle.titre.contains(terme), CmsArticle.tags.contains(terme)))
        rows = (await db.execute(req.order_by(CmsArticle.maj_le.desc()))).scalars().all()
        if categorie:
            rows = [a for a in rows if categorie in (a.categorie_ids or [])]
        page = max(1, min(page, 1000))
        return {"items": [article_json(a, complet=False) for a in rows[(page - 1) * 50: page * 50]],
                "total": len(rows), "page": page, "par_page": 50}

    @api.get("/admin/marketplace/cms/articles/{aid}")
    async def cms_article(aid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        a = await _article(db, aid)
        return {**article_json(a), "versions": await _versions(db, "article", aid)}

    @api.post("/admin/marketplace/cms/articles")
    async def cms_article_creer(body: ArticleIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        a = CmsArticle(id=_id(), statut="brouillon", maj_par=u.id)
        await _remplir_article(db, a, body)
        db.add(a)
        await _versionner(db, "article", a.id, _donnees_article(a), u.id, "Création")
        await journaliser(db, u.id, "cms.article.cree", a.id, a.titre)
        await db.commit()
        return article_json(a)

    @api.put("/admin/marketplace/cms/articles/{aid}")
    async def cms_article_modifier(aid: str, body: ArticleIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        a = await _article(db, aid)
        await _remplir_article(db, a, body)
        a.maj_le, a.maj_par = utcnow(), u.id
        await _versionner(db, "article", a.id, _donnees_article(a), u.id, "Enregistrement")
        await journaliser(db, u.id, "cms.article.modifie", a.id, a.titre)
        await db.commit()
        return article_json(a)

    @api.post("/admin/marketplace/cms/articles/{aid}/statut")
    async def cms_article_statut(aid: str, body: StatutIn, db: AsyncSession = Depends(get_db)):
        """publie (date de publication posée la première fois), brouillon (retiré du blog), archive."""
        u = await exiger_admin_mp(db)
        if body.statut not in STATUTS_CONTENU:
            raise HTTPException(422, "Statut inconnu.")
        a = await _article(db, aid)
        if body.statut == "publie":
            if len(re.sub(r"\s+", "", a.contenu or "")) < 30:
                raise HTTPException(422, "Article trop court pour être publié (30 caractères au moins).")
            a.publie_le = a.publie_le or utcnow()
        if a.statut != body.statut:
            await journaliser(db, u.id, f"cms.article.{body.statut}", a.id, a.titre)
        a.statut, a.maj_le, a.maj_par = body.statut, utcnow(), u.id
        await db.commit()
        return article_json(a)

    @api.post("/admin/marketplace/cms/articles/{aid}/versions/{vid}/restaurer")
    async def cms_article_restaurer(aid: str, vid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        a = await _article(db, aid)
        v = await db.get(CmsVersion, vid)
        if v is None or v.type != "article" or v.cible_id != aid:
            raise HTTPException(404, "Version introuvable.")
        d = {**_donnees_article(a), **{k: x for k, x in (v.donnees or {}).items() if x is not None}}
        d["categorie_ids"], d["geo_faq"] = d.get("categorie_ids") or [], _faq(d.get("geo_faq"))
        await _remplir_article(db, a, ArticleIn(**{k: d[k] if d[k] is not None else "" for k in ArticleIn.model_fields if k in d}))
        a.maj_le, a.maj_par = utcnow(), u.id
        await _versionner(db, "article", a.id, _donnees_article(a), u.id, f"Restauration de la version {v.numero}")
        await journaliser(db, u.id, "cms.article.restaure", a.id, f"{a.titre} · version {v.numero}")
        await db.commit()
        return {**article_json(a), "versions": await _versions(db, "article", aid)}

    @api.delete("/admin/marketplace/cms/articles/{aid}")
    async def cms_article_supprimer(aid: str, db: AsyncSession = Depends(get_db)):
        """Suppression définitive, seulement hors ligne (brouillon ou archivé) : un article publié se dépublie d'abord."""
        u = await exiger_admin_mp(db)
        a = await _article(db, aid)
        if a.statut == "publie":
            raise HTTPException(409, "Article en ligne : repassez-le en brouillon ou archivez-le avant de le supprimer.")
        for v in (await db.execute(select(CmsVersion).where(CmsVersion.type == "article", CmsVersion.cible_id == aid))).scalars():
            await db.delete(v)
        await _effacer_redirections(db, "article", a.id)
        await journaliser(db, u.id, "cms.article.supprime", a.id, a.titre)
        await db.delete(a)
        await db.commit()
        return {"ok": True}

    # ══════════ Pages ══════════
    async def _page(db, pid: str) -> CmsPage:
        p = await db.get(CmsPage, pid)
        if p is None:
            raise HTTPException(404, "Page introuvable.")
        return p

    def _donnees_page(p: CmsPage) -> dict:
        return {k: getattr(p, k) for k in ("titre", "slug", "contenu", "seo_titre", "seo_description", "seo_mots_cles", "seo_image", "seo_indexer", "geo_resume", "geo_faq")}

    async def _remplir_page(db, p: CmsPage, body: PageIn) -> None:
        if p.systeme:
            if body.slug and normaliser_adresse(body.slug) != p.slug:
                raise HTTPException(409, "Page système : son adresse ne peut pas changer.")
            if not p.editable and body.contenu.strip():
                raise HTTPException(409, "Page système fonctionnelle : seuls le titre et le référencement se modifient.")
        else:
            slug = await _slug_libre(db, CmsPage, body.slug, body.titre, p.id)
            if slug in SLUGS_SYSTEME:
                raise HTTPException(409, f"L'adresse « {slug} » est réservée à une page système.")
            await _changer_adresse(db, "page", p, slug)
        _liens_du_contenu(body.contenu)
        p.titre = body.titre.strip()
        _remplir_seo(p, body)
        if p.editable:
            p.contenu = body.contenu

    @api.get("/admin/marketplace/cms/pages")
    async def cms_pages(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        await assurer_pages_systeme(db)
        rows = (await db.execute(select(CmsPage).order_by(CmsPage.systeme.desc(), CmsPage.titre))).scalars().all()
        return {"items": [page_json(p, complet=False) for p in rows]}

    @api.get("/admin/marketplace/cms/pages/{pid}")
    async def cms_page(pid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        p = await _page(db, pid)
        return {**page_json(p), "versions": await _versions(db, "page", pid)}

    @api.post("/admin/marketplace/cms/pages")
    async def cms_page_creer(body: PageIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = CmsPage(id=_id(), statut="brouillon", systeme=False, editable=True, maj_par=u.id)
        await _remplir_page(db, p, body)
        db.add(p)
        await _versionner(db, "page", p.id, _donnees_page(p), u.id, "Création")
        await journaliser(db, u.id, "cms.page.creee", p.id, p.titre)
        await db.commit()
        return page_json(p)

    @api.put("/admin/marketplace/cms/pages/{pid}")
    async def cms_page_modifier(pid: str, body: PageIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _page(db, pid)
        await _remplir_page(db, p, body)
        p.maj_le, p.maj_par = utcnow(), u.id
        await _versionner(db, "page", p.id, _donnees_page(p), u.id, "Enregistrement")
        await journaliser(db, u.id, "cms.page.modifiee", p.id, p.titre)
        await db.commit()
        return page_json(p)

    @api.post("/admin/marketplace/cms/pages/{pid}/statut")
    async def cms_page_statut(pid: str, body: StatutIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        if body.statut not in STATUTS_CONTENU:
            raise HTTPException(422, "Statut inconnu.")
        p = await _page(db, pid)
        if p.systeme and body.statut != "publie":
            raise HTTPException(409, "Une page système reste toujours en ligne.")
        if body.statut == "publie":
            p.publie_le = p.publie_le or utcnow()
        if p.statut != body.statut:
            await journaliser(db, u.id, f"cms.page.{body.statut}", p.id, p.titre)
        p.statut, p.maj_le, p.maj_par = body.statut, utcnow(), u.id
        await db.commit()
        return page_json(p)

    @api.post("/admin/marketplace/cms/pages/{pid}/versions/{vid}/restaurer")
    async def cms_page_restaurer(pid: str, vid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _page(db, pid)
        v = await db.get(CmsVersion, vid)
        if v is None or v.type != "page" or v.cible_id != pid:
            raise HTTPException(404, "Version introuvable.")
        d = {**_donnees_page(p), **{k: x for k, x in (v.donnees or {}).items() if x is not None}}
        d["geo_faq"] = _faq(d.get("geo_faq"))
        await _remplir_page(db, p, PageIn(**{k: d[k] if d[k] is not None else "" for k in PageIn.model_fields if k in d}))
        p.maj_le, p.maj_par = utcnow(), u.id
        await _versionner(db, "page", p.id, _donnees_page(p), u.id, f"Restauration de la version {v.numero}")
        await journaliser(db, u.id, "cms.page.restauree", p.id, f"{p.titre} · version {v.numero}")
        await db.commit()
        return {**page_json(p), "versions": await _versions(db, "page", pid)}

    @api.delete("/admin/marketplace/cms/pages/{pid}")
    async def cms_page_supprimer(pid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _page(db, pid)
        if p.systeme:
            raise HTTPException(409, "Une page système ne se supprime pas.")
        if p.statut == "publie":
            raise HTTPException(409, "Page en ligne : repassez-la en brouillon ou archivez-la avant de la supprimer.")
        for v in (await db.execute(select(CmsVersion).where(CmsVersion.type == "page", CmsVersion.cible_id == pid))).scalars():
            await db.delete(v)
        await _effacer_redirections(db, "page", p.id)
        await journaliser(db, u.id, "cms.page.supprimee", p.id, p.titre)
        await db.delete(p)
        await db.commit()
        return {"ok": True}

    # ══════════ Attributs réutilisables ══════════
    def _attribut_json(a: MarketplaceAttribut) -> dict:
        return {"id": a.id, "slug": a.slug, "nom": a.nom, "valeurs": a.valeurs or [], "ordre": a.ordre}

    async def _slug_attribut(db, nom: str, aid: Optional[str] = None) -> str:
        slug = slugifier(nom)[:100]
        if not slug:
            raise HTTPException(422, "Nom invalide.")
        doublon = (await db.execute(select(MarketplaceAttribut).where(MarketplaceAttribut.slug == slug))).scalars().first()
        if doublon and doublon.id != aid:
            raise HTTPException(409, f"L'attribut « {doublon.nom} » existe déjà.")
        return slug

    @api.get("/admin/marketplace/cms/attributs")
    async def cms_attributs(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        rows = (await db.execute(select(MarketplaceAttribut).order_by(MarketplaceAttribut.ordre, MarketplaceAttribut.nom))).scalars().all()
        return {"items": [_attribut_json(a) for a in rows]}

    @api.post("/admin/marketplace/cms/attributs")
    async def cms_attribut_creer(body: AttributIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        a = MarketplaceAttribut(id=_id(), slug=await _slug_attribut(db, body.nom), nom=body.nom.strip(),
                                valeurs=_valeurs(body.valeurs), ordre=body.ordre)
        db.add(a)
        await journaliser(db, u.id, "cms.attribut.cree", a.id, a.nom)
        await db.commit()
        return _attribut_json(a)

    @api.put("/admin/marketplace/cms/attributs/{aid}")
    async def cms_attribut_modifier(aid: str, body: AttributIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        a = await db.get(MarketplaceAttribut, aid)
        if a is None:
            raise HTTPException(404, "Attribut introuvable.")
        a.slug, a.nom = await _slug_attribut(db, body.nom, aid), body.nom.strip()
        a.valeurs, a.ordre, a.maj_le = _valeurs(body.valeurs), body.ordre, utcnow()
        await journaliser(db, u.id, "cms.attribut.modifie", a.id, a.nom)
        await db.commit()
        return _attribut_json(a)

    @api.delete("/admin/marketplace/cms/attributs/{aid}")
    async def cms_attribut_supprimer(aid: str, db: AsyncSession = Depends(get_db)):
        """Retire l'attribut de la liste proposée ; les fiches et variantes qui l'utilisent gardent leurs valeurs."""
        u = await exiger_admin_mp(db)
        a = await db.get(MarketplaceAttribut, aid)
        if a is None:
            raise HTTPException(404, "Attribut introuvable.")
        await journaliser(db, u.id, "cms.attribut.supprime", a.id, a.nom)
        await db.delete(a)
        await db.commit()
        return {"ok": True}

    # ══════════ Catalogue : fiches produits et services ══════════
    async def _produit(db, pid: str):
        p = await db.get(VendorProduct, pid)
        if p is None:
            raise HTTPException(404, "Fiche introuvable.")
        return p

    def _fiche_json(p, cms: Optional[MarketplaceFicheCms], vendeur_email: str = "") -> dict:
        return {"id": p.id, "titre": p.titre, "description": p.description, "prix": p.prix, "stock": p.stock,
                "sku": p.sku or "", "categorie": p.categorie, "categorie_id": p.categorie_id, "images": p.images or [],
                "statut": p.statut, "type": p.type_offre or "produit", "boutique_id": p.boutique_id,
                "vendeur_id": p.user_id, "vendeur_email": vendeur_email, "vendeur": p.vendeur, "motif_refus": p.motif_refus or "",
                "maj_le": _iso(p.maj_le), "publie_le": _iso(p.publie_le), "service": p.service,
                "mis_en_avant": bool(cms and cms.mis_en_avant), "prix_barre": cms.prix_barre if cms else None,
                "attributs": (cms.attributs if cms else None) or []}

    @api.get("/admin/marketplace/cms/catalogue")
    async def cms_catalogue(q: str = Query("", max_length=120), type: str = Query("", max_length=20),
                            statut: str = Query("", max_length=20), vendeur_id: str = Query("", max_length=36),
                            page: int = 1, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        P = VendorProduct
        req = select(P, User.email).join(User, User.id == P.user_id)
        if type == "service":
            req = req.where(P.type_offre == "service")
        elif type == "produit":
            req = req.where(or_(P.type_offre.is_(None), P.type_offre == "produit"))
        if statut:
            req = req.where(P.statut == statut)
        if vendeur_id:
            req = req.where(P.user_id == vendeur_id)
        terme = q.strip()
        if terme:
            req = req.where(or_(P.titre.contains(terme), P.sku.contains(terme), User.email.contains(terme.lower())))
        total = (await db.execute(select(func.count()).select_from(req.subquery()))).scalar_one()
        page = max(1, min(page, 1000))
        rows = (await db.execute(req.order_by(P.maj_le.desc()).offset((page - 1) * 50).limit(50))).all()
        ids = [p.id for p, _ in rows]
        cms = {f.produit_id: f for f in (await db.execute(select(MarketplaceFicheCms).where(MarketplaceFicheCms.produit_id.in_(ids)))).scalars()} if ids else {}
        nb_var = dict((await db.execute(select(MarketplaceVariante.produit_id, func.count()).where(MarketplaceVariante.produit_id.in_(ids))
                                        .group_by(MarketplaceVariante.produit_id))).all()) if ids else {}
        return {"items": [{**_fiche_json(p, cms.get(p.id), email), "variantes": int(nb_var.get(p.id, 0))} for p, email in rows],
                "total": total, "page": page, "par_page": 50}

    async def _detail(db, p) -> dict:
        cms = await db.get(MarketplaceFicheCms, p.id)
        vendeur = await db.get(User, p.user_id)
        variantes = (await db.execute(select(MarketplaceVariante).where(MarketplaceVariante.produit_id == p.id)
                                      .order_by(MarketplaceVariante.ordre, MarketplaceVariante.cree_le))).scalars().all()
        cats = (await db.execute(select(MarketplaceCategorie).where(MarketplaceCategorie.actif.is_(True))
                                 .order_by(MarketplaceCategorie.ordre, MarketplaceCategorie.nom))).scalars().all()
        attributs = (await db.execute(select(MarketplaceAttribut).order_by(MarketplaceAttribut.ordre, MarketplaceAttribut.nom))).scalars().all()
        return {**_fiche_json(p, cms, vendeur.email if vendeur else ""),
                "variantes": [variante_json(v) for v in variantes],
                "categories": [{"id": c.id, "nom": c.nom, "type": c.type} for c in cats],
                "attributs_disponibles": [_attribut_json(a) for a in attributs]}

    @api.get("/admin/marketplace/cms/catalogue/{pid}")
    async def cms_fiche(pid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        return await _detail(db, await _produit(db, pid))

    @api.put("/admin/marketplace/cms/catalogue/{pid}")
    async def cms_fiche_modifier(pid: str, body: FicheIn, db: AsyncSession = Depends(get_db)):
        """Corrige une fiche de vendeur (contenu, prix, stock, catégorie, images) et ses attributs. Le statut ne change
        pas : publication et refus passent par la modération. Le vendeur voit la fiche modifiée dans son espace."""
        u = await exiger_admin_mp(db)
        p = await _produit(db, pid)
        prix = _prix(body.prix)
        if prix is None or float(prix) <= 0:
            raise HTTPException(422, "Le prix doit être supérieur à 0.")
        if body.categorie_id:
            c = await db.get(MarketplaceCategorie, body.categorie_id)
            if c is None:
                raise HTTPException(422, "Catégorie inconnue.")
            p.categorie_id, p.categorie = c.id, c.nom
        images = [url_sure(i) for i in body.images if (i or "").strip()]
        avant = {"titre": p.titre, "description": p.description, "prix": p.prix, "stock": p.stock, "sku": p.sku or "",
                 "images": p.images or []}
        p.titre, p.description, p.prix, p.stock = body.titre.strip(), body.description, prix, body.stock
        p.sku, p.images, p.maj_le = body.sku.strip() or None, images, utcnow()
        cms = await db.get(MarketplaceFicheCms, pid)
        if cms is None:
            cms = MarketplaceFicheCms(produit_id=pid)
            db.add(cms)
        cms.attributs = [{"nom": a.nom.strip(), "valeurs": _valeurs(a.valeurs), "visible": a.visible, "variation": a.variation}
                         for a in body.attributs if a.nom.strip()]
        cms.mis_en_avant, cms.prix_barre, cms.maj_le, cms.maj_par = body.mis_en_avant, _prix(body.prix_barre), utcnow(), u.id
        modifies = [k for k in avant if avant[k] != {"titre": p.titre, "description": p.description, "prix": p.prix,
                                                      "stock": p.stock, "sku": p.sku or "", "images": p.images}[k]]
        await journaliser(db, u.id, "cms.fiche.modifiee", p.user_id, f"{p.titre} : {', '.join(modifies) or 'attributs'}")
        await db.commit()
        return await _detail(db, p)

    async def _valider_variante(db, p, body: VarianteIn) -> dict:
        attributs = {k.strip()[:80]: (v or "").strip()[:80] for k, v in body.attributs.items() if k.strip() and (v or "").strip()}
        if not attributs and not body.nom.strip():
            raise HTTPException(422, "Donnez un nom à la variante ou au moins une valeur d'attribut.")
        url_sure(body.image)
        return attributs

    def _remplir_variante(v: MarketplaceVariante, body: VarianteIn, attributs: dict) -> None:
        v.nom = body.nom.strip() or " / ".join(attributs.values())
        v.attributs, v.sku, v.prix, v.prix_barre = attributs, body.sku.strip(), _prix(body.prix), _prix(body.prix_barre)
        v.stock, v.image, v.actif, v.ordre, v.maj_le = body.stock, body.image.strip(), body.actif, body.ordre, utcnow()

    @api.post("/admin/marketplace/cms/catalogue/{pid}/variantes")
    async def cms_variante_creer(pid: str, body: VarianteIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _produit(db, pid)
        attributs = await _valider_variante(db, p, body)
        if (await db.execute(select(func.count()).select_from(MarketplaceVariante).where(MarketplaceVariante.produit_id == pid))).scalar_one() >= 100:
            raise HTTPException(409, "100 variantes maximum par fiche.")
        v = MarketplaceVariante(id=_id(), produit_id=pid)
        _remplir_variante(v, body, attributs)
        db.add(v)
        await journaliser(db, u.id, "cms.variante.creee", p.user_id, f"{p.titre} · {v.nom}")
        await db.commit()
        return await _detail(db, p)

    async def _variante(db, pid: str, vid: str) -> MarketplaceVariante:
        v = await db.get(MarketplaceVariante, vid)
        if v is None or v.produit_id != pid:
            raise HTTPException(404, "Variante introuvable.")
        return v

    @api.put("/admin/marketplace/cms/catalogue/{pid}/variantes/{vid}")
    async def cms_variante_modifier(pid: str, vid: str, body: VarianteIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _produit(db, pid)
        v = await _variante(db, pid, vid)
        _remplir_variante(v, body, await _valider_variante(db, p, body))
        await journaliser(db, u.id, "cms.variante.modifiee", p.user_id, f"{p.titre} · {v.nom}")
        await db.commit()
        return await _detail(db, p)

    @api.delete("/admin/marketplace/cms/catalogue/{pid}/variantes/{vid}")
    async def cms_variante_supprimer(pid: str, vid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        p = await _produit(db, pid)
        v = await _variante(db, pid, vid)
        await journaliser(db, u.id, "cms.variante.supprimee", p.user_id, f"{p.titre} · {v.nom}")
        await db.delete(v)
        await db.commit()
        return await _detail(db, p)

    # ══════════ Référencement SEO / GEO proposé par l'IA ══════════
    SYSTEME_SEO = (
        "Tu es l'expert SEO et GEO (référencement dans les moteurs de recherche ET dans les réponses des assistants "
        "IA : ChatGPT, Perplexity, Gemini, Google AI Overviews) de Zayado Marketplace, place de marché française "
        "de produits et de services. On te donne une page ou un article du site. Propose ses champs de référencement, "
        "en français, à partir de CE contenu uniquement : n'invente aucun chiffre, prix, date, garantie, nom ni "
        "promesse absent du texte.\n"
        "Règles : seo_titre ≤ 60 caractères, mot-clé principal au début, sans le nom du site ; seo_description entre "
        "120 et 155 caractères, concrète, qui donne envie de cliquer ; seo_mots_cles = 4 à 8 expressions recherchées, "
        "séparées par des virgules ; geo_resume = 2 à 4 phrases (40 à 90 mots) qui répondent directement à la "
        "question principale du lecteur, factuelles, autonomes et citables telles quelles par une IA ; geo_faq = 3 à "
        "5 questions que les internautes posent réellement, avec des réponses de 1 à 3 phrases tirées du contenu.\n"
        "Texte brut uniquement (ni HTML, ni Markdown). Réponds UNIQUEMENT en JSON : "
        '{"seo_titre":"…","seo_description":"…","seo_mots_cles":"…","geo_resume":"…",'
        '"geo_faq":[{"question":"…","reponse":"…"}]}'
    )

    def _texte_brut(t: str, n: int) -> str:
        t = re.sub(r"<[^>]+>", " ", str(t or ""))
        t = re.sub(r"[*#`>]+", "", t)
        return re.sub(r"\s+", " ", t).strip()[:n]

    def _json_llm(raw: str) -> dict:
        txt = re.sub(r"^```(?:json)?|```$", "", (raw or "").strip(), flags=re.M).strip()
        debut, fin = txt.find("{"), txt.rfind("}")
        if debut < 0 or fin <= debut:
            raise ValueError("réponse sans JSON")
        return json.loads(txt[debut:fin + 1])

    @api.post("/admin/marketplace/cms/ia/seo")
    async def cms_ia_seo(body: SeoIaIn, db: AsyncSession = Depends(get_db)):
        """Propose titre, description, mots-clés, résumé GEO et FAQ à partir du contenu (rien n'est enregistré)."""
        u = await exiger_admin_mp(db)
        contenu = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", body.contenu or "")      # images sans intérêt pour le modèle
        if len(re.sub(r"\s+", "", contenu + body.resume)) < 80:
            raise HTTPException(422, "Rédigez d'abord le contenu (80 caractères au moins) : l'IA s'appuie dessus.")
        client = client_ia(SYSTEME_SEO)
        if client is None:
            raise HTTPException(503, "IA non configurée : renseignez la clé MAMMOTH_API_KEY sur le serveur.")
        from llm_mammouth import UserMessage
        quoi = "ARTICLE DE BLOG" if body.type == "article" else "PAGE"
        demande = (f"TYPE : {quoi}\nADRESSE : /{normaliser_adresse(body.adresse)}\nTITRE : {body.titre.strip()}\n"
                   + (f"RÉSUMÉ : {body.resume.strip()[:1500]}\n" if body.resume.strip() else "")
                   + f"CONTENU :\n{contenu[:12000]}")
        try:
            p = _json_llm(str(await asyncio.wait_for(client.send_message(UserMessage(text=demande)), timeout=60)))
        except Exception as e:  # noqa: BLE001
            log.warning("Référencement IA échoué : %s", e)
            raise HTTPException(502, "L'IA n'a pas pu proposer le référencement, réessayez dans un instant.")
        faq = _faq([{"question": _texte_brut(x.get("question"), 300), "reponse": _texte_brut(x.get("reponse"), 2000)}
                    for x in (p.get("geo_faq") or []) if isinstance(x, dict)])
        await journaliser(db, u.id, "cms.ia.seo", None, body.titre[:120])
        await db.commit()
        return {"seo_titre": _texte_brut(p.get("seo_titre"), 70), "seo_description": _texte_brut(p.get("seo_description"), 300),
                "seo_mots_cles": _texte_brut(p.get("seo_mots_cles"), 255), "geo_resume": _texte_brut(p.get("geo_resume"), 2000),
                "geo_faq": faq}

    # ══════════ Lecture publique (vitrine) ══════════
    def _visible(b: CmsBanniere, maintenant) -> bool:
        def utc(d):
            return d if d is None or d.tzinfo else d.replace(tzinfo=maintenant.tzinfo)
        return (b.debut is None or utc(b.debut) <= maintenant) and (b.fin is None or utc(b.fin) > maintenant)

    @api.get("/cms/bannieres")
    async def public_bannieres(emplacement: str = Query("", max_length=30), db: AsyncSession = Depends(get_db)):
        req = select(CmsBanniere).where(CmsBanniere.statut == "publie")
        if emplacement:
            req = req.where(CmsBanniere.emplacement == emplacement)
        maintenant = utcnow()
        rows = (await db.execute(req.order_by(CmsBanniere.emplacement, CmsBanniere.ordre))).scalars().all()
        return {"items": [banniere_json(b) for b in rows if _visible(b, maintenant)]}

    @api.get("/cms/categories-articles")
    async def public_categories(db: AsyncSession = Depends(get_db)):
        cats = (await db.execute(select(CmsCategorieArticle).order_by(CmsCategorieArticle.ordre, CmsCategorieArticle.nom))).scalars().all()
        return {"items": [categorie_json(c) for c in cats]}

    @api.get("/cms/articles")
    async def public_articles(categorie: str = Query("", max_length=140), tag: str = Query("", max_length=60),
                              page: int = 1, db: AsyncSession = Depends(get_db)):
        rows = (await db.execute(select(CmsArticle).where(CmsArticle.statut == "publie")
                                 .order_by(CmsArticle.publie_le.desc()))).scalars().all()
        if categorie:
            c = (await db.execute(select(CmsCategorieArticle).where(CmsCategorieArticle.slug == categorie))).scalars().first()
            rows = [a for a in rows if c and c.id in (a.categorie_ids or [])]
        if tag:
            rows = [a for a in rows if tag.lower() in [t.strip().lower() for t in (a.tags or "").split(",")]]
        page = max(1, min(page, 1000))
        return {"items": [article_json(a, complet=False) for a in rows[(page - 1) * 12: page * 12]],
                "total": len(rows), "page": page, "par_page": 12}

    @api.get("/cms/articles/{slug}")
    async def public_article(slug: str, db: AsyncSession = Depends(get_db)):
        a = (await db.execute(select(CmsArticle).where(CmsArticle.slug == slug, CmsArticle.statut == "publie"))).scalars().first()
        if a is None:
            raise HTTPException(404, "Article introuvable.")
        cats = (await db.execute(select(CmsCategorieArticle).where(CmsCategorieArticle.id.in_(a.categorie_ids or [])))).scalars().all() if a.categorie_ids else []
        return {**article_json(a), "categories": [categorie_json(c) for c in cats]}

    @api.get("/cms/adresse")
    async def public_adresse(chemin: str = Query("", max_length=300), db: AsyncSession = Depends(get_db)):
        """Résout une adresse de la vitrine « /{chemin} » : page ou article publié, ou redirection d'une ancienne adresse."""
        adresse = normaliser_adresse(chemin)
        if not adresse:
            raise HTTPException(404, "Adresse introuvable.")
        exacte = adresse == chemin.strip("/")            # « /Aide » ou « /aide/ » → redirection vers « /aide »
        await assurer_pages_systeme(db)
        p = (await db.execute(select(CmsPage).where(CmsPage.slug == adresse, CmsPage.statut == "publie"))).scalars().first()
        if p is not None:
            return {"type": "page", **page_json(p)} if exacte else {"redirection": f"/{adresse}"}
        a = (await db.execute(select(CmsArticle).where(CmsArticle.slug == adresse, CmsArticle.statut == "publie"))).scalars().first()
        if a is not None:
            if not exacte:
                return {"redirection": f"/{adresse}"}
            cats = (await db.execute(select(CmsCategorieArticle).where(CmsCategorieArticle.id.in_(a.categorie_ids or [])))).scalars().all() if a.categorie_ids else []
            return {"type": "article", **article_json(a), "categories": [categorie_json(c) for c in cats]}
        r = (await db.execute(select(CmsRedirection).where(CmsRedirection.source == adresse))).scalars().first()
        if r is not None:
            modele = CmsPage if r.cible_type == "page" else CmsArticle
            cible = await db.get(modele, r.cible_id)
            if cible is not None and cible.statut == "publie" and cible.slug != adresse:
                return {"redirection": f"/{cible.slug}"}
        raise HTTPException(404, "Adresse introuvable.")

    @api.get("/cms/plan-du-site")
    async def public_plan_du_site(db: AsyncSession = Depends(get_db)):
        """Pages et articles publiés et indexables (sitemap.xml de la vitrine) ; pages fonctionnelles et 404 exclues."""
        out = []
        for p in (await db.execute(select(CmsPage).where(CmsPage.statut == "publie"))).scalars():
            if p.seo_indexer is not False and p.editable and p.slug != "404" and (not p.systeme or (p.contenu or "").strip()):
                out.append({"adresse": f"/{p.slug}", "type": "page", "maj_le": _iso(p.maj_le)})
        for a in (await db.execute(select(CmsArticle).where(CmsArticle.statut == "publie"))).scalars():
            if a.seo_indexer is not False:
                out.append({"adresse": f"/{a.slug}", "type": "article", "maj_le": _iso(a.maj_le)})
        return {"items": out}

    @api.get("/cms/recherche")
    async def public_recherche(q: str = Query("", max_length=120), limite: int = Query(8, ge=1, le=30),
                               db: AsyncSession = Depends(get_db)):
        """Recherche globale de la vitrine dans les contenus publiés (pages de services et d'information, articles)."""
        if len(q.strip()) < 2:
            return {"q": q, "pages": [], "articles": [], "total": 0}
        await assurer_pages_systeme(db)
        pages = (await db.execute(select(CmsPage).where(CmsPage.statut == "publie"))).scalars().all()
        articles = (await db.execute(select(CmsArticle).where(CmsArticle.statut == "publie"))).scalars().all()
        return {"q": q, **chercher_contenus(q, pages, articles, limite)}

    @api.get("/cms/pages/{slug}")
    async def public_page(slug: str, db: AsyncSession = Depends(get_db)):
        await assurer_pages_systeme(db)
        p = (await db.execute(select(CmsPage).where(CmsPage.slug == slug, CmsPage.statut == "publie"))).scalars().first()
        if p is None:
            raise HTTPException(404, "Page introuvable.")
        return page_json(p)

    @api.get("/cms/produits/{pid}/options")
    async def public_options(pid: str, db: AsyncSession = Depends(get_db)):
        """Attributs visibles, variantes actives, mise en avant et prix barré d'une fiche en ligne."""
        p = await db.get(VendorProduct, pid)
        if p is None or p.statut != "publie":
            raise HTTPException(404, "Fiche introuvable.")
        cms = await db.get(MarketplaceFicheCms, pid)
        variantes = (await db.execute(select(MarketplaceVariante).where(MarketplaceVariante.produit_id == pid,
                                                                        MarketplaceVariante.actif.is_(True))
                                      .order_by(MarketplaceVariante.ordre))).scalars().all()
        return {"attributs": [a for a in ((cms.attributs if cms else None) or []) if a.get("visible", True)],
                "variantes": [variante_json(v) for v in variantes],
                "mis_en_avant": bool(cms and cms.mis_en_avant), "prix_barre": cms.prix_barre if cms else None}
