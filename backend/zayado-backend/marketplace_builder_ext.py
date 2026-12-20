"""Page Builder visuel de la Marketplace (2026-12-08) — module indépendant de la rubrique Pages.

Séparation stricte des responsabilités :
  • Pages (marketplace_cms_ext, table `cms_pages`) : titre, adresse, type, statut administratif, contenu, SEO, GEO,
    métadonnées. Ce module ne les ÉCRIT JAMAIS : il les lit seulement (titre, adresse, contenu à afficher).
  • Page Builder (ce module) : sections, colonnes, widgets, styles, responsive, templates et versions VISUELLES.
Les deux partagent le même identifiant réel de page (`cms_pages.id`) ; chacun garde ses données et sa sauvegarde.

Stockage : documents JSON versionnés, sur deux tables seulement (pas de table par widget ni par section) :
  • `builder_documents` : un document par clé — `page:{id cms_pages}`, `vitrine:{accueil|boutique|produit|blog|article|
    boutiques}` (pages de la vitrine qui ne sont pas des pages du CMS), `site` (logo, en-tête, pied de page),
    `template:{id}` (configuration personnalisée d'un template ; l'original reste dans le code, intact),
    `modele:{uuid}` (élément enregistré comme modèle). Brouillon et version publiée sont deux JSON distincts :
    un brouillon n'est JAMAIS servi par les routes publiques.
  • `builder_versions` : historique (sauvegardes, sauvegardes automatiques espacées, publications, restaurations).
    Chaque publication crée une version qui n'est jamais supprimée ; seules les anciennes sauvegardes sont élaguées.
Pourquoi la base et pas des fichiers : en production (Hostinger, compose.prod.yml) le backend n'a aucun volume de
fichiers persistant ; un fichier JSON serait perdu au redéploiement. Les JSON vivent donc dans deux colonnes JSON.

Statuts d'un document : brouillon (jamais publié) · modification (publié, brouillon différent en cours) · publie ·
archive (la vitrine revient à son rendu d'origine). Conflits : chaque document porte une `revision` ; un
enregistrement fondé sur une révision dépassée est refusé (409) sauf `forcer`. Un verrou doux (`verrou_par`,
rafraîchi toutes les minutes par l'éditeur) signale qu'un autre administrateur édite la même page.

Sécurité (côté serveur, jamais seulement dans le navigateur) : ADMIN Marketplace exigé et journalisé pour toute
écriture ; JSON validé (types de nœuds connus, imbrication Section › Colonne › Widget, tailles bornées) ; adresses
limitées à http(s), « / », « # », mailto: et tel: ; HTML personnalisé assaini (liste blanche de balises et
d'attributs, aucun script, aucun gestionnaire on*, aucune iframe) ; CSS personnalisé assaini (ni @import, ni
expression(), ni javascript:, ni « < ») ; classes et identifiants CSS filtrés ; animations prises dans une liste.
Composants métier (panier, paiement, favoris, comparateur, suivi, boutique vendeur, contenu géré par Pages) :
widgets SYSTÈME, présents une fois et une seule sur les pages qui en dépendent — impossible de les retirer.

API d'administration : /api/admin/marketplace/builder/* (ADMIN Marketplace).
Lecture publique (vitrine, version PUBLIÉE seulement) : /api/cms/builder/rendu, /api/cms/builder/site,
/api/cms/builder/selections.
"""

import html
import json
import logging
import re
import uuid
from datetime import datetime, timedelta
from html.parser import HTMLParser
from typing import Any, Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, Integer, String, column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import admin_marketplace, journaliser
from marketplace_cms_ext import CmsPage, MarketplaceFicheCms, assurer_pages_systeme

log = logging.getLogger("zayado.marketplace.builder")

SCHEMA = 1
STATUTS = ("brouillon", "modification", "publie", "archive")
# Pages de la vitrine qui ne sont pas des pages du CMS (routes Next.js) : construites dans le Builder autour de leur
# module métier, qui reste celui du code (liste, fiche produit, blog…).
VITRINE = {
    # 2026-12-19 : la vitrine présente Zayado dans sa globalité. L'accueil « / » a son propre document (zayado) ;
    # l'ancien accueil, celui de la Marketplace, est servi sur /marketplace et GARDE sa clé « accueil » : une mise
    # en page déjà publiée pour lui le suit sur /marketplace, sans migration de données.
    "zayado": ("Accueil Zayado", "/"),
    "accueil": ("Accueil de la Marketplace", "/marketplace"),
    "boutique": ("Liste des produits", "/shop"),
    "produit": ("Fiche produit", "/product/…"),
    "blog": ("Blog", "/blog"),
    "article": ("Article du blog", "/{adresse de l'article}"),
    "boutiques": ("Liste des boutiques", "/stores"),
}
VITRINE_MODULE_FACULTATIF = {"accueil", "zayado"}
# Pages système FONCTIONNELLES du CMS : leur module métier est obligatoire et protégé.
MODULE_OBLIGATOIRE_PAGES = {"panier", "commande", "favoris", "comparateur", "suivi-commande", "boutique-vendeur"}
# Pages système À CONTENU : le contenu géré dans Pages s'affiche par le widget « systeme-contenu », obligatoire.

