"""Prise de rendez-vous pour les services de la Marketplace (2026-12-06).

Principe :
  • Le vendeur a UN agenda (toutes ses boutiques) : plages hebdomadaires (`marketplace_disponibilites`, heure locale
    MARKETPLACE_FUSEAU, défaut Europe/Paris) et absences (`marketplace_absences`).
  • Un service réservable en ligne (`service.rdv` = vrai, durée obligatoire) propose des créneaux de sa durée, à partir
    de `delai_heures` (prévenance) et jusqu'à `horizon_jours`.
  • Le client choisit un créneau : un rendez-vous « en_attente » le bloque 30 minutes, le temps de payer. La commande
    Marketplace porte le rendez-vous (`rendez_vous_id` sur la ligne) ; au paiement il devient « confirme », à l'échec
    ou à l'annulation du paiement il est « annule » et le créneau se libère. Un service réservable ne s'achète pas
    sans créneau.
  • Le vendeur annule (motif obligatoire) ou marque « realise » ; le client annule un rendez-vous en attente, ou
    confirmé tant que la prévenance n'est pas dépassée. Pas de remboursement automatique : le vendeur est prévenu.
"""

import json
import logging
import os
import re
import uuid
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, Integer, String, Text, column, select, table
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import vendeur_actif
from marketplace_offre_ext import boutique_du_produit, boutiques_publiques, normaliser_type
from verification_email_ext import exiger_email_verifie

log = logging.getLogger("zayado.marketplace.rdv")

STATUTS_RDV = ("en_attente", "confirme", "annule", "realise")
MINUTES_RESERVATION = 30          # durée de blocage d'un créneau le temps de payer
PLAGES_MAX = 60
JOURS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
_HEURE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def fuseau() -> ZoneInfo:
    try:
        return ZoneInfo(os.environ.get("MARKETPLACE_FUSEAU") or "Europe/Paris")
    except Exception:  # noqa: BLE001 — valeur invalide : on garde Paris plutôt que de casser l'agenda
        return ZoneInfo("Europe/Paris")


def _id() -> str:
    return str(uuid.uuid4())


def _utc(d: Optional[datetime]) -> Optional[datetime]:
    """Les bases renvoient parfois des dates sans fuseau : elles sont en UTC."""
    if d is None:
        return None
    return d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d.astimezone(timezone.utc)


def _iso(d: Optional[datetime]) -> Optional[str]:
    return _utc(d).isoformat() if d else None


def _minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


# ═══════════════════════════════ Tables ═══════════════════════════════

class MarketplaceDisponibilite(Base):
    __tablename__ = "marketplace_disponibilites"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    jour: Mapped[int] = mapped_column(Integer)              # 0 = lundi … 6 = dimanche
    debut: Mapped[str] = mapped_column(String(5))           # « 09:00 », heure locale
    fin: Mapped[str] = mapped_column(String(5))


class MarketplaceAbsence(Base):
    __tablename__ = "marketplace_absences"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    debut: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    fin: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    motif: Mapped[str] = mapped_column(String(200), default="")


class MarketplaceRendezVous(Base):
    __tablename__ = "marketplace_rendez_vous"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
    client_id: Mapped[str] = mapped_column(String(36), index=True)
    produit_id: Mapped[str] = mapped_column(String(36), index=True)
    boutique: Mapped[str] = mapped_column(String(160), default="")
    titre: Mapped[str] = mapped_column(String(255), default="")
    modalite: Mapped[str] = mapped_column(String(20), default="")
    debut: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    fin: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    statut: Mapped[str] = mapped_column(String(20), default="en_attente", index=True)
    expire_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    commande_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    note_client: Mapped[str] = mapped_column(Text, default="")
    motif_annulation: Mapped[str] = mapped_column(String(500), default="")
    annule_par: Mapped[str] = mapped_column(String(10), default="")       # client | vendeur | paiement
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


def bloque_le_creneau(r: MarketplaceRendezVous, maintenant: datetime) -> bool:
    if r.statut in ("confirme", "realise"):
        return True
    return r.statut == "en_attente" and r.expire_le is not None and _utc(r.expire_le) > maintenant


def rdv_json(r: MarketplaceRendezVous, vue: str = "client") -> dict:
    tz = fuseau()
    out = {"id": r.id, "produit_id": r.produit_id, "titre": r.titre, "boutique": r.boutique, "modalite": r.modalite,
           "debut": _iso(r.debut), "fin": _iso(r.fin),
           "debut_local": _utc(r.debut).astimezone(tz).strftime("%d/%m/%Y %H:%M"),
           "statut": r.statut, "expire_le": _iso(r.expire_le), "commande_id": r.commande_id,
           "note_client": r.note_client or "", "motif_annulation": r.motif_annulation or "", "annule_par": r.annule_par or ""}
    if vue == "vendeur":
        out["client_id"] = r.client_id
    return out


