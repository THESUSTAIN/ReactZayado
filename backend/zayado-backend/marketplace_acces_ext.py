"""Profils de la Marketplace (CLIENT / VENDEUR / ADMIN) rattachés à l'identité Zayado unique.

Principes (séparation identité / profils / permissions) :
  • identité  : le compte Zayado (`users`), le même pour App, Admin, Entreprise et Marketplace ;
  • profils   : la table `marketplace_profils`, propre à la Marketplace. L'activer ne modifie JAMAIS `users.role`
                (les rôles de l'App restent ceux de l'App) ;
  • permissions : calculées ici, côté serveur, à partir des profils relus en base — jamais à partir de ce que
                envoie l'interface.

CLIENT  : créé automatiquement à la première visite connectée (GET /api/marketplace/moi).
VENDEUR : sur demande (onboarding complet), validé par un administrateur Marketplace, ou attribué / révoqué
          directement par lui (journalisé). Les comptes déjà vendeurs de l'App (role « vendeur ») reçoivent un profil
          vendeur actif ; une suspension ou une révocation Marketplace s'applique à eux aussi, sans toucher users.role.
ADMIN   : jamais automatique. Accordé et retiré par un AUTRE administrateur Marketplace, uniquement à un
          administrateur central, et journalisé. Il faut les DEUX : administrateur central ET autorisation
          Marketplace ; retirer l'un retire l'accès. Protections : personne ne retire son propre rôle, et le dernier
          administrateur Marketplace ne peut pas être retiré. Amorçage : tant qu'il n'existe AUCUN administrateur
          Marketplace, un administrateur central peut accorder le premier rôle (à lui-même ou à un autre).
"""

import logging
import os
import re
from datetime import datetime
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, DateTime, String, Text, column, func, or_, select, table
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle import evenements
from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import new_uuid, utcnow

from verification_email_ext import email_verifie, exiger_email_verifie

log = logging.getLogger("zayado.marketplace.acces")

STATUTS_VENDEUR = ("aucun", "demande", "actif", "refuse", "suspendu", "revoque")
# Décision Marketplace qui l'emporte sur l'ancien rôle « vendeur » de l'App (rôle de l'App inchangé).
STATUTS_FERMES = ("suspendu", "revoque")

PERMISSIONS_CLIENT = ("catalogue.consulter", "panier.gerer", "commande.passer", "commande.suivre",
                      "favoris.gerer", "compte.gerer")
PERMISSIONS_VENDEUR = ("boutique.gerer", "produits.gerer", "stock.gerer", "commandes_vendeur.consulter",
                       "commandes_vendeur.expedier", "ventes.consulter", "commissions.consulter",
                       "reversements.demander")
PERMISSIONS_ADMIN = ("clients.gerer", "vendeurs.moderer", "produits.moderer", "commandes.superviser",
                     "finances.superviser", "journal.consulter")

# Champs de la boutique (mêmes clés que l'espace vendeur de l'App : VendorProfile.data).
CHAMPS_BOUTIQUE = ("nom_boutique", "description", "email_contact", "telephone", "siret", "site", "adresse",
                   "ville", "code_postal", "conditions_acceptees")


class MarketplaceProfil(Base):
    __tablename__ = "marketplace_profils"
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    client_actif: Mapped[bool] = mapped_column(Boolean, default=True)
    client_depuis: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    vendeur_statut: Mapped[str] = mapped_column(String(20), default="aucun")
    vendeur_demande_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    vendeur_decide_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    vendeur_decide_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    vendeur_motif: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    admin: Mapped[bool] = mapped_column(Boolean, default=False)
    admin_accorde_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    admin_accorde_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    origine: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)   # app, marketplace, google, facebook…
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MarketplaceJournal(Base):
    """Actions sensibles : décisions vendeurs, attribution / retrait du rôle administrateur Marketplace."""
    __tablename__ = "marketplace_journal"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    auteur_id: Mapped[str] = mapped_column(String(36), index=True)
    action: Mapped[str] = mapped_column(String(40))
    cible_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# ─────────────── Fonctions partagées par les modules de la Marketplace (import direct, même contexte) ───────────────

