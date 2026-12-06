"""Offre de la Marketplace : catégories, services, boutiques multiples, clients du vendeur, messagerie directe.

Ajouts du 2026-12-06 (rien d'existant n'est supprimé ni renommé) :

  • Catégories (`marketplace_categories`) : gérées par les ADMIN Marketplace, hiérarchie à un niveau
    (catégorie parente facultative), type « produit », « service » ou « tous ». Les anciens rayons libres
    (`vendor_products.categorie`, texte) restent lus ; une fiche peut désormais pointer `categorie_id`.
  • Services : même table que les produits (`vendor_products.type_offre` = « produit » par défaut | « service »),
    avec `service` (JSON : duree_minutes, modalite, zone). Un service n'a ni stock ni frais de port.
  • Boutiques (`marketplace_boutiques`) : 0 à N par vendeur. La « boutique implicite » d'avant (nom de boutique
    du profil vendeur) devient la boutique principale, avec le MÊME slug : les liens publics ne changent pas.
    Tant qu'elle n'est pas matérialisée en base, la vitrine la calcule à la volée depuis le profil.
  • Clients du vendeur : calculés depuis les ventes payées (marketplace_lignes) et les conversations ;
    notes privées et étiquettes dans `marketplace_clients_notes`. L'e-mail du client n'est jamais montré.
  • Messagerie directe client ↔ vendeur (`marketplace_conversations`, `marketplace_messages`) : service payant,
    activé par vendeur dans `marketplace_options_vendeur` (option « chat ») par un ADMIN Marketplace. Pas de
    paiement réel pour l'instant : le vendeur demande, l'administrateur active (avec une échéance facultative).
"""

import logging
import re
import uuid
from datetime import datetime, timedelta
from typing import Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, UniqueConstraint, column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import MarketplaceProfil, admin_marketplace, journaliser, vendeur_actif
from verification_email_ext import exiger_email_verifie

log = logging.getLogger("zayado.marketplace.offre")

TYPES_OFFRE = ("produit", "service")
TYPES_CATEGORIE = ("produit", "service", "tous")
MODALITES_SERVICE = ("en_ligne", "sur_place", "domicile")
STATUTS_BOUTIQUE = ("active", "suspendue", "archivee")
OPTION_CHAT = "chat"
STATUTS_OPTION = ("demande", "actif", "inactif")
MESSAGE_MAX = 2000
MESSAGES_PAR_MINUTE = 20
BOUTIQUES_MAX = 20

# Catégories proposées au premier démarrage (modifiables ensuite par un ADMIN Marketplace).
# Les 5 premières sont les rayons historiques de l'espace vendeur : les fiches existantes s'y rattachent.
CATEGORIES_DEFAUT = [
    ("Corps", "produit"), ("Âme", "produit"), ("Rituel", "produit"), ("Organisation", "produit"), ("Pack", "produit"),
    ("Accompagnement", "service"), ("Formation", "service"), ("Conseil", "service"), ("Bien-être", "service"),
]


def _id() -> str:
    return str(uuid.uuid4())