_COMMANDES = table("commerce_orders", column("id"), column("metadata_json", JSON))


async def _noms_clients(db: AsyncSession, commandes: set) -> dict:
    """Nom affichable du client (« Prénom N. ») tiré de l'adresse de sa commande ; jamais son e-mail."""
    if not commandes:
        return {}
    res = {}
    for cid, meta in (await db.execute(select(_COMMANDES.c.id, _COMMANDES.c.metadata_json)
                                       .where(_COMMANDES.c.id.in_(commandes)))).all():
        if isinstance(meta, str):
            try:
                meta = json.loads(meta)
            except ValueError:
                meta = {}
        nom = (((meta or {}).get("adresse") or {}).get("nom") or "").strip()
        if nom:
            parties = nom.split()
            res[cid] = parties[0] + (f" {parties[-1][0]}." if len(parties) > 1 else "")
    return res


# ── Appelés par les commandes (marketplace_commandes_ext) ──
async def rdv_pour_commande(db: AsyncSession, rid: str, client_id: str, produit_id: str) -> MarketplaceRendezVous:
    """Vérifie qu'un rendez-vous peut être payé dans une nouvelle commande ; prolonge son blocage le temps du paiement."""
    r = await db.get(MarketplaceRendezVous, rid)
    maintenant = utcnow()
    if r is None or r.client_id != client_id or r.produit_id != produit_id:
        raise HTTPException(409, {"message": "Créneau introuvable : choisissez-en un nouveau.",
                                  "problemes": [{"produit_id": produit_id, "motif": "Créneau introuvable."}]})
    if r.statut != "en_attente" or not bloque_le_creneau(r, maintenant):
        raise HTTPException(409, {"message": "Ce créneau n'est plus réservé pour vous : choisissez-en un autre.",
                                  "problemes": [{"produit_id": produit_id, "motif": "Créneau expiré."}]})
    r.expire_le, r.maj_le = maintenant + timedelta(minutes=MINUTES_RESERVATION), maintenant
    return r


async def rdv_paiement(db: AsyncSession, rid: str, commande_id: str, paye: bool) -> Optional[MarketplaceRendezVous]:
    r = await db.get(MarketplaceRendezVous, rid)
    if r is None or r.commande_id not in (None, commande_id):
        return None
    r.commande_id, r.maj_le = commande_id, utcnow()
    if paye and r.statut == "en_attente":
        r.statut, r.expire_le = "confirme", None
    elif not paye and r.statut == "en_attente":
        r.statut, r.annule_par, r.motif_annulation = "annule", "paiement", "Paiement non abouti."
    return r


# ═══════════════════════════════ Corps ═══════════════════════════════

class PlageIn(BaseModel):
    jour: int = Field(ge=0, le=6)
    debut: str
    fin: str


class DisponibilitesIn(BaseModel):
    items: list[PlageIn] = Field(default_factory=list, max_length=PLAGES_MAX)


class AbsenceIn(BaseModel):
    debut: datetime
    fin: datetime
    motif: str = Field(default="", max_length=200)


class ReservationIn(BaseModel):
    produit_id: str = Field(min_length=1, max_length=36)
    debut: datetime
    note: str = Field(default="", max_length=1000)


class AnnulationIn(BaseModel):
    motif: str = Field(default="", max_length=500)


# ═══════════════════════════════ Routes ═══════════════════════════════