STRUCTURE = {"section", "colonne", "conteneur"}
WIDGETS = {
    # structure et base
    "espaceur", "separateur", "html", "titre", "texte", "image", "video", "bouton", "icone", "galerie", "liste",
    "badge",
    # marketplace
    "banniere", "slider", "categories", "produits", "articles", "marques", "boutiques", "services", "temoignages",
    "compte-a-rebours",
    # commerce
    "offre-speciale", "vente-flash",
    # navigation
    "hero", "menu", "recherche", "fil-ariane", "newsletter", "atouts",
    # vitrine Zayado (2026-12-19) : sections éditoriales de l'accueil, textes et images modifiables
    "zayado-hero", "zayado-cartes", "zayado-etapes", "zayado-chiffres", "zayado-image-texte", "zayado-liste-attente",
    "zayado-bandeau",
    # système (métier, protégés)
    "systeme-module", "systeme-contenu",
}
WIDGETS_SYSTEME = {"systeme-module", "systeme-contenu"}
ANIMATIONS = {"", "aucune", "fondu", "glisser-haut", "glisser-bas", "glisser-gauche", "glisser-droite", "zoom", "rebond"}

NOEUDS_MAX, PROFONDEUR_MAX, TAILLE_MAX = 800, 6, 900_000
TEXTE_MAX, HTML_MAX, LISTE_MAX = 20_000, 60_000, 120
VERSIONS_SAUVEGARDES_GARDEES = 40
AUTO_ESPACEMENT = timedelta(minutes=10)
VERROU_DUREE = timedelta(minutes=2)

_ID = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
_CLASSES = re.compile(r"^[A-Za-z0-9_ -]{0,200}$")
_CSS_ID = re.compile(r"^([A-Za-z][A-Za-z0-9_-]{0,60})?$")
_COULEUR = re.compile(r"^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s%]+\)|hsla?\([0-9.,\s%deg]+\)|transparent|inherit|currentColor|[a-zA-Z]{3,20})?$")
CLES_URL = {"lien", "url", "href", "image", "src", "video", "logo", "image_mobile", "image_fond", "poster", "avatar",
            "logo_marketplace", "favicon"}


def _id() -> str:
    return str(uuid.uuid4())


def _iso(d) -> Optional[str]:
    return d.isoformat() if hasattr(d, "isoformat") else (str(d) if d else None)


# ═══════════════════════════════ Tables ═══════════════════════════════

class BuilderDocument(Base):
    __tablename__ = "builder_documents"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    cle: Mapped[str] = mapped_column(String(80), unique=True, index=True)     # page:{id} | vitrine:{x} | site | template:{x} | modele:{x}
    type: Mapped[str] = mapped_column(String(20), index=True)                 # page | vitrine | site | template | modele
    page_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)   # cms_pages.id (même identifiant)
    template_id: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    nom: Mapped[str] = mapped_column(String(160), default="")
    brouillon: Mapped[dict] = mapped_column(JSON, default=dict)
    publie: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    statut: Mapped[str] = mapped_column(String(20), default="brouillon", index=True)
    revision: Mapped[int] = mapped_column(Integer, default=0)
    verrou_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    verrou_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    publie_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    publie_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class BuilderVersion(Base):
    __tablename__ = "builder_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    document_id: Mapped[str] = mapped_column(String(36), index=True)
    numero: Mapped[int] = mapped_column(Integer, default=1)
    type: Mapped[str] = mapped_column(String(20), default="sauvegarde")     # auto | sauvegarde | publication | restauration
    donnees: Mapped[dict] = mapped_column(JSON, default=dict)
    note: Mapped[str] = mapped_column(String(160), default="")
    auteur_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# Lecture seule (meilleures ventes) : table du module commandes désignée par son nom, sans dépendance de code.
_LIGNES = table("marketplace_lignes", column("produit_id"), column("quantite"), column("payee_le"))


# ═══════════════════════════════ Assainissement ═══════════════════════════════

def url_sure(u: Any, chemin: str = "") -> str:
    """Adresse acceptée : vide, « /chemin », « #ancre », http(s)://, mailto:, tel:. Sinon 422."""
    u = str(u or "").strip()
    if not u:
        return ""
    if (u.startswith("/") and not u.startswith("//")) or u.startswith("#") \
            or re.match(r"^https?://[^\s<>\"']+$", u, re.I) or re.match(r"^(mailto|tel):[^\s<>\"']+$", u, re.I):
        return u
    raise HTTPException(422, f"Adresse refusée ({chemin or 'lien'}) : {u[:80]} — http(s)://, /chemin, #ancre, mailto: ou tel:.")


_CSS_INTERDIT = re.compile(r"(expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding|@import|@charset|"
                           r"@namespace|</?\s*style|<|\\[0-9a-fA-F])", re.I)
_CSS_URL = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.I)


def css_sur(css: Any, chemin: str = "css") -> str:
    """CSS personnalisé : refusé s'il contient de quoi sortir de sa balise <style> ou exécuter du code."""
    css = str(css or "")
    if len(css) > TEXTE_MAX:
        raise HTTPException(422, f"CSS trop long ({chemin}).")
    if _CSS_INTERDIT.search(css):
        raise HTTPException(422, f"CSS refusé ({chemin}) : @import, expression(), javascript:, échappements et « < » sont interdits.")
    for m in _CSS_URL.finditer(css):
        cible = m.group(2).strip()
        if cible and not (re.match(r"^https?://", cible, re.I) or (cible.startswith("/") and not cible.startswith("//"))):
            raise HTTPException(422, f"CSS refusé ({chemin}) : url() limitée à http(s):// et aux chemins du site.")
    return css


_BALISES = {"p", "br", "strong", "b", "em", "i", "u", "s", "span", "div", "section", "article", "h1", "h2", "h3", "h4",
            "h5", "h6", "ul", "ol", "li", "a", "img", "blockquote", "figure", "figcaption", "table", "thead", "tbody",
            "tfoot", "tr", "th", "td", "hr", "small", "sup", "sub", "code", "pre", "mark", "dl", "dt", "dd", "picture",
            "abbr", "address", "time", "header", "footer", "nav", "aside"}