def slugifier(texte: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def slug_boutique(nom: str, ident: str) -> str:
    """Même règle que la vitrine historique (marketplace_ext.slug_boutique) : nom + 6 premiers caractères de l'id."""
    base = slugifier(nom) or "boutique"
    return f"{base}-{(ident or '').replace('-', '')[:6]}"


def _iso(d) -> Optional[str]:
    if isinstance(d, str):
        return d
    return d.isoformat() if d else None


def _site_sur(site: str) -> str:
    site = (site or "").strip()
    return site if re.match(r"^https?://", site, re.I) else ""


# ═══════════════════════════════ Tables ═══════════════════════════════

class MarketplaceCategorie(Base):
    __tablename__ = "marketplace_categories"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True)
    nom: Mapped[str] = mapped_column(String(120))
    parent_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    type: Mapped[str] = mapped_column(String(20), default="tous")
    description: Mapped[str] = mapped_column(Text, default="")
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    actif: Mapped[bool] = mapped_column(Boolean, default=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceBoutique(Base):
    __tablename__ = "marketplace_boutiques"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    nom: Mapped[str] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    email_contact: Mapped[str] = mapped_column(String(255), default="")
    telephone: Mapped[str] = mapped_column(String(40), default="")
    site: Mapped[str] = mapped_column(String(255), default="")
    logo: Mapped[str] = mapped_column(String(500), default="")
    statut: Mapped[str] = mapped_column(String(20), default="active", index=True)
    principale: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceClientNote(Base):
    __tablename__ = "marketplace_clients_notes"
    __table_args__ = (UniqueConstraint("vendeur_id", "client_id", name="uq_mp_client_note"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    client_id: Mapped[str] = mapped_column(String(36), index=True)
    note: Mapped[str] = mapped_column(Text, default="")
    etiquettes: Mapped[list] = mapped_column(JSON, default=list)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceOptionVendeur(Base):
    __tablename__ = "marketplace_options_vendeur"
    __table_args__ = (UniqueConstraint("vendeur_id", "option", name="uq_mp_option_vendeur"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    option: Mapped[str] = mapped_column(String(40))
    statut: Mapped[str] = mapped_column(String(20), default="demande")
    source: Mapped[str] = mapped_column(String(20), default="admin")     # admin | abonnement (paiement à venir)
    jusqu_au: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    motif: Mapped[str] = mapped_column(String(500), default="")
    demande_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    decide_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceConversation(Base):
    __tablename__ = "marketplace_conversations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    client_id: Mapped[str] = mapped_column(String(36), index=True)
    boutique_id: Mapped[str] = mapped_column(String(80), default="", index=True)
    produit_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    sujet: Mapped[str] = mapped_column(String(255), default="")
    dernier_extrait: Mapped[str] = mapped_column(String(200), default="")
    non_lus_vendeur: Mapped[int] = mapped_column(Integer, default=0)
    non_lus_client: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class MarketplaceMessage(Base):
    __tablename__ = "marketplace_messages"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    conversation_id: Mapped[str] = mapped_column(String(36), index=True)
    auteur_id: Mapped[str] = mapped_column(String(36), index=True)
    role: Mapped[str] = mapped_column(String(10))                       # client | vendeur
    texte: Mapped[str] = mapped_column(Text, default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# Tables d'autres modules lues par leur nom (pas de dépendance de code vers les commandes).
_LIGNES = table("marketplace_lignes", column("commande_id"), column("acheteur_id"), column("vendeur_id"),
                column("boutique_id"), column("boutique"), column("titre"), column("quantite"), column("total"),
                column("frais_port"), column("statut"), column("payee_le", DateTime(timezone=True)))
_COMMANDES = table("commerce_orders", column("id"), column("metadata_json", JSON))

# Modèles du noyau, renseignés à l'installation (User, VendorProfile, VendorProduct).
_M: dict = {}


# ═══════════════════════════════ Outils partagés ═══════════════════════════════

def normaliser_type(valeur) -> str:
    return valeur if valeur in TYPES_OFFRE else "produit"


def normaliser_service(type_offre: str, service) -> Optional[dict]:
    """Détails d'un service, nettoyés. None pour un produit."""
    if type_offre != "service":
        return None
    s = service if isinstance(service, dict) else {}
    duree = s.get("duree_minutes")
    try:
        duree = int(duree) if duree not in (None, "") else None
    except (TypeError, ValueError):
        duree = None
    modalite = s.get("modalite") if s.get("modalite") in MODALITES_SERVICE else None

    def _entier(cle, defaut, mini, maxi):
        try:
            return max(mini, min(maxi, int(s.get(cle))))
        except (TypeError, ValueError):
            return defaut
    # Prise de rendez-vous en ligne (2026-12-06) : créneaux tirés de l'agenda du vendeur (marketplace_rdv_ext).
    return {"duree_minutes": duree if duree and duree > 0 else None, "modalite": modalite,
            "zone": str(s.get("zone") or "").strip()[:160],
            "rdv": bool(s.get("rdv")),
            "delai_heures": _entier("delai_heures", 24, 0, 720),       # prévenance minimale avant un rendez-vous
            "horizon_jours": _entier("horizon_jours", 30, 1, 180)}     # réservable jusqu'à N jours à l'avance


def erreurs_service(type_offre: str, service: Optional[dict]) -> list:
    if type_offre != "service":
        return []
    erreurs = []
    if not service or not service.get("modalite"):
        erreurs.append("Précisez comment le service est rendu : en ligne, sur place ou à domicile.")
    elif service["modalite"] in ("sur_place", "domicile") and not service.get("zone"):
        erreurs.append("Indiquez la zone (ville, département…) où le service est rendu.")
    if service and service.get("rdv") and not service.get("duree_minutes"):
        erreurs.append("Pour la prise de rendez-vous, indiquez la durée du service (elle fixe la longueur des créneaux).")
    return erreurs


async def assurer_categories(db: AsyncSession) -> None:
    """Catégories par défaut au premier usage (table vide) : les rayons historiques + quelques catégories de services."""
    if (await db.execute(select(func.count()).select_from(MarketplaceCategorie))).scalar_one():
        return
    for n, (nom, typ) in enumerate(CATEGORIES_DEFAUT):
        db.add(MarketplaceCategorie(slug=slugifier(nom), nom=nom, type=typ, ordre=n))
    try:
        await db.commit()
    except Exception:  # noqa: BLE001 — amorçage concurrent : l'autre requête l'a fait
        await db.rollback()


async def categories_actives(db: AsyncSession) -> dict:
    await assurer_categories(db)
    rows = (await db.execute(select(MarketplaceCategorie).where(MarketplaceCategorie.actif.is_(True)))).scalars().all()
    return {c.id: c for c in rows}


async def resoudre_categorie(db: AsyncSession, categorie_id: Optional[str], texte: Optional[str], type_offre: str):
    """(categorie_id, nom) d'une fiche. Ancienne forme (texte seul) acceptée : rattachée si une catégorie porte ce nom."""
    cats = await categories_actives(db)
    if categorie_id:
        c = cats.get(categorie_id)
        if c is None:
            raise HTTPException(422, "Catégorie inconnue ou désactivée.")
        if c.type not in ("tous", type_offre):
            raise HTTPException(422, f"La catégorie « {c.nom} » est réservée aux {'services' if c.type == 'service' else 'produits'}.")
        return c.id, c.nom
    texte = (texte or "").strip()
    if not texte:
        return None, None
    cible = slugifier(texte)
    c = next((c for c in cats.values() if c.slug == cible), None)
    return (c.id, c.nom) if c else (None, texte[:120])


def _boutique_json(b: MarketplaceBoutique, prive: bool = False) -> dict:
    out = {"id": b.id, "slug": b.slug, "nom": b.nom, "description": b.description or "", "site": _site_sur(b.site),
           "logo": b.logo or "", "principale": bool(b.principale)}
    if prive:
        out.update({"statut": b.statut, "email_contact": b.email_contact or "", "telephone": b.telephone or "",
                    "site": b.site or "", "cree_le": _iso(b.cree_le), "maj_le": _iso(b.maj_le)})
    return out


async def assurer_boutique_principale(db: AsyncSession, vendeur_id: str) -> Optional[MarketplaceBoutique]:
    """Boutique implicite (nom de boutique du profil vendeur) matérialisée en boutique principale, même slug.
    Ne crée rien si le vendeur a déjà au moins une boutique, ou s'il n'a pas de nom de boutique (0 boutique)."""
    VendorProfile = _M["VendorProfile"]
    rows = (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.vendeur_id == vendeur_id))).scalars().all()
    if rows:
        actives = [b for b in rows if b.statut == "active"]
        return next((b for b in actives if b.principale), actives[0] if actives else None)
    profil = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == vendeur_id))).scalar_one_or_none()
    data = (profil.data if profil else None) or {}
    nom = (data.get("nom_boutique") or "").strip()
    if not nom:
        return None
    b = MarketplaceBoutique(vendeur_id=vendeur_id, nom=nom[:160], slug=slug_boutique(nom, profil.id),
                            description=(data.get("description") or "").strip(), email_contact=data.get("email_contact") or "",
                            telephone=data.get("telephone") or "", site=data.get("site") or "", principale=True)
    db.add(b)
    await db.flush()
    return b


async def synchroniser_principale(db: AsyncSession, vendeur_id: str, data: dict) -> None:
    """Le profil vendeur (ancien formulaire) reste la source de la boutique principale : nom, description, contact."""
    b = (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.vendeur_id == vendeur_id,
                                                            MarketplaceBoutique.principale.is_(True)))).scalars().first()
    if b is None:
        return
    nom = (data.get("nom_boutique") or "").strip()
    if nom:
        b.nom = nom[:160]
    b.description = (data.get("description") or "").strip()
    b.email_contact, b.telephone, b.site = data.get("email_contact") or "", data.get("telephone") or "", data.get("site") or ""
    b.maj_le = utcnow()