def install_marketplace_rdv(g: dict) -> None:
    api = g["api"]
    User, VendorProduct = g["User"], g["VendorProduct"]

    async def _utilisateur(db):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous.")
        u = await db.get(User, uid)
        if not u:
            raise HTTPException(401, "Session invalide.")
        return u

    async def _vendeur(db):
        u = await _utilisateur(db)
        if not await vendeur_actif(db, u):
            raise HTTPException(403, "Réservé aux comptes vendeur.")
        return u

    async def _prevenir(db, uid: str, kind: str, titre: str, corps: str, url: str, cle: str):
        notifier = g.get("notifier")
        if notifier:
            try:
                await notifier(db, uid, kind, titre, corps, url, tag=f"mp-rdv-{cle}", cle=f"mp-rdv-{cle}-{utcnow():%Y%m%d%H%M%S}")
            except Exception as e:  # noqa: BLE001
                log.warning("Notification rendez-vous non envoyée : %s", e)

    async def _service_reservable(db, pid: str):
        p = await db.get(VendorProduct, pid)
        if p is None or p.statut != "publie" or normaliser_type(p.type_offre) != "service":
            raise HTTPException(404, "Ce service n'est pas ou plus en ligne.")
        s = p.service or {}
        if not s.get("rdv") or not s.get("duree_minutes"):
            raise HTTPException(409, "Ce service ne se réserve pas en ligne.")
        b = boutique_du_produit(await boutiques_publiques(db, {p.user_id}), p)
        if b is None:
            raise HTTPException(404, "Ce service n'est pas ou plus en ligne.")
        return p, s, b

    async def _occupations(db, vendeur_id: str, de: datetime, a: datetime) -> list:
        maintenant = utcnow()
        rdv = (await db.execute(select(MarketplaceRendezVous).where(
            MarketplaceRendezVous.vendeur_id == vendeur_id, MarketplaceRendezVous.statut.in_(("en_attente", "confirme", "realise")),
            MarketplaceRendezVous.debut < a, MarketplaceRendezVous.fin > de))).scalars().all()
        abs_ = (await db.execute(select(MarketplaceAbsence).where(
            MarketplaceAbsence.vendeur_id == vendeur_id, MarketplaceAbsence.debut < a, MarketplaceAbsence.fin > de))).scalars().all()
        return [(_utc(r.debut), _utc(r.fin)) for r in rdv if bloque_le_creneau(r, maintenant)] + \
               [(_utc(x.debut), _utc(x.fin)) for x in abs_]

    async def _creneaux(db, p, s: dict, du: date, jours: int) -> list:
        tz = fuseau()
        duree = int(s["duree_minutes"])
        plages = (await db.execute(select(MarketplaceDisponibilite).where(
            MarketplaceDisponibilite.vendeur_id == p.user_id))).scalars().all()
        maintenant = utcnow()
        premier = maintenant + timedelta(hours=int(s.get("delai_heures", 24)))
        dernier_jour = (maintenant.astimezone(tz) + timedelta(days=int(s.get("horizon_jours", 30)))).date()
        de = datetime.combine(du, time(0), tz).astimezone(timezone.utc)
        a = datetime.combine(du + timedelta(days=jours), time(0), tz).astimezone(timezone.utc)
        occupe = await _occupations(db, p.user_id, de, a)
        res = []
        for n in range(jours):
            jour = du + timedelta(days=n)
            if jour > dernier_jour:
                break
            liste = []
            for pl in sorted((x for x in plages if x.jour == jour.weekday()), key=lambda x: x.debut):
                t, fin_plage = _minutes(pl.debut), _minutes(pl.fin)
                while t + duree <= fin_plage:
                    debut = datetime.combine(jour, time(t // 60, t % 60), tz).astimezone(timezone.utc)
                    fin = debut + timedelta(minutes=duree)
                    if debut >= premier and not any(o_d < fin and o_f > debut for o_d, o_f in occupe):
                        liste.append({"debut": debut.isoformat(), "fin": fin.isoformat(),
                                      "libelle": debut.astimezone(tz).strftime("%H:%M")})
                    t += duree
            res.append({"date": jour.isoformat(), "jour": JOURS[jour.weekday()], "creneaux": liste})
        return res

    # ── Public : créneaux d'un service ──
    @api.get("/catalogue/produits/{produit_id}/creneaux")
    async def creneaux(produit_id: str, du: str = Query("", max_length=10), jours: int = Query(7, ge=1, le=31),
                       db: AsyncSession = Depends(get_db)):
        p, s, _ = await _service_reservable(db, produit_id)
        tz = fuseau()
        aujourd_hui = utcnow().astimezone(tz).date()
        try:
            depart = max(aujourd_hui, date.fromisoformat(du)) if du else aujourd_hui
        except ValueError:
            raise HTTPException(422, "Date « du » invalide (AAAA-MM-JJ).")
        return {"fuseau": str(tz), "duree_minutes": s["duree_minutes"], "delai_heures": s.get("delai_heures", 24),
                "horizon_jours": s.get("horizon_jours", 30), "jours": await _creneaux(db, p, s, depart, jours)}

    # ── Client : réserver, lister, annuler ──
    @api.post("/marketplace/rendez-vous")
    async def reserver(body: ReservationIn, db: AsyncSession = Depends(get_db)):
        u = await _utilisateur(db)
        await exiger_email_verifie(db, u)
        p, s, b = await _service_reservable(db, body.produit_id)
        if p.user_id == u.id:
            raise HTTPException(409, "Vous ne pouvez pas réserver votre propre service.")
        debut = _utc(body.debut)
        # Un seul créneau en attente par client et par service : l'ancien est libéré avant de chercher le nouveau.
        for ancien in (await db.execute(select(MarketplaceRendezVous).where(
                MarketplaceRendezVous.client_id == u.id, MarketplaceRendezVous.produit_id == p.id,
                MarketplaceRendezVous.statut == "en_attente", MarketplaceRendezVous.commande_id.is_(None)))).scalars():
            ancien.statut, ancien.annule_par, ancien.motif_annulation, ancien.maj_le = "annule", "client", "Autre créneau choisi.", utcnow()
        await db.flush()
        jour = debut.astimezone(fuseau()).date()
        libres = {c["debut"] for j in await _creneaux(db, p, s, jour, 1) for c in j["creneaux"]}
        if debut.isoformat() not in libres:
            await db.rollback()
            raise HTTPException(409, "Ce créneau n'est plus disponible : choisissez-en un autre.")
        maintenant = utcnow()
        r = MarketplaceRendezVous(id=_id(), vendeur_id=p.user_id, client_id=u.id, produit_id=p.id, boutique=b["nom"][:160],
                                  titre=p.titre[:255], modalite=s.get("modalite") or "", debut=debut,
                                  fin=debut + timedelta(minutes=int(s["duree_minutes"])), statut="en_attente",
                                  expire_le=maintenant + timedelta(minutes=MINUTES_RESERVATION), note_client=body.note.strip())
        db.add(r)
        await db.commit()
        return {**rdv_json(r), "minutes_pour_payer": MINUTES_RESERVATION}

    @api.get("/marketplace/rendez-vous")
    async def mes_rdv(db: AsyncSession = Depends(get_db)):
        u = await _utilisateur(db)
        rows = (await db.execute(select(MarketplaceRendezVous).where(MarketplaceRendezVous.client_id == u.id)
                                 .order_by(MarketplaceRendezVous.debut.desc()).limit(200))).scalars().all()
        maintenant = utcnow()
        return {"items": [rdv_json(r) for r in rows if r.statut != "en_attente" or bloque_le_creneau(r, maintenant) or r.commande_id]}

    @api.post("/marketplace/rendez-vous/{rid}/annuler")
    async def client_annuler(rid: str, body: AnnulationIn, db: AsyncSession = Depends(get_db)):
        u = await _utilisateur(db)
        r = await db.get(MarketplaceRendezVous, rid)
        if r is None or r.client_id != u.id:
            raise HTTPException(404, "Rendez-vous introuvable.")
        if r.statut not in ("en_attente", "confirme"):
            raise HTTPException(409, "Ce rendez-vous ne peut plus être annulé.")
        if r.statut == "confirme":
            p = await db.get(VendorProduct, r.produit_id)
            delai = int(((p.service or {}) if p else {}).get("delai_heures", 24))
            if _utc(r.debut) - utcnow() < timedelta(hours=delai):
                raise HTTPException(409, f"Moins de {delai} h avant le rendez-vous : contactez le vendeur pour l'annuler.")
        r.statut, r.annule_par, r.motif_annulation, r.maj_le = "annule", "client", body.motif.strip(), utcnow()
        if r.commande_id:
            await _prevenir(db, r.vendeur_id, "vendeur", "Rendez-vous annulé par le client",
                            f"{r.titre} · {rdv_json(r)['debut_local']}" + (f" · {r.motif_annulation}" if r.motif_annulation else ""),
                            "/espace-vendeur", r.id)
        await db.commit()
        return rdv_json(r)

    # ── Vendeur : agenda et rendez-vous ──
    @api.get("/vendeur/agenda")
    async def agenda(db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        plages = (await db.execute(select(MarketplaceDisponibilite).where(MarketplaceDisponibilite.vendeur_id == u.id)
                                   .order_by(MarketplaceDisponibilite.jour, MarketplaceDisponibilite.debut))).scalars().all()
        absences = (await db.execute(select(MarketplaceAbsence).where(MarketplaceAbsence.vendeur_id == u.id,
                                                                      MarketplaceAbsence.fin > utcnow())
                                     .order_by(MarketplaceAbsence.debut))).scalars().all()
        return {"fuseau": str(fuseau()), "jours": list(JOURS),
                "disponibilites": [{"jour": x.jour, "debut": x.debut, "fin": x.fin} for x in plages],
                "absences": [{"id": a.id, "debut": _iso(a.debut), "fin": _iso(a.fin), "motif": a.motif} for a in absences]}

    @api.put("/vendeur/agenda/disponibilites")
    async def agenda_disponibilites(body: DisponibilitesIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        for pl in body.items:
            if not (_HEURE.match(pl.debut) and _HEURE.match(pl.fin)) or _minutes(pl.debut) >= _minutes(pl.fin):
                raise HTTPException(422, f"Plage invalide le {JOURS[pl.jour]} : heures au format HH:MM, début avant fin.")
        par_jour: dict = {}
        for pl in sorted(body.items, key=lambda x: (x.jour, x.debut)):
            precedente = par_jour.get(pl.jour)
            if precedente and _minutes(pl.debut) < _minutes(precedente.fin):
                raise HTTPException(422, f"Deux plages se chevauchent le {JOURS[pl.jour]}.")
            par_jour[pl.jour] = pl
        for x in (await db.execute(select(MarketplaceDisponibilite).where(MarketplaceDisponibilite.vendeur_id == u.id))).scalars():
            await db.delete(x)
        for pl in body.items:
            db.add(MarketplaceDisponibilite(vendeur_id=u.id, jour=pl.jour, debut=pl.debut, fin=pl.fin))
        await db.commit()
        return await agenda(db)

    @api.post("/vendeur/agenda/absences")
    async def agenda_absence(body: AbsenceIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        if _utc(body.fin) <= _utc(body.debut):
            raise HTTPException(422, "La fin de l'absence doit suivre son début.")
        a = MarketplaceAbsence(vendeur_id=u.id, debut=_utc(body.debut), fin=_utc(body.fin), motif=body.motif.strip())
        db.add(a)
        await db.commit()
        return {"id": a.id, "debut": _iso(a.debut), "fin": _iso(a.fin), "motif": a.motif}

    @api.delete("/vendeur/agenda/absences/{aid}")
    async def agenda_absence_supprimer(aid: str, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        a = await db.get(MarketplaceAbsence, aid)
        if a is None or a.vendeur_id != u.id:
            raise HTTPException(404, "Absence introuvable.")
        await db.delete(a)
        await db.commit()
        return {"supprimee": True}

    @api.get("/vendeur/rendez-vous")
    async def vendeur_rdv(periode: str = Query("avenir", max_length=10), db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        maintenant = utcnow()
        req = select(MarketplaceRendezVous).where(MarketplaceRendezVous.vendeur_id == u.id,
                                                  MarketplaceRendezVous.statut != "en_attente")
        if periode == "passes":
            req = req.where(MarketplaceRendezVous.debut < maintenant).order_by(MarketplaceRendezVous.debut.desc())
        else:
            req = req.where(MarketplaceRendezVous.fin >= maintenant).order_by(MarketplaceRendezVous.debut)
        rows = (await db.execute(req.limit(300))).scalars().all()
        noms = await _noms_clients(db, {r.commande_id for r in rows if r.commande_id})
        items = []
        for r in rows:
            out = rdv_json(r, "vendeur")
            out["client_nom"] = noms.get(r.commande_id) or f"Client {r.client_id.replace('-', '')[:6].upper()}"
            items.append(out)
        return {"items": items, "fuseau": str(fuseau())}

    async def _mon_rdv(db, u, rid: str) -> MarketplaceRendezVous:
        r = await db.get(MarketplaceRendezVous, rid)
        if r is None or r.vendeur_id != u.id:
            raise HTTPException(404, "Rendez-vous introuvable.")
        return r

    @api.post("/vendeur/rendez-vous/{rid}/annuler")
    async def vendeur_annuler(rid: str, body: AnnulationIn, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        r = await _mon_rdv(db, u, rid)
        if r.statut not in ("en_attente", "confirme"):
            raise HTTPException(409, "Ce rendez-vous ne peut plus être annulé.")
        if not body.motif.strip():
            raise HTTPException(422, "Indiquez le motif : il est envoyé au client.")
        r.statut, r.annule_par, r.motif_annulation, r.maj_le = "annule", "vendeur", body.motif.strip(), utcnow()
        await _prevenir(db, r.client_id, "client", "Rendez-vous annulé par le vendeur",
                        f"{r.titre} · {rdv_json(r)['debut_local']} · {r.motif_annulation}", "/account/appointments", r.id)
        await db.commit()
        return rdv_json(r, "vendeur")

    @api.post("/vendeur/rendez-vous/{rid}/realise")
    async def vendeur_realise(rid: str, db: AsyncSession = Depends(get_db)):
        u = await _vendeur(db)
        r = await _mon_rdv(db, u, rid)
        if r.statut != "confirme":
            raise HTTPException(409, "Seul un rendez-vous confirmé peut être marqué réalisé.")
        r.statut, r.maj_le = "realise", utcnow()
        await db.commit()
        return rdv_json(r, "vendeur")