_VIDES = {"br", "hr", "img"}
_SUPPRIMER_CONTENU = {"script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "form",
                      "textarea", "select", "button", "input", "frame", "frameset", "applet", "base", "link", "meta",
                      "title", "head"}
_ATTRIBUTS = {"class", "id", "style", "href", "src", "alt", "title", "target", "rel", "width", "height", "colspan",
              "rowspan", "role", "loading", "datetime", "lang", "dir"}


class _Assainisseur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.ignorer = 0

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag in _SUPPRIMER_CONTENU:
            if tag not in _VIDES and tag not in {"link", "meta", "base", "input", "frame"}:
                self.ignorer += 1
            return
        if self.ignorer or tag not in _BALISES:
            return
        garde = []
        for nom, val in attrs:
            nom = (nom or "").lower()
            val = val or ""
            if nom.startswith("on") or (nom not in _ATTRIBUTS and not nom.startswith(("aria-", "data-"))):
                continue
            if nom in ("href", "src"):
                try:
                    val = url_sure(val, f"html {nom}")
                except HTTPException:
                    continue
            elif nom == "style":
                try:
                    val = css_sur(val, "html style")
                except HTTPException:
                    continue
            elif nom == "target":
                val = "_blank" if val == "_blank" else ""
            elif nom in ("class", "id") and not _CLASSES.match(val):
                continue
            garde.append(f' {nom}="{html.escape(val, quote=True)}"')
        if tag == "a" and any(a.startswith(' target="_blank"') for a in garde) and not any(a.startswith(" rel=") for a in garde):
            garde.append(' rel="noopener noreferrer"')
        self.out.append(f"<{tag}{''.join(garde)}>")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in _SUPPRIMER_CONTENU:
            if tag not in _VIDES and tag not in {"link", "meta", "base", "input", "frame"}:
                self.ignorer = max(0, self.ignorer - 1)
            return
        if self.ignorer or tag not in _BALISES or tag in _VIDES:
            return
        self.out.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.ignorer:
            self.out.append(html.escape(data, quote=False))

    def handle_comment(self, data):
        return


def html_sur(brut: Any) -> str:
    """HTML personnalisé → HTML sûr (liste blanche). Ni script, ni on*, ni iframe, ni javascript:."""
    brut = str(brut or "")
    if len(brut) > HTML_MAX:
        raise HTTPException(422, f"HTML trop long ({HTML_MAX} caractères au plus).")
    p = _Assainisseur()
    p.feed(brut)
    p.close()
    return "".join(p.out)


# ═══════════════════════════════ Validation des documents ═══════════════════════════════

def _valider_valeur(cle: str, v: Any, chemin: str, profondeur: int = 0) -> Any:
    if profondeur > 6:
        raise HTTPException(422, f"Réglages trop imbriqués ({chemin}).")
    if isinstance(v, bool) or v is None or isinstance(v, (int, float)):
        return v
    if isinstance(v, str):
        if cle == "html":
            return html_sur(v)
        if cle in ("css", "css_personnalise"):
            return css_sur(v, chemin)
        if len(v) > TEXTE_MAX:
            raise HTTPException(422, f"Texte trop long ({chemin}).")
        if cle in CLES_URL:
            return url_sure(v, chemin)
        if cle == "classes" and not _CLASSES.match(v):
            raise HTTPException(422, f"Classes CSS refusées ({chemin}) : lettres, chiffres, « - » et « _ » seulement.")
        if cle == "css_id" and not _CSS_ID.match(v):
            raise HTTPException(422, f"Identifiant CSS refusé ({chemin}).")
        if cle == "animation" and v not in ANIMATIONS:
            raise HTTPException(422, f"Animation inconnue ({chemin}).")
        if cle.startswith("couleur") and not _COULEUR.match(v.strip()):
            raise HTTPException(422, f"Couleur refusée ({chemin}).")
        return v
    if isinstance(v, list):
        if len(v) > LISTE_MAX:
            raise HTTPException(422, f"Liste trop longue ({chemin}).")
        return [_valider_valeur(cle, x, f"{chemin}[{i}]", profondeur + 1) for i, x in enumerate(v)]
    if isinstance(v, dict):
        if len(v) > 200:
            raise HTTPException(422, f"Trop de réglages ({chemin}).")
        out = {}
        for k, x in v.items():
            k = str(k)
            if len(k) > 60:
                raise HTTPException(422, f"Nom de réglage trop long ({chemin}).")
            # Valeur responsive { d, t, m } : même règle que la clé parente.
            cle_eff = cle if k in ("d", "t", "m") else k
            out[k] = _valider_valeur(cle_eff, x, f"{chemin}.{k}", profondeur + 1)
        return out
    raise HTTPException(422, f"Valeur non prise en charge ({chemin}).")


ENFANTS_PERMIS = {
    "racine": {"section"},
    "section": {"colonne"},
    "colonne": WIDGETS | {"conteneur"},
    "conteneur": WIDGETS,
}