def emails_admin() -> set:
    return {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}


def est_admin_central(user) -> bool:
    """Administrateur Zayado (rôle en base ou liste blanche ADMIN_EMAILS) — même règle que le reste du backend."""
    return bool(user and not getattr(user, "bloque", False)
                and (user.role == "admin" or (user.email or "").lower() in emails_admin()))


async def lire_profil(db: AsyncSession, uid: str) -> Optional[MarketplaceProfil]:
    return await db.get(MarketplaceProfil, uid)


async def assurer_profil(db: AsyncSession, user, origine: str = "marketplace") -> MarketplaceProfil:
    """Profil CLIENT créé automatiquement (règle A). Un vendeur existant de l'App devient vendeur actif."""
    p = await db.get(MarketplaceProfil, user.id)
    if p is None:
        maintenant = utcnow()
        p = MarketplaceProfil(user_id=user.id, client_actif=True, client_depuis=maintenant, admin=False,
                              vendeur_statut="actif" if user.role == "vendeur" else "aucun",
                              origine=origine[:30], cree_le=maintenant, maj_le=maintenant)
        if user.role == "vendeur":
            p.vendeur_decide_le, p.vendeur_motif = maintenant, "Vendeur existant de Zayado App"
        db.add(p)
        await db.flush()
    # Un accès CLIENT retiré par un administrateur Marketplace n'est JAMAIS rétabli automatiquement.
    return p


async def vendeur_actif(db: AsyncSession, user) -> bool:
    """Accès à l'espace vendeur : ancien rôle (inchangé) OU profil vendeur Marketplace validé."""
    if not user or getattr(user, "bloque", False):
        return False
    if user.role == "admin":   # les administrateurs centraux gardent l'accès à l'espace vendeur (décision 2026-12-05)
        return True
    p = await db.get(MarketplaceProfil, user.id)
    if p and p.vendeur_statut in STATUTS_FERMES:
        return False
    return user.role == "vendeur" or bool(p and p.vendeur_statut == "actif")


async def admin_marketplace(db: AsyncSession, user) -> bool:
    """Administrateur Marketplace = administrateur central ET autorisation Marketplace explicite (relus en base)."""
    if not est_admin_central(user):
        return False
    p = await db.get(MarketplaceProfil, user.id)
    return bool(p and p.admin)


def permissions(user, p: Optional[MarketplaceProfil], admin_mp: bool) -> list:
    res = list(PERMISSIONS_CLIENT) if (p is None or p.client_actif) else []
    ferme = bool(p and p.vendeur_statut in STATUTS_FERMES)
    if user.role == "admin" or (p and p.vendeur_statut == "actif") or (user.role == "vendeur" and not ferme):
        res += PERMISSIONS_VENDEUR
    if admin_mp:
        res += PERMISSIONS_ADMIN
    return res


def statut_vendeur(user, p: Optional[MarketplaceProfil]) -> str:
    if p and p.vendeur_statut in ("suspendu", "refuse", "demande", "actif", "revoque"):
        return p.vendeur_statut
    return "actif" if user.role in ("vendeur", "admin") else "aucun"


async def nombre_admins_marketplace(db: AsyncSession, User) -> int:
    """Administrateurs Marketplace EFFECTIFS (autorisation + toujours administrateur central, non suspendu)."""
    rows = (await db.execute(select(MarketplaceProfil, User).join(User, User.id == MarketplaceProfil.user_id)
                             .where(MarketplaceProfil.admin.is_(True)))).all()
    return sum(1 for _, u in rows if est_admin_central(u))


def tableaux_de_bord(user, p: Optional[MarketplaceProfil], admin_mp: bool) -> list:
    """Profils activés et leur tableau de bord : la bascule de l'interface ne propose que ceux-là.
    Depuis l'unification (2026-12-07), les trois espaces vivent dans la Marketplace elle-même (même domaine)."""
    res = []
    if p is None or p.client_actif:
        res.append({"profil": "client", "libelle": "Client", "espace": "marketplace", "chemin": "/espace-client"})
    if statut_vendeur(user, p) == "actif" or user.role == "admin":
        res.append({"profil": "vendeur", "libelle": "Vendeur", "espace": "marketplace", "chemin": "/espace-vendeur"})
    if admin_mp:
        res.append({"profil": "admin", "libelle": "Administrateur", "espace": "marketplace", "chemin": "/espace-admin"})
    return res