async def boutique_de_fiche(db: AsyncSession, vendeur_id: str, boutique_id: Optional[str]) -> MarketplaceBoutique:
    """Boutique où ranger une fiche : celle demandée (du vendeur, non archivée) ou la principale."""
    if boutique_id:
        b = await db.get(MarketplaceBoutique, boutique_id)
        if b is None or b.vendeur_id != vendeur_id or b.statut == "archivee":
            raise HTTPException(422, "Boutique inconnue : choisissez une de vos boutiques.")
        return b
    b = await assurer_boutique_principale(db, vendeur_id)
    if b is None:
        raise HTTPException(400, "Renseignez d'abord le nom de votre boutique dans votre profil vendeur "
                                 "(ou créez une boutique dans l'onglet Boutiques).")
    return b


async def boutiques_publiques(db: AsyncSession, vendeur_ids: Optional[set] = None) -> dict:
    """Boutiques visibles en vitrine.

    Renvoie {"par_id": {id: boutique}, "principale": {vendeur_id: id}}. Une boutique est visible si elle est active,
    que son vendeur n'est ni bloqué ni suspendu par la Marketplace. Un vendeur sans aucune ligne de boutique mais avec
    un nom de boutique dans son profil garde sa boutique implicite (id « profil:<id du profil> », slug inchangé).
    """
    User, VendorProfile = _M["User"], _M["VendorProfile"]
    req_b = select(MarketplaceBoutique)
    req_p = select(VendorProfile.id, VendorProfile.user_id, VendorProfile.data)
    if vendeur_ids is not None:
        req_b = req_b.where(MarketplaceBoutique.vendeur_id.in_(vendeur_ids))
        req_p = req_p.where(VendorProfile.user_id.in_(vendeur_ids))
    boutiques = (await db.execute(req_b)).scalars().all()
    profils = (await db.execute(req_p)).all()
    candidats = {b.vendeur_id for b in boutiques} | {uid for _, uid, _ in profils}
    if not candidats:
        return {"par_id": {}, "principale": {}}
    bloques = set((await db.execute(select(User.id).where(User.id.in_(candidats), User.bloque.is_(True)))).scalars())
    suspendus = set((await db.execute(select(MarketplaceProfil.user_id).where(
        MarketplaceProfil.user_id.in_(candidats), MarketplaceProfil.vendeur_statut == "suspendu"))).scalars())
    existants = set((await db.execute(select(User.id).where(User.id.in_(candidats)))).scalars())
    ok = (candidats & existants) - bloques - suspendus
    par_id, principale, avec_lignes = {}, {}, set()
    for b in boutiques:
        avec_lignes.add(b.vendeur_id)
        if b.vendeur_id not in ok or b.statut != "active":
            continue
        par_id[b.id] = {**_boutique_json(b), "vendeur_id": b.vendeur_id}
        if b.principale:
            principale[b.vendeur_id] = b.id
    for pid, uid, data in profils:
        if uid not in ok or uid in avec_lignes:
            continue
        data = data or {}
        nom = (data.get("nom_boutique") or "").strip()
        if not nom:
            continue
        bid = f"profil:{pid}"
        par_id[bid] = {"id": bid, "slug": slug_boutique(nom, pid), "nom": nom,
                       "description": (data.get("description") or "").strip(), "site": _site_sur(data.get("site")),
                       "logo": "", "principale": True, "vendeur_id": uid}
        principale[uid] = bid
    return {"par_id": par_id, "principale": principale}


def boutique_du_produit(publiques: dict, p) -> Optional[dict]:
    """Boutique publique d'une fiche : sa boutique si elle est visible, sinon la principale si la fiche n'en a pas."""
    bid = getattr(p, "boutique_id", None)
    if bid:
        b = publiques["par_id"].get(bid)
        return b if b and b["vendeur_id"] == p.user_id else None
    pb = publiques["principale"].get(p.user_id)
    return publiques["par_id"].get(pb) if pb else None


async def chat_actifs(db: AsyncSession, vendeur_ids: set) -> set:
    """Vendeurs dont l'option payante « messagerie directe » est active (et non échue)."""
    if not vendeur_ids:
        return set()
    maintenant = utcnow()
    rows = (await db.execute(select(MarketplaceOptionVendeur).where(
        MarketplaceOptionVendeur.vendeur_id.in_(vendeur_ids), MarketplaceOptionVendeur.option == OPTION_CHAT,
        MarketplaceOptionVendeur.statut == "actif"))).scalars().all()
    res = set()
    for o in rows:
        fin = o.jusqu_au
        if fin is not None and fin.tzinfo is None:
            fin = fin.replace(tzinfo=maintenant.tzinfo)
        if fin is None or fin > maintenant:
            res.add(o.vendeur_id)
    return res


async def chat_actif(db: AsyncSession, vendeur_id: str) -> bool:
    return vendeur_id in await chat_actifs(db, {vendeur_id})


def _option_json(o: Optional[MarketplaceOptionVendeur], actif: bool) -> dict:
    if o is None:
        return {"statut": "inactif", "actif": False, "jusqu_au": None, "demande_le": None, "motif": ""}
    return {"statut": o.statut, "actif": actif, "jusqu_au": _iso(o.jusqu_au), "demande_le": _iso(o.demande_le),
            "source": o.source, "motif": o.motif or "", "maj_le": _iso(o.maj_le)}


# ═══════════════════════════════ Corps des requêtes ═══════════════════════════════

class CategorieIn(BaseModel):
    nom: str = Field(min_length=2, max_length=120)
    type: str = "tous"
    parent_id: Optional[str] = None
    description: str = Field(default="", max_length=2000)
    ordre: int = 0
    actif: bool = True


class BoutiqueIn(BaseModel):
    nom: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=5000)
    email_contact: str = Field(default="", max_length=255)
    telephone: str = Field(default="", max_length=40)
    site: str = Field(default="", max_length=255)
    logo: str = Field(default="", max_length=500)


class NoteClientIn(BaseModel):
    note: str = Field(default="", max_length=5000)
    etiquettes: list[str] = Field(default_factory=list, max_length=20)


class OptionIn(BaseModel):
    statut: str
    jusqu_au: Optional[datetime] = None
    motif: str = Field(default="", max_length=500)


class ConversationIn(BaseModel):
    produit_id: Optional[str] = None
    boutique: Optional[str] = None          # slug public de la boutique
    message: str = Field(min_length=1, max_length=MESSAGE_MAX)


class MessageIn(BaseModel):
    texte: str = Field(min_length=1, max_length=MESSAGE_MAX)


# ═══════════════════════════════ Routes ═══════════════════════════════