def _valider_noeud(n: Any, parent: str, profondeur: int, compte: dict, ids: set, systemes: list) -> dict:
    if not isinstance(n, dict):
        raise HTTPException(422, "Élément invalide.")
    if profondeur > PROFONDEUR_MAX:
        raise HTTPException(422, "Structure trop profonde.")
    compte["n"] += 1
    if compte["n"] > NOEUDS_MAX:
        raise HTTPException(422, f"Page trop chargée ({NOEUDS_MAX} éléments au plus).")
    nid, typ = str(n.get("id") or ""), str(n.get("type") or "")
    if not _ID.match(nid):
        raise HTTPException(422, f"Identifiant d'élément invalide : {nid[:40]!r}.")
    if nid in ids:
        raise HTTPException(422, f"Identifiant d'élément en double : {nid}.")
    ids.add(nid)
    if typ not in STRUCTURE | WIDGETS:
        raise HTTPException(422, f"Type d'élément inconnu : {typ[:40]}.")
    if typ not in ENFANTS_PERMIS[parent]:
        raise HTTPException(422, f"« {typ} » ne peut pas être placé dans « {parent} ».")
    reglages = n.get("settings") or {}
    if not isinstance(reglages, dict):
        raise HTTPException(422, f"Réglages invalides ({nid}).")
    out = {"id": nid, "type": typ, "settings": _valider_valeur("settings", reglages, f"{typ}#{nid}")}
    if typ in WIDGETS_SYSTEME:
        systemes.append(typ)
    if typ in STRUCTURE:
        enfants = n.get("children") or []
        if not isinstance(enfants, list):
            raise HTTPException(422, f"Enfants invalides ({nid}).")
        out["children"] = [_valider_noeud(e, typ, profondeur + 1, compte, ids, systemes) for e in enfants]
    return out


def valider_document(doc: Any, exigences: Optional[dict] = None) -> dict:
    """Document visuel → document validé et assaini. exigences = {"systeme-module": 1} : présence exacte exigée."""
    if not isinstance(doc, dict):
        raise HTTPException(422, "Document invalide.")
    if len(json.dumps(doc, ensure_ascii=False)) > TAILLE_MAX:
        raise HTTPException(422, "Document trop volumineux.")
    sections = doc.get("sections") or []
    if not isinstance(sections, list):
        raise HTTPException(422, "Sections invalides.")
    compte, ids, systemes = {"n": 0}, set(), []
    out = {
        "schema": SCHEMA,
        "settings": _valider_valeur("settings", doc.get("settings") or {}, "page"),
        "sections": [_valider_noeud(s, "racine", 1, compte, ids, systemes) for s in sections],
    }
    for typ, nombre in (exigences or {}).items():
        present = systemes.count(typ)
        if present != nombre:
            libelle = "module métier de la page" if typ == "systeme-module" else "contenu géré dans Pages"
            raise HTTPException(409, f"Composant système protégé : le {libelle} doit rester présent "
                                     f"(une fois) — il ne peut être ni supprimé ni dupliqué.")
    for typ in WIDGETS_SYSTEME:
        if systemes.count(typ) > 1:
            raise HTTPException(422, "Un composant système ne peut figurer qu'une fois sur la page.")
    return out


def valider_site(doc: Any) -> dict:
    if not isinstance(doc, dict):
        raise HTTPException(422, "Réglages du site invalides.")
    if len(json.dumps(doc, ensure_ascii=False)) > 200_000:
        raise HTTPException(422, "Réglages du site trop volumineux.")
    return {"schema": SCHEMA, **_valider_valeur("site", {k: v for k, v in doc.items() if k != "schema"}, "site")}


# ═══════════════════════════════ Formats ═══════════════════════════════

class ReinitialisationIn(BaseModel):
    confirme: bool = False


class EnregistrementIn(BaseModel):
    contenu: dict
    revision: int = Field(ge=0)
    auto: bool = False
    forcer: bool = False
    note: str = Field(default="", max_length=160)
    template_id: Optional[str] = Field(default=None, max_length=80)


class PublicationIn(BaseModel):
    revision: int = Field(ge=0)
    note: str = Field(default="", max_length=160)


class ModeleIn(BaseModel):
    nom: str = Field(min_length=2, max_length=160)
    noeud: dict


class TemplatePersoIn(BaseModel):
    nom: str = Field(default="", max_length=160)
    contenu: dict


def _resume(doc: Optional[dict]) -> dict:
    sections = (doc or {}).get("sections") or []
    widgets = 0

    def compter(n):
        nonlocal widgets
        if n.get("type") not in STRUCTURE:
            widgets += 1
        for e in n.get("children") or []:
            compter(e)
    for s in sections:
        compter(s)
    return {"sections": len(sections), "widgets": widgets}