async def journaliser(db: AsyncSession, auteur_id: str, action: str, cible_id: Optional[str], detail: str = "") -> None:
    db.add(MarketplaceJournal(auteur_id=auteur_id, action=action[:40], cible_id=cible_id, detail=(detail or "")[:2000]))


# Lecture seule, pour la vue d'administration : tables d'autres modules désignées par leur nom (aucune dépendance
# de code vers les commandes, l'espace vendeur ou l'espace Entreprise).
_LIGNES = table("marketplace_lignes", column("id"), column("commande_id"), column("acheteur_id"), column("vendeur_id"),
                column("payee_le"))
_PRODUITS = table("vendor_products", column("id"), column("user_id"))
_MEMBRES_ENTREPRISE = table("ent_membres", column("id"), column("user_id"), column("statut"))

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def install_marketplace_acces(g: dict) -> None:
    api = g["api"]
    User, VendorProfile = g["User"], g["VendorProfile"]

    async def _compte_cree(db=None, user=None, origine: str = "", **_):
        if db is not None and user is not None:
            await assurer_profil(db, user, origine=origine or "marketplace")

    evenements.abonner("compte.cree", _compte_cree)

    async def _compte(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous avec votre compte Zayado.")
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(401, "Session invalide.")
        if getattr(u, "bloque", False):
            raise HTTPException(403, "Votre compte est suspendu. Écrivez à contact@zayado.net si vous pensez que c'est une erreur.")
        return u

    async def _exiger_admin_mp(db: AsyncSession):
        u = await _compte(db)
        if not await admin_marketplace(db, u):
            raise HTTPException(403, "Réservé aux administrateurs de la Marketplace.")
        return u

    async def _exiger_admin_central(db: AsyncSession):
        u = await _compte(db)
        if not est_admin_central(u):
            raise HTTPException(403, "Réservé aux administrateurs Zayado.")
        return u

    async def _boutique(db: AsyncSession, uid: str) -> dict:
        row = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == uid))).scalar_one_or_none()
        d = (row.data if row else None) or {}
        return {k: d.get(k, False if k == "conditions_acceptees" else "") for k in CHAMPS_BOUTIQUE}

    async def _etat(db: AsyncSession, u) -> dict:
        p = await assurer_profil(db, u)
        admin_mp = await admin_marketplace(db, u)
        return {
            "compte": {"id": u.id, "email": u.email, "email_verifie": await email_verifie(db, u)},
            "profils": {"client": bool(p.client_actif), "vendeur": statut_vendeur(u, p), "admin": admin_mp,
                        "admin_central": est_admin_central(u)},
            "vendeur": {"demande_le": p.vendeur_demande_le.isoformat() if p.vendeur_demande_le else None,
                        "motif": p.vendeur_motif if p.vendeur_statut in ("refuse", "suspendu") else None},
            "permissions": permissions(u, p, admin_mp),
            "tableaux_de_bord": tableaux_de_bord(u, p, admin_mp),
            "boutique": await _boutique(db, u.id),
        }

    # ══════════ Compte connecté ══════════
    @api.get("/marketplace/moi")
    async def marketplace_moi(db: AsyncSession = Depends(get_db)):
        """Profils et permissions effectives du compte connecté. Crée le profil CLIENT au premier passage."""
        u = await _compte(db)
        etat = await _etat(db, u)
        await db.commit()
        return etat

    class DemandeVendeurIn(BaseModel):
        nom_boutique: str = Field(min_length=2, max_length=80)
        description: str = Field(min_length=20, max_length=2000)
        email_contact: str = Field(min_length=5, max_length=160)
        telephone: str = Field(default="", max_length=30)
        siret: str = Field(default="", max_length=20)
        site: str = Field(default="", max_length=200)
        adresse: str = Field(min_length=4, max_length=200)
        ville: str = Field(min_length=2, max_length=80)
        code_postal: str = Field(min_length=4, max_length=10)
        conditions_acceptees: bool

    @api.post("/marketplace/vendeur/demande")
    async def marketplace_demande_vendeur(body: DemandeVendeurIn, db: AsyncSession = Depends(get_db)):
        """Onboarding vendeur : enregistre la boutique et demande la validation. Le profil CLIENT est conservé."""
        u = await _compte(db)
        await exiger_email_verifie(db, u)
        if not body.conditions_acceptees:
            raise HTTPException(422, "Acceptez le contrat vendeur pour continuer.")
        if not _EMAIL.match(body.email_contact.strip()):
            raise HTTPException(422, "E-mail de contact invalide.")
        siret = re.sub(r"\s", "", body.siret)
        if siret and not re.fullmatch(r"\d{14}", siret):
            raise HTTPException(422, "Le SIRET comporte 14 chiffres.")
        p = await assurer_profil(db, u)
        statut = statut_vendeur(u, p)
        if statut == "suspendu":
            raise HTTPException(403, "Votre boutique est suspendue : contactez l'équipe Zayado.")
        donnees = {k: (getattr(body, k).strip() if isinstance(getattr(body, k), str) else getattr(body, k))
                   for k in CHAMPS_BOUTIQUE}
        donnees["siret"] = siret
        row = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == u.id))).scalar_one_or_none()
        if row is None:
            row = VendorProfile(user_id=u.id, data={})
            db.add(row)
        row.data = {**(row.data or {}), **donnees}
        if statut != "actif":
            p.vendeur_statut, p.vendeur_demande_le, p.vendeur_motif = "demande", utcnow(), None
        p.maj_le = utcnow()
        await db.commit()
        return await _etat(db, u)

    # ══════════ Administration de la Marketplace ══════════
    @api.get("/admin/marketplace/vendeurs")
    async def admin_mp_vendeurs(statut: str = "demande", db: AsyncSession = Depends(get_db)):
        await _exiger_admin_mp(db)
        q = select(MarketplaceProfil, User).join(User, User.id == MarketplaceProfil.user_id)
        if statut in STATUTS_VENDEUR:
            q = q.where(MarketplaceProfil.vendeur_statut == statut)
        rows = (await db.execute(q.order_by(MarketplaceProfil.maj_le.desc()).limit(300))).all()
        return {"items": [{"user_id": u.id, "email": u.email, "statut": p.vendeur_statut,
                           "demande_le": p.vendeur_demande_le.isoformat() if p.vendeur_demande_le else None,
                           "decide_le": p.vendeur_decide_le.isoformat() if p.vendeur_decide_le else None,
                           "motif": p.vendeur_motif, "boutique": await _boutique(db, u.id)} for p, u in rows]}

    class DecisionIn(BaseModel):
        decision: str
        motif: str = Field(default="", max_length=500)

    # attribuer / revoquer : décision directe d'un administrateur Marketplace (sans demande préalable du compte).
    TRANSITIONS = {"valider": ({"demande", "refuse"}, "actif"), "refuser": ({"demande"}, "refuse"),
                   "suspendre": ({"actif"}, "suspendu"), "reactiver": ({"suspendu"}, "actif"),
                   "attribuer": ({"aucun", "demande", "refuse", "revoque"}, "actif"),
                   "revoquer": ({"actif", "suspendu", "demande"}, "revoque")}
    MOTIF_OBLIGATOIRE = ("refuser", "suspendre", "revoquer")

    @api.post("/admin/marketplace/vendeurs/{uid}/decision")
    async def admin_mp_decision(uid: str, body: DecisionIn, db: AsyncSession = Depends(get_db)):
        auteur = await _exiger_admin_mp(db)
        if body.decision not in TRANSITIONS:
            raise HTTPException(422, "Décision inconnue.")
        if body.decision in MOTIF_OBLIGATOIRE and not body.motif.strip():
            raise HTTPException(422, "Un motif est obligatoire : il est communiqué au vendeur.")
        cible = await db.get(User, uid)
        if cible is None:
            raise HTTPException(404, "Compte introuvable.")
        if getattr(cible, "bloque", False) and body.decision in ("valider", "attribuer", "reactiver"):
            raise HTTPException(409, "Ce compte Zayado est suspendu : rétablissez-le d'abord.")
        p = await assurer_profil(db, cible)
        depuis, vers = TRANSITIONS[body.decision]
        actuel = statut_vendeur(cible, p)   # statut effectif (un vendeur de l'App sans décision Marketplace est « actif »)
        if actuel not in depuis:
            raise HTTPException(409, f"Décision impossible depuis le statut « {actuel} ».")
        p.vendeur_statut, p.vendeur_decide_le, p.vendeur_decide_par = vers, utcnow(), auteur.id
        p.vendeur_motif, p.maj_le = body.motif.strip() or None, utcnow()
        await journaliser(db, auteur.id, f"vendeur.{body.decision}", uid, body.motif.strip())
        await db.commit()
        log.info("Marketplace : vendeur %s → %s", uid, vers)
        return {"ok": True, "statut": vers}

    # ── Accès CLIENT : retrait / rétablissement par un administrateur Marketplace. L'identité centrale, les rôles de
    # l'App et le profil VENDEUR ne sont pas touchés (une boutique se suspend à part, ci-dessus).
    @api.get("/admin/marketplace/clients")
    async def admin_mp_clients(q: str = "", db: AsyncSession = Depends(get_db)):
        await _exiger_admin_mp(db)
        req = select(MarketplaceProfil, User).join(User, User.id == MarketplaceProfil.user_id)
        terme = q.strip().lower()[:120]
        if terme:
            req = req.where(User.email.contains(terme))
        else:
            req = req.where(MarketplaceProfil.client_actif.is_(False))   # sans recherche : les accès retirés
        rows = (await db.execute(req.order_by(User.email).limit(100))).all()
        return {"items": [{"user_id": u.id, "email": u.email, "client_actif": bool(p.client_actif),
                           "vendeur": statut_vendeur(u, p), "depuis": p.client_depuis.isoformat() if p.client_depuis else None,
                           "origine": p.origine} for p, u in rows]}

    class AccesClientIn(BaseModel):
        actif: bool
        motif: str = Field(default="", max_length=500)

    @api.put("/admin/marketplace/clients/{uid}")
    async def admin_mp_acces_client(uid: str, body: AccesClientIn, db: AsyncSession = Depends(get_db)):
        auteur = await _exiger_admin_mp(db)
        if not body.actif and not body.motif.strip():
            raise HTTPException(422, "Un motif est obligatoire pour retirer l'accès.")
        if uid == auteur.id and not body.actif:
            raise HTTPException(409, "Vous ne pouvez pas retirer votre propre accès.")
        cible = await db.get(User, uid)
        if cible is None:
            raise HTTPException(404, "Compte introuvable.")
        p = await assurer_profil(db, cible)
        if bool(p.client_actif) != body.actif:
            p.client_actif, p.maj_le = body.actif, utcnow()
            if body.actif:
                p.client_depuis = utcnow()
            await journaliser(db, auteur.id, "client.retabli" if body.actif else "client.retire", uid, body.motif.strip())
        await db.commit()
        return {"ok": True, "client_actif": bool(p.client_actif)}

    @api.get("/admin/marketplace/administrateurs")
    async def admin_mp_admins(db: AsyncSession = Depends(get_db)):
        """Administrateurs centraux et leur autorisation Marketplace (consultable par tout administrateur central)."""
        moi = await _exiger_admin_central(db)
        centraux = (await db.execute(select(User).where((User.role == "admin") | (User.email.in_(sorted(emails_admin()))))
                                     .order_by(User.email))).scalars().all()
        res = []
        for u in centraux:
            p = await db.get(MarketplaceProfil, u.id)
            res.append({"user_id": u.id, "email": u.email, "admin_marketplace": bool(p and p.admin),
                        "accorde_le": p.admin_accorde_le.isoformat() if p and p.admin_accorde_le else None,
                        "moi": u.id == moi.id})
        nb = sum(1 for a in res if a["admin_marketplace"])
        moi_admin = any(a["moi"] and a["admin_marketplace"] for a in res)
        return {"items": res, "nombre_admins": nb, "amorcage": nb == 0, "je_peux_gerer": moi_admin or nb == 0}

    class AdminMpIn(BaseModel):
        admin: bool

    @api.put("/admin/marketplace/administrateurs/{uid}")
    async def admin_mp_accorder(uid: str, body: AdminMpIn, db: AsyncSession = Depends(get_db)):
        """Accorde ou retire le rôle ADMIN Marketplace, par un AUTRE administrateur Marketplace et seulement à un
        administrateur central. Jamais de retrait de son propre rôle, jamais du dernier administrateur.
        Amorçage : sans aucun administrateur Marketplace, un administrateur central accorde le premier rôle."""
        auteur = await _exiger_admin_central(db)
        cible = await db.get(User, uid)
        if cible is None:
            raise HTTPException(404, "Compte introuvable.")
        if body.admin and not est_admin_central(cible):
            raise HTTPException(409, "Seul un administrateur Zayado peut recevoir le rôle administrateur Marketplace.")
        p = await assurer_profil(db, cible, origine="admin")
        if bool(p.admin) == body.admin:
            await db.commit()
            return {"ok": True, "admin_marketplace": body.admin}
        nb_admins = await nombre_admins_marketplace(db, User)
        amorcage = body.admin and nb_admins == 0
        if not amorcage:
            if not await admin_marketplace(db, auteur):
                raise HTTPException(403, "Seul un administrateur de la Marketplace peut attribuer ou retirer ce rôle.")
            if cible.id == auteur.id:
                raise HTTPException(409, "Un autre administrateur de la Marketplace doit faire ce changement pour vous.")
        if not body.admin and est_admin_central(cible) and nb_admins <= 1:
            raise HTTPException(409, "Impossible de retirer le dernier administrateur de la Marketplace.")
        p.admin = body.admin
        p.admin_accorde_par, p.admin_accorde_le = (auteur.id, utcnow()) if body.admin else (None, None)
        p.maj_le = utcnow()
        await journaliser(db, auteur.id, ("admin.amorcage" if amorcage else "admin.accorde") if body.admin else "admin.retire",
                          uid, cible.email)
        await db.commit()
        log.info("Marketplace : rôle administrateur %s pour %s", "accordé" if body.admin else "retiré", uid)
        return {"ok": True, "admin_marketplace": body.admin}

    # ══════════ Utilisateurs Marketplace : vue unifiée (identité, profils, boutique, activité, droits) ══════════
    def _iso(d):
        # Colonnes lues sans type (tables d'autres modules) : SQLite peut renvoyer une chaîne.
        return d.isoformat() if hasattr(d, "isoformat") else (str(d) if d else None)

    async def _activite(db: AsyncSession, uids: list) -> dict:
        """Commandes payées (acheteur), ventes payées et produits (vendeur) : compteurs groupés, trois requêtes."""
        res = {u: {"commandes": 0, "ventes": 0, "produits": 0, "derniere_commande": None} for u in uids}
        if not uids:
            return res
        L, P = _LIGNES.c, _PRODUITS.c
        achats = select(L.acheteur_id, func.count(func.distinct(L.commande_id)), func.max(L.payee_le)).select_from(_LIGNES)             .where(L.acheteur_id.in_(uids), L.payee_le.is_not(None)).group_by(L.acheteur_id)
        for acheteur, nb, derniere in (await db.execute(achats)).all():
            res[acheteur].update(commandes=int(nb or 0), derniere_commande=_iso(derniere))
        ventes = select(L.vendeur_id, func.count(L.id)).select_from(_LIGNES)             .where(L.vendeur_id.in_(uids), L.payee_le.is_not(None)).group_by(L.vendeur_id)
        for vendeur, nb in (await db.execute(ventes)).all():
            res[vendeur]["ventes"] = int(nb or 0)
        produits = select(P.user_id, func.count(P.id)).select_from(_PRODUITS).where(P.user_id.in_(uids)).group_by(P.user_id)
        for vendeur, nb in (await db.execute(produits)).all():
            res[vendeur]["produits"] = int(nb or 0)
        return res

    def _profils(u, p) -> dict:
        return {"client": bool(p.client_actif) if p else True, "vendeur": statut_vendeur(u, p),
                "admin": bool(p and p.admin and est_admin_central(u)), "admin_central": est_admin_central(u),
                "visite_marketplace": p is not None}

    FILTRES = ("tous", "client", "client_retire", "vendeur", "vendeur_demande", "vendeur_suspendu", "admin")

    @api.get("/admin/marketplace/utilisateurs")
    async def admin_mp_utilisateurs(q: str = "", profil: str = "tous", page: int = 1, db: AsyncSession = Depends(get_db)):
        """Utilisateurs de la Marketplace (profil créé) ; une recherche par e-mail trouve aussi les comptes Zayado qui
        n'y sont pas encore venus (pour leur attribuer un profil VENDEUR, par exemple)."""
        await _exiger_admin_mp(db)
        if profil not in FILTRES:
            raise HTTPException(422, "Filtre inconnu.")
        terme = q.strip().lower()[:120]
        req = select(User, MarketplaceProfil).outerjoin(MarketplaceProfil, MarketplaceProfil.user_id == User.id)
        if terme:
            req = req.where(User.email.contains(terme))
        elif profil == "tous":
            req = req.where(MarketplaceProfil.user_id.is_not(None))
        vendeur_actif_sql = or_(MarketplaceProfil.vendeur_statut == "actif",
                                (User.role.in_(("vendeur", "admin"))) & ~func.coalesce(MarketplaceProfil.vendeur_statut, "aucun").in_(STATUTS_FERMES))
        conditions = {
            "client": or_(MarketplaceProfil.client_actif.is_(True), MarketplaceProfil.user_id.is_(None)),
            "client_retire": MarketplaceProfil.client_actif.is_(False),
            "vendeur": vendeur_actif_sql,
            "vendeur_demande": MarketplaceProfil.vendeur_statut == "demande",
            "vendeur_suspendu": MarketplaceProfil.vendeur_statut.in_(STATUTS_FERMES),
            "admin": MarketplaceProfil.admin.is_(True),
        }
        if profil in conditions:
            req = req.where(conditions[profil])
        total = (await db.execute(select(func.count()).select_from(req.subquery()))).scalar_one()
        page = max(1, min(page, 10000))
        rows = (await db.execute(req.order_by(User.email).offset((page - 1) * 50).limit(50))).all()
        activite = await _activite(db, [u.id for u, _ in rows])
        items = []
        for u, p in rows:
            boutique = await _boutique(db, u.id)
            items.append({"user_id": u.id, "email": u.email, "role_app": u.role, "bloque": bool(getattr(u, "bloque", False)),
                          "cree_le": _iso(u.created_at), "derniere_connexion": _iso(getattr(u, "derniere_connexion", None)),
                          "profils": _profils(u, p), "origine": p.origine if p else None,
                          "boutique": boutique.get("nom_boutique") or "", "activite": activite[u.id]})
        return {"items": items, "total": total, "page": page, "par_page": 50}

    @api.get("/admin/marketplace/utilisateurs/{uid}")
    async def admin_mp_utilisateur(uid: str, db: AsyncSession = Depends(get_db)):
        auteur = await _exiger_admin_mp(db)
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(404, "Compte introuvable.")
        p = await db.get(MarketplaceProfil, uid)
        from identite_federee_ext import IdentiteExterne
        liaisons = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.user_id == uid))).scalars().all()
        m = _MEMBRES_ENTREPRISE.c
        entreprise = (await db.execute(select(func.count(m.id)).select_from(_MEMBRES_ENTREPRISE)
                                       .where(m.user_id == uid, m.statut == "actif"))).scalar_one() > 0
        emails = {x.id: x.email for x in (await db.execute(select(User).where(User.id.in_(
            {i for i in (p.vendeur_decide_par if p else None, p.admin_accorde_par if p else None) if i})))).scalars()}
        journal = (await db.execute(select(MarketplaceJournal).where(MarketplaceJournal.cible_id == uid)
                                    .order_by(MarketplaceJournal.cree_le.desc()).limit(50))).scalars().all()
        auteurs = {x.id: x.email for x in (await db.execute(select(User).where(User.id.in_({j.auteur_id for j in journal})))).scalars()} if journal else {}
        profils = _profils(u, p)
        statut = profils["vendeur"]
        nb_admins = await nombre_admins_marketplace(db, User)
        if profils["admin"]:
            admin_action = ({"action": None, "raison": "Un autre administrateur de la Marketplace doit retirer votre rôle."} if uid == auteur.id
                            else {"action": None, "raison": "Dernier administrateur de la Marketplace."} if nb_admins <= 1
                            else {"action": "retirer", "raison": ""})
        else:
            admin_action = ({"action": "accorder", "raison": ""} if profils["admin_central"]
                            else {"action": None, "raison": "Réservé aux administrateurs Zayado (console Admin)."})
        return {
            "identite": {"id": u.id, "email": u.email, "role_app": u.role, "bloque": bool(getattr(u, "bloque", False)),
                         "bloque_motif": getattr(u, "bloque_motif", None), "cree_le": _iso(u.created_at),
                         "derniere_connexion": _iso(getattr(u, "derniere_connexion", None)),
                         "email_verifie": await email_verifie(db, u),
                         "applications": {"app": True, "admin": est_admin_central(u), "entreprise": bool(entreprise),
                                          "marketplace": p is not None},
                         "identites_externes": [{"fournisseur": x.fournisseur, "email": x.email, "depuis": x.cree_ts} for x in liaisons]},
            "profils": profils,
            "client": {"depuis": _iso(p.client_depuis) if p else None, "origine": p.origine if p else None},
            "vendeur": {"statut": statut, "demande_le": _iso(p.vendeur_demande_le) if p else None,
                        "decide_le": _iso(p.vendeur_decide_le) if p else None,
                        "decide_par": emails.get(p.vendeur_decide_par) if p else None, "motif": p.vendeur_motif if p else None,
                        "role_app_vendeur": u.role == "vendeur",
                        # Décision du 2026-12-05 : les administrateurs Zayado gardent toujours l'accès à l'espace vendeur.
                        "acces_automatique": u.role == "admin"},
            "admin": {"accorde_le": _iso(p.admin_accorde_le) if p else None,
                      "accorde_par": emails.get(p.admin_accorde_par) if p else None},
            "boutique": await _boutique(db, uid),
            "activite": (await _activite(db, [uid]))[uid],
            "actions": {"vendeur": [d for d, (depuis, _) in TRANSITIONS.items() if statut in depuis],
                        "client": None if uid == auteur.id and profils["client"] else ("retirer" if profils["client"] else "retablir"),
                        "admin": admin_action},
            "journal": [{"id": j.id, "action": j.action, "auteur": auteurs.get(j.auteur_id, j.auteur_id), "detail": j.detail,
                         "le": _iso(j.cree_le)} for j in journal],
        }

    @api.get("/admin/marketplace/journal")
    async def admin_mp_journal(db: AsyncSession = Depends(get_db)):
        await _exiger_admin_mp(db)
        rows = (await db.execute(select(MarketplaceJournal).order_by(MarketplaceJournal.cree_le.desc()).limit(200))).scalars().all()
        auteurs = {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_({r.auteur_id for r in rows} | {r.cible_id for r in rows if r.cible_id})))).scalars()} if rows else {}
        return {"items": [{"id": r.id, "action": r.action, "auteur": auteurs.get(r.auteur_id, r.auteur_id),
                           "cible": auteurs.get(r.cible_id, r.cible_id), "detail": r.detail,
                           "le": r.cree_le.isoformat() if r.cree_le else None} for r in rows]}