def install_marketplace_offre(g: dict) -> None:
    api = g["api"]
    User, VendorProfile, VendorProduct = g["User"], g["VendorProfile"], g["VendorProduct"]
    _M.update(User=User, VendorProfile=VendorProfile, VendorProduct=VendorProduct)

    async def _utilisateur(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous.")
        u = await db.get(User, uid)
        if not u:
            raise HTTPException(401, "Session invalide.")
        return u

    async def _vendeur(db: AsyncSession):
        u = await _utilisateur(db)
        if not await vendeur_actif(db, u):
            raise HTTPException(403, "Réservé aux comptes vendeur.")
        return u

    async def _admin_mp(db: AsyncSession):
        u = await _utilisateur(db)
        if not await admin_marketplace(db, u):
            raise HTTPException(403, "Réservé aux administrateurs Marketplace.")
        return u

    def _cat_json(c: MarketplaceCategorie, nombre: Optional[int] = None) -> dict:
        out = {"id": c.id, "slug": c.slug, "nom": c.nom, "type": c.type, "parent_id": c.parent_id,
               "description": c.description or "", "ordre": c.ordre, "actif": bool(c.actif)}
        if nombre is not None:
            out["nombre"] = nombre
        return out

    # ── Catégories : lecture (vendeurs, vitrine) ──
    @api.get("/catalogue/rayons")
    async def categories_lister(type: str = Query("", max_length=20), db: AsyncSession = Depends(get_db)):
        """Public : arbre des catégories actives (pour les menus et le formulaire vendeur)."""
        cats = sorted((await categories_actives(db)).values(), key=lambda c: (c.ordre, c.nom.lower()))
        if type in TYPES_OFFRE:
            cats = [c for c in cats if c.type in ("tous", type)]
        return {"items": [_cat_json(c) for c in cats]}

    # ── Catégories : administration (ADMIN Marketplace) ──
    @api.get("/admin/marketplace/categories")
    async def admin_categories(db: AsyncSession = Depends(get_db)):
        await _admin_mp(db)
        await assurer_categories(db)
        cats = (await db.execute(select(MarketplaceCategorie))).scalars().all()
        compte = dict((await db.execute(select(VendorProduct.categorie_id, func.count())
                                        .group_by(VendorProduct.categorie_id))).all())
        return {"items": [_cat_json(c, compte.get(c.id, 0)) for c in sorted(cats, key=lambda c: (c.ordre, c.nom.lower()))]}

    async def _valider_categorie(db, body: CategorieIn, cid: Optional[str] = None) -> str:
        if body.type not in TYPES_CATEGORIE:
            raise HTTPException(422, "Type de catégorie : produit, service ou tous.")
        if body.parent_id:
            parent = await db.get(MarketplaceCategorie, body.parent_id)
            if parent is None or parent.id == cid:
                raise HTTPException(422, "Catégorie parente inconnue.")
            if parent.parent_id:
                raise HTTPException(422, "Deux niveaux maximum : la catégorie parente ne peut pas elle-même avoir un parent.")
        slug = slugifier(body.nom)
        if not slug:
            raise HTTPException(422, "Nom de catégorie invalide.")
        doublon = (await db.execute(select(MarketplaceCategorie).where(MarketplaceCategorie.slug == slug))).scalars().first()
        if doublon and doublon.id != cid:
            raise HTTPException(409, f"Une catégorie « {doublon.nom} » existe déjà.")
        return slug

    @api.post("/admin/marketplace/categories")
    async def admin_categorie_creer(body: CategorieIn, db: AsyncSession = Depends(get_db)):
        u = await _admin_mp(db)
        slug = await _valider_categorie(db, body)
        c = MarketplaceCategorie(slug=slug, nom=body.nom.strip(), type=body.type, parent_id=body.parent_id or None,
                                 description=body.description.strip(), ordre=body.ordre, actif=body.actif)
        db.add(c)
        await journaliser(db, u.id, "categorie.creee", c.id, c.nom)
        await db.commit()
        return _cat_json(c)

    @api.put("/admin/marketplace/categories/{cid}")
    async def admin_categorie_modifier(cid: str, body: CategorieIn, db: AsyncSession = Depends(get_db)):
        u = await _admin_mp(db)
        c = await db.get(MarketplaceCategorie, cid)
        if c is None:
            raise HTTPException(404, "Catégorie introuvable.")
        if body.parent_id and (await db.execute(select(func.count()).select_from(MarketplaceCategorie)
                                                .where(MarketplaceCategorie.parent_id == cid))).scalar_one():
            raise HTTPException(422, "Cette catégorie a des sous-catégories : elle ne peut pas devenir elle-même une sous-catégorie.")
        c.slug = await _valider_categorie(db, body, cid)
        ancien = c.nom
        c.nom, c.type, c.parent_id = body.nom.strip(), body.type, body.parent_id or None
        c.description, c.ordre, c.actif, c.maj_le = body.description.strip(), body.ordre, body.actif, utcnow()
        if ancien != c.nom:   # le libellé recopié sur les fiches suit le renommage
            for p in (await db.execute(select(VendorProduct).where(VendorProduct.categorie_id == cid))).scalars():
                p.categorie = c.nom
        await journaliser(db, u.id, "categorie.modifiee", c.id, c.nom)
        await db.commit()
        return _cat_json(c)

    @api.delete("/admin/marketplace/categories/{cid}")
    async def admin_categorie_supprimer(cid: str, db: AsyncSession = Depends(get_db)):
        """Supprime une catégorie vide ; une catégorie utilisée est seulement désactivée (les fiches gardent leur libellé)."""
        u = await _admin_mp(db)
        c = await db.get(MarketplaceCategorie, cid)
        if c is None:
            raise HTTPException(404, "Catégorie introuvable.")
        utilisee = (await db.execute(select(func.count()).select_from(VendorProduct)
                                     .where(VendorProduct.categorie_id == cid))).scalar_one()
        enfants = (await db.execute(select(func.count()).select_from(MarketplaceCategorie)
                                    .where(MarketplaceCategorie.parent_id == cid))).scalar_one()
        if utilisee or enfants:
            c.actif, c.maj_le = False, utcnow()
            await journaliser(db, u.id, "categorie.desactivee", c.id, c.nom)
            await db.commit()
            return {"supprimee": False, "desactivee": True}
        await db.delete(c)
        await journaliser(db, u.id, "categorie.supprimee", cid, c.nom)
        await db.commit()
        return {"supprimee": True}

    # ── Boutiques du vendeur (0 à N) ──
    async def _ma_boutique(db, u, bid: str) -> MarketplaceBoutique:
        b = await db.get(MarketplaceBoutique, bid)
        if b is None or b.vendeur_id != u.id:
            raise HTTPException(404, "Boutique introuvable.")
        return b

    async def _nombre_fiches(db, vendeur_id: str) -> dict:
        principale = await assurer_boutique_principale(db, vendeur_id)
        rows = (await db.execute(select(VendorProduct.boutique_id, VendorProduct.statut).where(
            VendorProduct.user_id == vendeur_id))).all()
        res: dict = {}
        for bid, statut in rows:
            cle = bid or (principale.id if principale else "")
            c = res.setdefault(cle, {"total": 0, "en_ligne": 0})
            c["total"] += 1
            c["en_ligne"] += 1 if statut == "publie" else 0
        return res

    @api.get("/vendeur/boutiques")
    async def vendeur_boutiques(db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        compte = await _nombre_fiches(db, u.id)
        await db.commit()   # boutique principale éventuellement matérialisée
        rows = (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.vendeur_id == u.id)
                                 .order_by(MarketplaceBoutique.principale.desc(), MarketplaceBoutique.cree_le))).scalars().all()
        return {"items": [{**_boutique_json(b, prive=True), "fiches": compte.get(b.id, {"total": 0, "en_ligne": 0})}
                          for b in rows], "max": BOUTIQUES_MAX}

    @api.post("/vendeur/boutiques")
    async def vendeur_boutique_creer(body: BoutiqueIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        await assurer_boutique_principale(db, u.id)
        existantes = (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.vendeur_id == u.id))).scalars().all()
        if len([b for b in existantes if b.statut != "archivee"]) >= BOUTIQUES_MAX:
            raise HTTPException(409, f"{BOUTIQUES_MAX} boutiques maximum par vendeur.")
        b = MarketplaceBoutique(vendeur_id=u.id, nom=body.nom.strip())
        b.id = _id()
        b.slug = slug_boutique(b.nom, b.id)
        b.description, b.email_contact, b.telephone = body.description.strip(), body.email_contact.strip(), body.telephone.strip()
        b.site, b.logo = body.site.strip(), body.logo.strip()
        b.principale = not any(x.principale and x.statut == "active" for x in existantes)
        db.add(b)
        if b.principale:   # première boutique : l'ancien profil vendeur (nom de boutique) la reflète
            profil = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == u.id))).scalar_one_or_none()
            if profil is None:
                profil = VendorProfile(user_id=u.id, data={})
                db.add(profil)
            profil.data = {**(profil.data or {}), "nom_boutique": b.nom, "description": b.description,
                           "email_contact": b.email_contact or (profil.data or {}).get("email_contact", ""),
                           "telephone": b.telephone, "site": b.site}
        await db.commit()
        return _boutique_json(b, prive=True)

    @api.put("/vendeur/boutiques/{bid}")
    async def vendeur_boutique_modifier(bid: str, body: BoutiqueIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        b = await _ma_boutique(db, u, bid)
        if b.statut == "suspendue":
            raise HTTPException(409, "Cette boutique est suspendue par Zayado : contactez l'équipe.")
        b.nom, b.description = body.nom.strip(), body.description.strip()
        b.email_contact, b.telephone, b.site, b.logo = body.email_contact.strip(), body.telephone.strip(), body.site.strip(), body.logo.strip()
        b.maj_le = utcnow()   # le slug ne change pas : les liens déjà partagés restent valides
        for p in (await db.execute(select(VendorProduct).where(VendorProduct.boutique_id == b.id))).scalars():
            p.vendeur = b.nom[:120]
        if b.principale:   # l'ancien profil vendeur reste cohérent avec la boutique principale
            profil = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == u.id))).scalar_one_or_none()
            if profil:
                profil.data = {**(profil.data or {}), "nom_boutique": b.nom, "description": b.description,
                               "email_contact": b.email_contact or (profil.data or {}).get("email_contact", ""),
                               "telephone": b.telephone, "site": b.site}
        await db.commit()
        return _boutique_json(b, prive=True)

    @api.post("/vendeur/boutiques/{bid}/principale")
    async def vendeur_boutique_principale(bid: str, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        b = await _ma_boutique(db, u, bid)
        if b.statut != "active":
            raise HTTPException(409, "Seule une boutique active peut devenir la boutique principale.")
        for x in (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.vendeur_id == u.id))).scalars():
            if x.principale and x.id != b.id:
                # Les fiches sans boutique explicite restent rangées dans l'ancienne principale.
                for p in (await db.execute(select(VendorProduct).where(VendorProduct.user_id == u.id,
                                                                       VendorProduct.boutique_id.is_(None)))).scalars():
                    p.boutique_id = x.id
            x.principale = x.id == b.id
        await db.commit()
        return {"ok": True}

    @api.post("/vendeur/boutiques/{bid}/archiver")
    async def vendeur_boutique_archiver(bid: str, db: AsyncSession = Depends(get_db)):
        """Archive une boutique (rien n'est supprimé) ; ses fiches en ligne sont retirées de la vitrine."""
        u = await _vendeur(db)
        b = await _ma_boutique(db, u, bid)
        if b.principale:
            raise HTTPException(409, "Choisissez d'abord une autre boutique principale.")
        fiches = (await db.execute(select(VendorProduct).where(VendorProduct.boutique_id == b.id,
                                                               VendorProduct.statut == "publie"))).scalars().all()
        for p in fiches:
            p.statut, p.maj_le = "brouillon", utcnow()
        b.statut, b.maj_le = "archivee", utcnow()
        await db.commit()
        return {"ok": True, "fiches_retirees": len(fiches)}

    @api.post("/vendeur/boutiques/{bid}/reactiver")
    async def vendeur_boutique_reactiver(bid: str, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        b = await _ma_boutique(db, u, bid)
        if b.statut == "suspendue":
            raise HTTPException(409, "Cette boutique est suspendue par Zayado : contactez l'équipe.")
        b.statut, b.maj_le = "active", utcnow()
        await db.commit()
        return {"ok": True}

    # ── Boutiques : vue ADMIN Marketplace ──
    @api.get("/admin/marketplace/boutiques")
    async def admin_boutiques(vendeur_id: str = Query("", max_length=36), db: AsyncSession = Depends(get_db)):
        await _admin_mp(db)
        req = select(MarketplaceBoutique, User.email).join(User, User.id == MarketplaceBoutique.vendeur_id)
        if vendeur_id:
            req = req.where(MarketplaceBoutique.vendeur_id == vendeur_id)
        rows = (await db.execute(req.order_by(MarketplaceBoutique.nom))).all()
        return {"items": [{**_boutique_json(b, prive=True), "vendeur_id": b.vendeur_id, "vendeur_email": email}
                          for b, email in rows]}

    @api.post("/admin/marketplace/boutiques/{bid}/{action}")
    async def admin_boutique_action(bid: str, action: str, db: AsyncSession = Depends(get_db)):
        u = await _admin_mp(db)
        if action not in ("suspendre", "reactiver"):
            raise HTTPException(404, "Action inconnue.")
        b = await db.get(MarketplaceBoutique, bid)
        if b is None:
            raise HTTPException(404, "Boutique introuvable.")
        b.statut, b.maj_le = ("suspendue" if action == "suspendre" else "active"), utcnow()
        await journaliser(db, u.id, f"boutique.{action}", b.vendeur_id, b.nom)
        await db.commit()
        return {"ok": True, "statut": b.statut}

    # ── Clients du vendeur ──
    def _nom_client(adresse: Optional[dict], uid: str) -> str:
        nom = ((adresse or {}).get("nom") or "").strip()
        if nom:
            parties = nom.split()
            return parties[0] + (f" {parties[-1][0]}." if len(parties) > 1 else "")
        return f"Client {uid.replace('-', '')[:6].upper()}"

    async def _clients(db, vendeur_id: str) -> dict:
        lignes = (await db.execute(select(_LIGNES.c.commande_id, _LIGNES.c.acheteur_id, _LIGNES.c.boutique_id,
                                          _LIGNES.c.boutique, _LIGNES.c.total, _LIGNES.c.frais_port, _LIGNES.c.payee_le)
                                   .where(_LIGNES.c.vendeur_id == vendeur_id, _LIGNES.c.payee_le.is_not(None)))).all()
        commandes = {cid for cid, *_ in lignes}
        adresses = {}
        if commandes:
            for cid, meta in (await db.execute(select(_COMMANDES.c.id, _COMMANDES.c.metadata_json)
                                               .where(_COMMANDES.c.id.in_(commandes)))).all():
                if isinstance(meta, str):
                    import json as _json
                    try:
                        meta = _json.loads(meta)
                    except ValueError:
                        meta = {}
                adresses[cid] = (meta or {}).get("adresse") or {}
        res: dict = {}
        for cid, acheteur, bid, boutique, total, port, payee in lignes:
            c = res.setdefault(acheteur, {"id": acheteur, "commandes": set(), "total": 0.0, "boutiques": set(),
                                          "derniere": None, "adresse": {}, "statut": "client", "conversation_id": None})
            c["commandes"].add(cid)
            c["total"] += float(total or 0) + float(port or 0)
            if boutique:
                c["boutiques"].add(boutique)
            if payee and (c["derniere"] is None or payee > c["derniere"]):
                c["derniere"], c["adresse"] = payee, adresses.get(cid) or c["adresse"]
        for conv in (await db.execute(select(MarketplaceConversation).where(
                MarketplaceConversation.vendeur_id == vendeur_id))).scalars():
            c = res.setdefault(conv.client_id, {"id": conv.client_id, "commandes": set(), "total": 0.0, "boutiques": set(),
                                                "derniere": None, "adresse": {}, "statut": "prospect", "conversation_id": None})
            c["conversation_id"] = c["conversation_id"] or conv.id
        notes = {n.client_id: n for n in (await db.execute(select(MarketplaceClientNote).where(
            MarketplaceClientNote.vendeur_id == vendeur_id))).scalars()}
        sortie = {}
        for uid, c in res.items():
            n = notes.get(uid)
            sortie[uid] = {"id": uid, "nom": _nom_client(c["adresse"], uid), "ville": (c["adresse"] or {}).get("ville", ""),
                           "statut": c["statut"], "commandes": len(c["commandes"]), "total": round(c["total"], 2),
                           "boutiques": sorted(c["boutiques"]), "derniere_commande": _iso(c["derniere"]),
                           "conversation_id": c["conversation_id"],
                           "note": n.note if n else "", "etiquettes": (n.etiquettes or []) if n else []}
        return sortie

    @api.get("/vendeur/clients")
    async def vendeur_clients(q: str = Query("", max_length=120), etiquette: str = Query("", max_length=40),
                              db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        items = list((await _clients(db, u.id)).values())
        if q.strip():
            cle = slugifier(q)
            items = [c for c in items if cle in slugifier(f"{c['nom']} {c['ville']} {c['note']} {' '.join(c['etiquettes'])}")]
        if etiquette:
            items = [c for c in items if etiquette in c["etiquettes"]]
        items.sort(key=lambda c: (c["derniere_commande"] or "", c["total"]), reverse=True)
        return {"items": items, "total": len(items),
                "chiffre": round(sum(c["total"] for c in items), 2),
                "etiquettes": sorted({e for c in items for e in c["etiquettes"]})}

    @api.get("/vendeur/clients/{client_id}")
    async def vendeur_client(client_id: str, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        c = (await _clients(db, u.id)).get(client_id)
        if c is None:
            raise HTTPException(404, "Ce compte n'est pas un de vos clients.")
        achats = (await db.execute(select(_LIGNES.c.commande_id, _LIGNES.c.titre, _LIGNES.c.quantite, _LIGNES.c.total,
                                          _LIGNES.c.statut, _LIGNES.c.boutique, _LIGNES.c.payee_le)
                                   .where(_LIGNES.c.vendeur_id == u.id, _LIGNES.c.acheteur_id == client_id,
                                          _LIGNES.c.payee_le.is_not(None))
                                   .order_by(_LIGNES.c.payee_le.desc()))).all()
        c["achats"] = [{"commande": cid.split("-")[0].upper(), "commande_id": cid, "titre": t, "quantite": q,
                        "total": float(tot or 0), "statut": st, "boutique": bq, "payee_le": _iso(pl)}
                       for cid, t, q, tot, st, bq, pl in achats]
        c["messagerie"] = await chat_actif(db, u.id)
        return c

    @api.put("/vendeur/clients/{client_id}/note")
    async def vendeur_client_note(client_id: str, body: NoteClientIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        if client_id not in await _clients(db, u.id):
            raise HTTPException(404, "Ce compte n'est pas un de vos clients.")
        n = (await db.execute(select(MarketplaceClientNote).where(MarketplaceClientNote.vendeur_id == u.id,
                                                                  MarketplaceClientNote.client_id == client_id))).scalar_one_or_none()
        if n is None:
            n = MarketplaceClientNote(vendeur_id=u.id, client_id=client_id)
            db.add(n)
        n.note = body.note.strip()
        n.etiquettes = sorted({e.strip()[:40] for e in body.etiquettes if e.strip()})
        n.maj_le = utcnow()
        await db.commit()
        return {"ok": True, "note": n.note, "etiquettes": n.etiquettes}

    # ── Option payante « messagerie directe » ──
    async def _option(db, vendeur_id: str) -> Optional[MarketplaceOptionVendeur]:
        return (await db.execute(select(MarketplaceOptionVendeur).where(
            MarketplaceOptionVendeur.vendeur_id == vendeur_id, MarketplaceOptionVendeur.option == OPTION_CHAT))).scalar_one_or_none()

    @api.get("/vendeur/options")
    async def vendeur_options(db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        return {"chat": _option_json(await _option(db, u.id), await chat_actif(db, u.id))}

    @api.post("/vendeur/options/chat/demander")
    async def vendeur_option_demander(db: AsyncSession = Depends(get_db)):
        """Le vendeur demande la messagerie directe (service payant) ; un ADMIN Marketplace l'active."""
        u = await _vendeur(db)
        o = await _option(db, u.id)
        if o is not None and await chat_actif(db, u.id):
            raise HTTPException(409, "La messagerie directe est déjà active.")
        if o is None:
            o = MarketplaceOptionVendeur(vendeur_id=u.id, option=OPTION_CHAT)
            db.add(o)
        o.statut, o.demande_le, o.maj_le = "demande", utcnow(), utcnow()
        notifier = g.get("notifier")
        await db.flush()
        if notifier:
            for admin_id in (await db.execute(select(MarketplaceProfil.user_id).where(MarketplaceProfil.admin.is_(True)))).scalars():
                try:
                    await notifier(db, admin_id, "admin", "Demande de messagerie directe",
                                   "Un vendeur demande l'option payante « messagerie directe ».", "/?onglet=marketplace",
                                   tag=f"mp-chat-{u.id}", cle=f"mp-chat-demande-{u.id}-{o.demande_le:%Y%m%d%H%M}")
                except Exception as e:  # noqa: BLE001
                    log.warning("Notification admin non envoyée : %s", e)
        await db.commit()
        return {"chat": _option_json(o, False)}

    @api.get("/admin/marketplace/options")
    async def admin_options(db: AsyncSession = Depends(get_db)):
        await _admin_mp(db)
        rows = (await db.execute(select(MarketplaceOptionVendeur, User.email).join(User, User.id == MarketplaceOptionVendeur.vendeur_id)
                                 .where(MarketplaceOptionVendeur.option == OPTION_CHAT)
                                 .order_by(MarketplaceOptionVendeur.maj_le.desc()))).all()
        actifs = await chat_actifs(db, {o.vendeur_id for o, _ in rows})
        noms = {}
        for b in (await db.execute(select(MarketplaceBoutique).where(MarketplaceBoutique.principale.is_(True)))).scalars():
            noms[b.vendeur_id] = b.nom
        return {"items": [{"vendeur_id": o.vendeur_id, "vendeur_email": email, "boutique": noms.get(o.vendeur_id, ""),
                           "option": OPTION_CHAT, **_option_json(o, o.vendeur_id in actifs)} for o, email in rows]}

    @api.put("/admin/marketplace/vendeurs/{vendeur_id}/options/chat")
    async def admin_option_chat(vendeur_id: str, body: OptionIn, db: AsyncSession = Depends(get_db)):
        u = await _admin_mp(db)
        if body.statut not in ("actif", "inactif"):
            raise HTTPException(422, "Statut : actif ou inactif.")
        if await db.get(User, vendeur_id) is None:
            raise HTTPException(404, "Compte introuvable.")
        o = await _option(db, vendeur_id)
        if o is None:
            o = MarketplaceOptionVendeur(vendeur_id=vendeur_id, option=OPTION_CHAT)
            db.add(o)
        o.statut, o.jusqu_au, o.motif = body.statut, body.jusqu_au, body.motif.strip()
        o.source, o.decide_par, o.maj_le = "admin", u.id, utcnow()
        await journaliser(db, u.id, f"option.chat.{body.statut}", vendeur_id,
                          (f"jusqu'au {body.jusqu_au:%d/%m/%Y} · " if body.jusqu_au else "") + o.motif)
        notifier = g.get("notifier")
        if notifier:
            try:
                await notifier(db, vendeur_id, "vendeur",
                               "Messagerie directe activée" if body.statut == "actif" else "Messagerie directe désactivée",
                               "Vos clients peuvent vous écrire depuis la Marketplace." if body.statut == "actif" else (o.motif or ""),
                               "/espace-vendeur", tag=f"mp-chat-{vendeur_id}", cle=f"mp-chat-{vendeur_id}-{utcnow():%Y%m%d%H%M%S}")
            except Exception as e:  # noqa: BLE001
                log.warning("Notification vendeur non envoyée : %s", e)
        await db.commit()
        return {"chat": _option_json(o, await chat_actif(db, vendeur_id))}

    # ── Messagerie directe ──
    async def _conversation(db, cid: str, u) -> tuple:
        c = await db.get(MarketplaceConversation, cid)
        if c is None or u.id not in (c.client_id, c.vendeur_id):
            raise HTTPException(404, "Conversation introuvable.")
        return c, ("vendeur" if u.id == c.vendeur_id else "client")

    async def _conv_json(db, c: MarketplaceConversation, role: str, publiques: Optional[dict] = None,
                         clients: Optional[dict] = None, actifs: Optional[set] = None) -> dict:
        b = (publiques or {}).get("par_id", {}).get(c.boutique_id) if publiques else None
        out = {"id": c.id, "sujet": c.sujet, "dernier_extrait": c.dernier_extrait, "maj_le": _iso(c.maj_le),
               "non_lus": c.non_lus_vendeur if role == "vendeur" else c.non_lus_client,
               "boutique": {"nom": b["nom"], "slug": b["slug"]} if b else None, "produit_id": c.produit_id,
               "ouverte": (c.vendeur_id in actifs) if actifs is not None else await chat_actif(db, c.vendeur_id)}
        if role == "vendeur":
            info = (clients or {}).get(c.client_id)
            out["client"] = {"id": c.client_id, "nom": info["nom"] if info else _nom_client({}, c.client_id)}
        return out

    def _msg_json(m: MarketplaceMessage, moi: str) -> dict:
        return {"id": m.id, "role": m.role, "texte": m.texte, "cree_le": _iso(m.cree_le), "moi": m.auteur_id == moi}

    async def _limiter(db, uid: str) -> None:
        depuis = utcnow() - timedelta(minutes=1)
        n = (await db.execute(select(func.count()).select_from(MarketplaceMessage).where(
            MarketplaceMessage.auteur_id == uid, MarketplaceMessage.cree_le >= depuis))).scalar_one()
        if n >= MESSAGES_PAR_MINUTE:
            raise HTTPException(429, "Trop de messages d'affilée : patientez une minute.")

    async def _ajouter(db, c: MarketplaceConversation, u, role: str, texte: str) -> MarketplaceMessage:
        texte = texte.strip()
        if not texte:
            raise HTTPException(422, "Message vide.")
        await _limiter(db, u.id)
        m = MarketplaceMessage(id=_id(), conversation_id=c.id, auteur_id=u.id, role=role, texte=texte[:MESSAGE_MAX])
        db.add(m)
        c.dernier_extrait, c.maj_le = texte[:200], utcnow()
        if role == "client":
            c.non_lus_vendeur = (c.non_lus_vendeur or 0) + 1
        else:
            c.non_lus_client = (c.non_lus_client or 0) + 1
        notifier = g.get("notifier")
        dest = c.vendeur_id if role == "client" else c.client_id
        if notifier:
            try:
                await notifier(db, dest, "vendeur" if role == "client" else "client", "Nouveau message",
                               texte[:140], "/espace-vendeur" if role == "client" else "/account/messages",
                               tag=f"mp-conv-{c.id}", cle=f"mp-msg-{m.id}")
            except Exception as e:  # noqa: BLE001
                log.warning("Notification de message non envoyée : %s", e)
        return m

    @api.post("/marketplace/conversations")
    async def conversation_ouvrir(body: ConversationIn, db: AsyncSession = Depends(get_db)):
        """Le client écrit à une boutique (depuis une fiche ou la page boutique). Une conversation par client et boutique."""
        u = await _utilisateur(db)
        await exiger_email_verifie(db, u)
        publiques = await boutiques_publiques(db)
        boutique, produit = None, None
        if body.produit_id:
            produit = await db.get(VendorProduct, body.produit_id)
            if produit is None or produit.statut != "publie":
                raise HTTPException(404, "Cette fiche n'est pas ou plus en ligne.")
            boutique = boutique_du_produit(publiques, produit)
        elif body.boutique:
            boutique = next((b for b in publiques["par_id"].values() if b["slug"] == body.boutique), None)
        if boutique is None:
            raise HTTPException(404, "Boutique introuvable.")
        if boutique["vendeur_id"] == u.id:
            raise HTTPException(409, "Vous ne pouvez pas vous écrire à vous-même.")
        if not await chat_actif(db, boutique["vendeur_id"]):
            raise HTTPException(403, "Cette boutique ne propose pas la messagerie directe.")
        c = (await db.execute(select(MarketplaceConversation).where(
            MarketplaceConversation.client_id == u.id, MarketplaceConversation.boutique_id == boutique["id"]))).scalars().first()
        if c is None:
            c = MarketplaceConversation(client_id=u.id, vendeur_id=boutique["vendeur_id"], boutique_id=boutique["id"],
                                        produit_id=produit.id if produit else None,
                                        sujet=(produit.titre if produit else boutique["nom"])[:255])
            db.add(c)
            await db.flush()
        elif produit is not None:
            c.produit_id, c.sujet = produit.id, produit.titre[:255]
        await _ajouter(db, c, u, "client", body.message)
        await db.commit()
        return await _conv_json(db, c, "client", publiques)

    @api.get("/marketplace/conversations")
    async def conversations_client(db: AsyncSession = Depends(get_db)):
        u = await _utilisateur(db)
        rows = (await db.execute(select(MarketplaceConversation).where(MarketplaceConversation.client_id == u.id)
                                 .order_by(MarketplaceConversation.maj_le.desc()))).scalars().all()
        publiques = await boutiques_publiques(db, {c.vendeur_id for c in rows}) if rows else {"par_id": {}}
        actifs = await chat_actifs(db, {c.vendeur_id for c in rows})
        return {"items": [await _conv_json(db, c, "client", publiques, actifs=actifs) for c in rows],
                "non_lus": sum(c.non_lus_client or 0 for c in rows)}

    @api.get("/vendeur/conversations")
    async def conversations_vendeur(db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        rows = (await db.execute(select(MarketplaceConversation).where(MarketplaceConversation.vendeur_id == u.id)
                                 .order_by(MarketplaceConversation.maj_le.desc()))).scalars().all()
        publiques = await boutiques_publiques(db, {u.id})
        clients = await _clients(db, u.id) if rows else {}
        actif = await chat_actif(db, u.id)
        return {"items": [await _conv_json(db, c, "vendeur", publiques, clients, {u.id} if actif else set()) for c in rows],
                "non_lus": sum(c.non_lus_vendeur or 0 for c in rows), "messagerie": actif}

    @api.get("/marketplace/conversations/{cid}/messages")
    async def conversation_messages(cid: str, apres: str = Query("", max_length=40), db: AsyncSession = Depends(get_db)):
        """Messages d'une conversation (client ou vendeur). `apres` : horodatage ISO pour ne lire que les nouveaux."""
        u = await _utilisateur(db)
        c, role = await _conversation(db, cid, u)
        req = select(MarketplaceMessage).where(MarketplaceMessage.conversation_id == c.id)
        if apres:
            try:
                req = req.where(MarketplaceMessage.cree_le > datetime.fromisoformat(apres))
            except ValueError:
                raise HTTPException(422, "Paramètre « apres » invalide.")
        msgs = (await db.execute(req.order_by(MarketplaceMessage.cree_le).limit(500))).scalars().all()
        if role == "vendeur" and c.non_lus_vendeur:
            c.non_lus_vendeur = 0
            await db.commit()
        elif role == "client" and c.non_lus_client:
            c.non_lus_client = 0
            await db.commit()
        publiques = await boutiques_publiques(db, {c.vendeur_id})
        clients = await _clients(db, c.vendeur_id) if role == "vendeur" else None
        return {"conversation": await _conv_json(db, c, role, publiques, clients),
                "items": [_msg_json(m, u.id) for m in msgs]}

    @api.post("/marketplace/conversations/{cid}/messages")
    async def conversation_repondre(cid: str, body: MessageIn, db: AsyncSession = Depends(get_db)):
        u = await _utilisateur(db)
        c, role = await _conversation(db, cid, u)
        if not await chat_actif(db, c.vendeur_id):
            raise HTTPException(403, "La messagerie directe de cette boutique n'est pas active."
                                + (" Demandez son activation dans votre espace vendeur." if role == "vendeur" else ""))
        if role == "client":
            await exiger_email_verifie(db, u)
        m = await _ajouter(db, c, u, role, body.texte)
        await db.commit()
        return _msg_json(m, u.id)