def install_marketplace_builder(g: dict) -> None:
    api = g["api"]
    User = g["User"]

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

    async def _emails(db, ids) -> dict:
        ids = {i for i in ids if i}
        if not ids:
            return {}
        return {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_(ids)))).scalars()}

    # ── Résolution d'une clé de document : quelle page, quelles exigences métier ──
    async def _normaliser(db, cle: str) -> str:
        """« systeme:{adresse} » (page système désignée par son adresse figée, côté vitrine) → « page:{id} »."""
        if cle.startswith("systeme:"):
            await assurer_pages_systeme(db)
            p = (await db.execute(select(CmsPage).where(CmsPage.slug == cle.split(":", 1)[1],
                                                        CmsPage.systeme.is_(True)))).scalars().first()
            if p is None:
                raise HTTPException(404, "Page système introuvable.")
            return f"page:{p.id}"
        return cle

    async def _cible(db, cle: str) -> dict:
        """cle → {type, page (CmsPage|None), exigences, nom, adresse}. 404 si la cible n'existe pas."""
        if cle == "site":
            return {"type": "site", "page": None, "exigences": {}, "nom": "Paramètres du site", "adresse": "/"}
        typ, _, ref = cle.partition(":")
        if typ == "page":
            await assurer_pages_systeme(db)
            p = await db.get(CmsPage, ref)
            if p is None:
                raise HTTPException(404, "Page introuvable.")
            if p.systeme and p.slug in MODULE_OBLIGATOIRE_PAGES:
                exig = {"systeme-module": 1}
            elif p.systeme:
                exig = {"systeme-contenu": 1}
            else:
                exig = {}
            return {"type": "page", "page": p, "exigences": exig, "nom": p.titre, "adresse": f"/{p.slug}"}
        if typ == "vitrine" and ref in VITRINE:
            nom, adresse = VITRINE[ref]
            # L'accueil d'origine n'est pas une fonction métier : une page d'accueil construite peut s'en passer
            # (au plus une fois). Les autres vitrines gardent leur module métier, obligatoire et unique.
            exig = {} if ref in VITRINE_MODULE_FACULTATIF else {"systeme-module": 1}
            return {"type": "vitrine", "page": None, "exigences": exig, "nom": nom, "adresse": adresse}
        if typ == "template" and re.match(r"^[a-z0-9-]{2,60}$", ref):
            return {"type": "template", "page": None, "exigences": {}, "nom": ref, "adresse": ""}
        raise HTTPException(404, "Document inconnu.")

    async def _doc(db, cle: str) -> Optional[BuilderDocument]:
        return (await db.execute(select(BuilderDocument).where(BuilderDocument.cle == cle))).scalars().first()

    def _page_info(p: Optional[CmsPage]) -> Optional[dict]:
        """Données administratives de la page (lecture seule ici : elles appartiennent à la rubrique Pages)."""
        if p is None:
            return None
        return {"id": p.id, "titre": p.titre, "slug": p.slug, "statut": p.statut, "systeme": bool(p.systeme),
                "editable": bool(p.editable), "contenu": p.contenu if p.editable else "",
                "geo_resume": p.geo_resume or "", "geo_faq": p.geo_faq or []}

    async def _doc_json(db, cle: str, d: Optional[BuilderDocument], cible: dict, moi: str) -> dict:
        maintenant = utcnow()
        autre = None
        if d is not None and d.verrou_par and d.verrou_par != moi and d.verrou_le is not None:
            le = d.verrou_le if d.verrou_le.tzinfo else d.verrou_le.replace(tzinfo=maintenant.tzinfo)
            if maintenant - le < VERROU_DUREE:
                autre = (await _emails(db, [d.verrou_par])).get(d.verrou_par, "un autre administrateur")
        emails = await _emails(db, [d.maj_par, d.publie_par] if d else [])
        return {
            "cle": cle, "type": cible["type"], "nom": cible["nom"], "adresse": cible["adresse"],
            "exigences": cible["exigences"], "page": _page_info(cible["page"]),
            "existe": d is not None,
            # Mise en page remise aux réglages d'origine (« Restauration des paramètres par défaut ») : l'éditeur
            # repart du rendu d'origine du site, l'historique des versions reste consultable.
            "par_defaut": d is None or (not d.brouillon and d.publie is None),
            "statut": d.statut if d else "brouillon",
            "revision": d.revision if d else 0,
            "template_id": d.template_id if d else None,
            "contenu": (d.brouillon if d else None) or {"schema": SCHEMA, "settings": {}, "sections": []},
            "publie": d is not None and d.publie is not None and d.statut != "archive",
            "brouillon_differe": bool(d and d.publie is not None and d.brouillon != d.publie),
            "maj_le": _iso(d.maj_le) if d else None, "maj_par": emails.get(d.maj_par, "") if d else "",
            "publie_le": _iso(d.publie_le) if d else None, "publie_par": emails.get(d.publie_par, "") if d else "",
            "autre_editeur": autre,
        }

    async def _versionner(db, d: BuilderDocument, type_: str, donnees: dict, auteur: str, note: str) -> None:
        if type_ == "auto":
            derniere = (await db.execute(select(BuilderVersion).where(BuilderVersion.document_id == d.id,
                                                                      BuilderVersion.type == "auto")
                                         .order_by(BuilderVersion.numero.desc()).limit(1))).scalars().first()
            if derniere is not None:
                le = derniere.cree_le if derniere.cree_le.tzinfo else derniere.cree_le.replace(tzinfo=utcnow().tzinfo)
                if utcnow() - le < AUTO_ESPACEMENT:
                    return
        dernier = (await db.execute(select(func.max(BuilderVersion.numero))
                                    .where(BuilderVersion.document_id == d.id))).scalar()
        db.add(BuilderVersion(document_id=d.id, numero=(dernier or 0) + 1, type=type_, donnees=donnees,
                              note=note[:160], auteur_id=auteur))
        await db.flush()
        # Élagage : jamais les publications ; les plus anciennes sauvegardes au-delà de la limite.
        anciennes = (await db.execute(select(BuilderVersion).where(BuilderVersion.document_id == d.id,
                                                                   BuilderVersion.type != "publication")
                                      .order_by(BuilderVersion.numero.desc())
                                      .offset(VERSIONS_SAUVEGARDES_GARDEES))).scalars().all()
        for v in anciennes:
            await db.delete(v)

    def _valider_pour(cible: dict, contenu: dict) -> dict:
        return valider_site(contenu) if cible["type"] == "site" else valider_document(contenu, cible["exigences"])

    # ══════════ Liste des pages constructibles ══════════
    @api.get("/admin/marketplace/builder/pages")
    async def builder_pages(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        await assurer_pages_systeme(db)
        docs = {d.cle: d for d in (await db.execute(select(BuilderDocument).where(
            BuilderDocument.type.in_(("page", "vitrine", "site"))))).scalars()}

        def etat(cle):
            d = docs.get(cle)
            return {"cle": cle, "builder_statut": d.statut if d else None, "builder_maj_le": _iso(d.maj_le) if d else None,
                    "builder_publie": bool(d and d.publie is not None and d.statut != "archive"),
                    "template_id": d.template_id if d else None, **(_resume(d.brouillon) if d else {"sections": 0, "widgets": 0})}
        pages = (await db.execute(select(CmsPage).order_by(CmsPage.systeme.desc(), CmsPage.titre))).scalars().all()
        return {
            "vitrine": [{"id": k, "titre": n, "adresse": a, **etat(f"vitrine:{k}")} for k, (n, a) in VITRINE.items()],
            "pages": [{"id": p.id, "titre": p.titre, "slug": p.slug, "statut": p.statut, "systeme": bool(p.systeme),
                       "editable": bool(p.editable), **etat(f"page:{p.id}")} for p in pages],
            "site": etat("site"),
        }

    # ══════════ Document : lecture, brouillon, publication ══════════
    @api.get("/admin/marketplace/builder/documents/{cle}")
    async def builder_document(cle: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        return await _doc_json(db, cle, await _doc(db, cle), cible, u.id)

    @api.put("/admin/marketplace/builder/documents/{cle}")
    async def builder_enregistrer(cle: str, body: EnregistrementIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        contenu = _valider_pour(cible, body.contenu)
        d = await _doc(db, cle)
        if d is None:
            if body.revision != 0 and not body.forcer:
                raise HTTPException(409, "Conflit : ce document a été supprimé ou réinitialisé entre-temps. Rechargez-le.")
            d = BuilderDocument(id=_id(), cle=cle, type=cible["type"], nom=cible["nom"][:160], revision=0,
                                page_id=cible["page"].id if cible["page"] is not None else None, brouillon={})
            db.add(d)
        elif d.revision != body.revision and not body.forcer:
            qui = (await _emails(db, [d.maj_par])).get(d.maj_par, "un autre administrateur")
            raise HTTPException(409, f"Conflit de modification : {qui} a enregistré cette page entre-temps "
                                     f"(révision {d.revision}, la vôtre : {body.revision}). Rechargez ou écrasez.")
        d.brouillon = contenu
        if body.template_id is not None:
            d.template_id = body.template_id or None
        d.revision = (d.revision or 0) + 1
        d.maj_le, d.maj_par = utcnow(), u.id
        d.verrou_par, d.verrou_le = u.id, utcnow()
        d.statut = "brouillon" if d.publie is None else ("publie" if d.publie == contenu else "modification")
        await db.flush()
        await _versionner(db, d, "auto" if body.auto else "sauvegarde", contenu, u.id,
                          body.note or ("Sauvegarde automatique" if body.auto else "Enregistrement du brouillon"))
        if not body.auto:
            await journaliser(db, u.id, "builder.brouillon", d.id, f"{cle} · révision {d.revision}")
        await db.commit()
        return await _doc_json(db, cle, d, cible, u.id)

    @api.post("/admin/marketplace/builder/documents/{cle}/publier")
    async def builder_publier(cle: str, body: PublicationIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        d = await _doc(db, cle)
        if d is None:
            raise HTTPException(409, "Enregistrez d'abord le brouillon.")
        if d.revision != body.revision:
            raise HTTPException(409, "Conflit : le brouillon a changé depuis votre dernier chargement. Rechargez avant de publier.")
        contenu = _valider_pour(cible, d.brouillon or {})     # revalidé : règles métier en vigueur au moment de publier
        d.publie, d.brouillon = contenu, contenu
        d.statut, d.publie_le, d.publie_par = "publie", utcnow(), u.id
        d.maj_le, d.maj_par = utcnow(), u.id
        await _versionner(db, d, "publication", contenu, u.id, body.note or "Publication")
        await journaliser(db, u.id, "builder.publication", d.id, cle)
        await db.commit()
        return await _doc_json(db, cle, d, cible, u.id)

    @api.post("/admin/marketplace/builder/documents/{cle}/archiver")
    async def builder_archiver(cle: str, db: AsyncSession = Depends(get_db)):
        """La vitrine cesse d'utiliser la mise en page du Builder (rendu d'origine). Rien n'est supprimé."""
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        d = await _doc(db, cle)
        if d is None:
            raise HTTPException(404, "Rien à archiver.")
        d.statut, d.maj_le, d.maj_par = "archive", utcnow(), u.id
        d.revision = (d.revision or 0) + 1
        await journaliser(db, u.id, "builder.archive", d.id, cle)
        await db.commit()
        return await _doc_json(db, cle, d, cible, u.id)

    @api.post("/admin/marketplace/builder/documents/{cle}/reinitialiser")
    async def builder_reinitialiser(cle: str, body: ReinitialisationIn, db: AsyncSession = Depends(get_db)):
        """Restauration des paramètres par défaut (20/12/2026) : la page (clé page:… / vitrine:…) ou les
        paramètres globaux du site (clé « site ») reviennent à leur configuration d'origine. Rien d'autre n'est
        touché. Confirmation exigée par le serveur ; l'état précédent est gardé dans l'historique (restaurable)."""
        u = await exiger_admin_mp(db)
        if not body.confirme:
            raise HTTPException(422, "Confirmez la restauration des paramètres par défaut.")
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        d = await _doc(db, cle)
        if d is None or (not d.brouillon and d.publie is None):
            return await _doc_json(db, cle, d, cible, u.id)      # déjà aux réglages d'origine
        await _versionner(db, d, "restauration", d.brouillon or {}, u.id, "Avant restauration des paramètres par défaut")
        d.brouillon, d.publie, d.template_id = {}, None, None
        d.statut, d.revision = "brouillon", (d.revision or 0) + 1
        d.maj_le, d.maj_par = utcnow(), u.id
        await journaliser(db, u.id, "builder.reinitialisation", d.id, cle)
        await db.commit()
        return await _doc_json(db, cle, d, cible, u.id)

    @api.post("/admin/marketplace/builder/documents/{cle}/verrou")
    async def builder_verrou(cle: str, db: AsyncSession = Depends(get_db)):
        """Signal de présence de l'éditeur (toutes les minutes) : informe les autres administrateurs."""
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        d = await _doc(db, cle)
        info = await _doc_json(db, cle, d, cible, u.id)
        if d is not None and not info["autre_editeur"]:
            d.verrou_par, d.verrou_le = u.id, utcnow()
            await db.commit()
        return {"autre_editeur": info["autre_editeur"], "revision": info["revision"], "maj_par": info["maj_par"],
                "maj_le": info["maj_le"]}

    # ══════════ Historique ══════════
    @api.get("/admin/marketplace/builder/documents/{cle}/versions")
    async def builder_versions(cle: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        await _cible(db, cle)
        d = await _doc(db, cle)
        if d is None:
            return {"items": []}
        rows = (await db.execute(select(BuilderVersion).where(BuilderVersion.document_id == d.id)
                                 .order_by(BuilderVersion.numero.desc()))).scalars().all()
        emails = await _emails(db, [r.auteur_id for r in rows])
        return {"items": [{"id": r.id, "numero": r.numero, "type": r.type, "note": r.note, "le": _iso(r.cree_le),
                           "auteur": emails.get(r.auteur_id, ""), **_resume(r.donnees)} for r in rows]}

    @api.get("/admin/marketplace/builder/versions/{vid}")
    async def builder_version(vid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        v = await db.get(BuilderVersion, vid)
        if v is None:
            raise HTTPException(404, "Version introuvable.")
        return {"id": v.id, "numero": v.numero, "type": v.type, "note": v.note, "le": _iso(v.cree_le), "donnees": v.donnees}

    @api.post("/admin/marketplace/builder/documents/{cle}/versions/{vid}/restaurer")
    async def builder_restaurer(cle: str, vid: str, db: AsyncSession = Depends(get_db)):
        """Restaure une version dans le BROUILLON (la version publiée ne change qu'à la prochaine publication)."""
        u = await exiger_admin_mp(db)
        cle = await _normaliser(db, cle)
        cible = await _cible(db, cle)
        d = await _doc(db, cle)
        v = await db.get(BuilderVersion, vid)
        if d is None or v is None or v.document_id != d.id:
            raise HTTPException(404, "Version introuvable.")
        contenu = _valider_pour(cible, v.donnees or {})
        d.brouillon = contenu
        d.revision = (d.revision or 0) + 1
        d.maj_le, d.maj_par = utcnow(), u.id
        d.statut = "brouillon" if d.publie is None else ("publie" if d.publie == contenu else "modification")
        await _versionner(db, d, "restauration", contenu, u.id, f"Restauration de la version {v.numero}")
        await journaliser(db, u.id, "builder.restauration", d.id, f"{cle} · version {v.numero}")
        await db.commit()
        return await _doc_json(db, cle, d, cible, u.id)

    # ══════════ Templates : configurations personnalisées (les originaux restent dans le code) ══════════
    @api.get("/admin/marketplace/builder/templates")
    async def builder_templates(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        rows = (await db.execute(select(BuilderDocument).where(BuilderDocument.type == "template"))).scalars().all()
        return {"items": [{"id": d.cle.split(":", 1)[1], "nom": d.nom, "maj_le": _iso(d.maj_le), "contenu": d.brouillon}
                          for d in rows]}

    @api.put("/admin/marketplace/builder/templates/{tid}")
    async def builder_template_perso(tid: str, body: TemplatePersoIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        cle = f"template:{tid}"
        cible = await _cible(db, cle)
        contenu = valider_document(body.contenu)
        d = await _doc(db, cle)
        if d is None:
            d = BuilderDocument(id=_id(), cle=cle, type="template", template_id=tid, brouillon={})
            db.add(d)
        d.nom = (body.nom or cible["nom"])[:160]
        d.brouillon, d.statut = contenu, "publie"
        d.revision = (d.revision or 0) + 1
        d.maj_le, d.maj_par = utcnow(), u.id
        await db.flush()
        await _versionner(db, d, "sauvegarde", contenu, u.id, "Configuration personnalisée du template")
        await journaliser(db, u.id, "builder.template", d.id, tid)
        await db.commit()
        return {"id": tid, "nom": d.nom, "maj_le": _iso(d.maj_le), "contenu": d.brouillon}

    @api.delete("/admin/marketplace/builder/templates/{tid}")
    async def builder_template_reinitialiser(tid: str, db: AsyncSession = Depends(get_db)):
        """Revient au template original : supprime la configuration personnalisée (pas les pages qui l'utilisent)."""
        u = await exiger_admin_mp(db)
        d = await _doc(db, f"template:{tid}")
        if d is None:
            raise HTTPException(404, "Aucune configuration personnalisée pour ce template.")
        for v in (await db.execute(select(BuilderVersion).where(BuilderVersion.document_id == d.id))).scalars():
            await db.delete(v)
        await journaliser(db, u.id, "builder.template.reinit", d.id, tid)
        await db.delete(d)
        await db.commit()
        return {"ok": True}

    # ══════════ Modèles : éléments enregistrés (section, colonne ou widget) ══════════
    @api.get("/admin/marketplace/builder/modeles")
    async def builder_modeles(db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        rows = (await db.execute(select(BuilderDocument).where(BuilderDocument.type == "modele")
                                 .order_by(BuilderDocument.maj_le.desc()))).scalars().all()
        return {"items": [{"id": d.id, "nom": d.nom, "maj_le": _iso(d.maj_le), "noeud": (d.brouillon or {}).get("noeud")}
                          for d in rows]}

    @api.post("/admin/marketplace/builder/modeles")
    async def builder_modele_creer(body: ModeleIn, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        n = body.noeud
        typ = str((n or {}).get("type") or "")
        if typ in WIDGETS_SYSTEME:
            raise HTTPException(422, "Un composant système ne s'enregistre pas comme modèle.")
        # Validation dans un document témoin : la section ou le widget doit être valide à sa place naturelle.
        if typ == "section":
            temoin = {"sections": [n]}
        elif typ == "colonne":
            temoin = {"sections": [{"id": "temoin-s", "type": "section", "settings": {}, "children": [n]}]}
        else:
            temoin = {"sections": [{"id": "temoin-s", "type": "section", "settings": {}, "children": [
                {"id": "temoin-c", "type": "colonne", "settings": {}, "children": [n]}]}]}
        valide = valider_document(temoin)
        noeud = valide["sections"][0] if typ == "section" else (
            valide["sections"][0]["children"][0] if typ == "colonne" else valide["sections"][0]["children"][0]["children"][0])
        if typ in WIDGETS_SYSTEME or json.dumps(noeud).count('"systeme-') > 0:
            raise HTTPException(422, "Un modèle ne peut pas contenir de composant système.")
        did = _id()
        d = BuilderDocument(id=did, cle=f"modele:{did}", type="modele", nom=body.nom.strip(), brouillon={"noeud": noeud},
                            statut="publie", revision=1, maj_par=u.id)
        db.add(d)
        await journaliser(db, u.id, "builder.modele", did, body.nom)
        await db.commit()
        return {"id": did, "nom": d.nom, "noeud": noeud}

    @api.delete("/admin/marketplace/builder/modeles/{mid}")
    async def builder_modele_supprimer(mid: str, db: AsyncSession = Depends(get_db)):
        u = await exiger_admin_mp(db)
        d = await db.get(BuilderDocument, mid)
        if d is None or d.type != "modele":
            raise HTTPException(404, "Modèle introuvable.")
        await journaliser(db, u.id, "builder.modele.supprime", mid, d.nom)
        await db.delete(d)
        await db.commit()
        return {"ok": True}

    # ══════════ Lecture publique : version PUBLIÉE seulement ══════════
    @api.get("/cms/builder/rendu")
    async def public_rendu(cle: str = Query("", max_length=80), slug: str = Query("", max_length=200),
                           db: AsyncSession = Depends(get_db)):
        """Mise en page publiée d'une page (par sa clé, ou par l'adresse d'une page publiée du CMS)."""
        if slug:
            p = (await db.execute(select(CmsPage).where(CmsPage.slug == slug.strip("/"), CmsPage.statut == "publie"))).scalars().first()
            if p is None:
                raise HTTPException(404, "Page introuvable.")
            cle = f"page:{p.id}"
        elif cle.startswith("systeme:"):
            p = (await db.execute(select(CmsPage).where(CmsPage.slug == cle.split(":", 1)[1], CmsPage.systeme.is_(True)))).scalars().first()
            if p is None:
                raise HTTPException(404, "Page introuvable.")
            cle = f"page:{p.id}"
        if not (cle.startswith("page:") or (cle.startswith("vitrine:") and cle.split(":", 1)[1] in VITRINE)):
            raise HTTPException(404, "Mise en page introuvable.")
        d = await _doc(db, cle)
        if d is None or d.publie is None or d.statut == "archive":
            raise HTTPException(404, "Aucune mise en page publiée.")
        return {"cle": cle, "page_id": d.page_id, "contenu": d.publie, "publie_le": _iso(d.publie_le)}

    @api.get("/cms/builder/site")
    async def public_site(db: AsyncSession = Depends(get_db)):
        d = await _doc(db, "site")
        if d is None or d.publie is None or d.statut == "archive":
            return {"contenu": None}
        return {"contenu": d.publie, "publie_le": _iso(d.publie_le)}

    @api.get("/cms/builder/selections")
    async def public_selections(source: str = Query(..., max_length=30), db: AsyncSession = Depends(get_db)):
        """Identifiants de fiches pour les widgets Produits : vedettes, promotions (prix barré), meilleures ventes.
        Aucune donnée métier stockée dans le Builder : la vitrine relit ensuite les fiches en ligne au catalogue."""
        if source == "vedettes":
            ids = (await db.execute(select(MarketplaceFicheCms.produit_id).where(MarketplaceFicheCms.mis_en_avant.is_(True))
                                    .order_by(MarketplaceFicheCms.maj_le.desc()).limit(48))).scalars().all()
        elif source == "promotions":
            ids = (await db.execute(select(MarketplaceFicheCms.produit_id).where(MarketplaceFicheCms.prix_barre.is_not(None),
                                                                                 MarketplaceFicheCms.prix_barre != "")
                                    .order_by(MarketplaceFicheCms.maj_le.desc()).limit(48))).scalars().all()
        elif source == "meilleures-ventes":
            try:
                rows = (await db.execute(select(_LIGNES.c.produit_id, func.sum(_LIGNES.c.quantite).label("q"))
                                         .where(_LIGNES.c.payee_le.is_not(None)).group_by(_LIGNES.c.produit_id)
                                         .order_by(func.sum(_LIGNES.c.quantite).desc()).limit(48))).all()
                ids = [r[0] for r in rows]
            except Exception as e:  # noqa: BLE001 — table absente (module commandes non installé) : aucune vente
                log.debug("Meilleures ventes indisponibles : %s", e)
                ids = []
        else:
            raise HTTPException(422, "Source inconnue (vedettes, promotions, meilleures-ventes).")
        return {"ids": list(ids)}
