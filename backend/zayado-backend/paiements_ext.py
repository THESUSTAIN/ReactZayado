"""Admin › Paramètres › Configuration des paiements (Mollie, Stripe).

Ce module garde la configuration ENREGISTRÉE des paiements et l'expose aux administrateurs ; toute la
logique de paiement est dans services_externes/paiement (fournisseurs, identifiants, choix du fournisseur).

Tables :
  • paiements_config    — une ligne par fournisseur : clés CHIFFRÉES (Fernet, uniquement si
                          USER_BD_PAIEMENT_KEYS=true), mode déclaré, résultat du dernier test de connexion
                          (avec l'empreinte des clés testées), date et auteur de la dernière modification ;
  • paiements_selection — UNE ligne (id = 1) : fournisseur actif + numéro de version. Une seule ligne, donc
                          jamais deux fournisseurs actifs ; changement par mise à jour conditionnelle (version).

Routes (administrateurs uniquement, rôle revérifié en base par exiger_role) :
  GET    /api/admin/paiements/config                 état complet, SANS aucune valeur de clé
  PUT    /api/admin/paiements/{fournisseur}/cles     enregistre des clés (source « base » seulement)
  DELETE /api/admin/paiements/{fournisseur}/cles     efface les clés enregistrées (fournisseur inactif)
  POST   /api/admin/paiements/{fournisseur}/tester   test de connexion réel, résultat mémorisé
  POST   /api/admin/paiements/activer                change le fournisseur actif (confirmation + validations)
"""
import json
import logging
import time
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, Integer, String, Text, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_externes.paiement import ChiffrementIndisponible, paiements
from services_externes.paiement import chiffrement
from services_externes.paiement.identifiants import VARIABLE_SOURCE
from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db

log = logging.getLogger("zayado.paiements")


class PaiementConfig(Base):
    __tablename__ = "paiements_config"
    prestataire: Mapped[str] = mapped_column(String(20), primary_key=True)
    cles_chiffrees: Mapped[Optional[str]] = mapped_column(Text, nullable=True)     # {champ: jeton Fernet}
    mode: Mapped[str] = mapped_column(String(20), default="")
    test_ok: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    test_message: Mapped[str] = mapped_column(String(255), default="")
    test_mode: Mapped[str] = mapped_column(String(20), default="")
    test_empreinte: Mapped[str] = mapped_column(String(16), default="")
    test_ts: Mapped[int] = mapped_column(BigInteger, default=0)
    maj_ts: Mapped[int] = mapped_column(BigInteger, default=0)
    maj_par: Mapped[str] = mapped_column(String(36), default="")


class PaiementSelection(Base):
    __tablename__ = "paiements_selection"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    prestataire: Mapped[str] = mapped_column(String(20), default="mollie")
    version: Mapped[int] = mapped_column(Integer, default=1)
    maj_ts: Mapped[int] = mapped_column(BigInteger, default=0)
    maj_par: Mapped[str] = mapped_column(String(36), default="")


async def _lire(db: AsyncSession) -> dict:
    sel = await db.get(PaiementSelection, 1)
    lignes = (await db.execute(select(PaiementConfig))).scalars().all()
    config = {}
    for l in lignes:
        try:
            chiffre = json.loads(l.cles_chiffrees) if l.cles_chiffrees else {}
        except ValueError:
            chiffre = {}
        config[l.prestataire] = {
            "chiffre": chiffre if isinstance(chiffre, dict) else {}, "mode": l.mode or "",
            "test": {"ok": l.test_ok, "message": l.test_message, "mode": l.test_mode,
                     "empreinte": l.test_empreinte, "ts": l.test_ts} if l.test_ts else {},
            "maj_ts": l.maj_ts or None, "maj_par": l.maj_par or None}
    return {"actif": sel.prestataire if sel else None,
            "selection": {"version": sel.version, "maj_ts": sel.maj_ts, "maj_par": sel.maj_par} if sel else {"version": 0},
            "config": config}


async def charger_configuration(db: Optional[AsyncSession] = None) -> dict:
    if db is not None:
        return await _lire(db)
    async with async_session() as s:
        return await _lire(s)


def install_paiements(g: dict) -> None:
    api = g["api"]
    admin = Depends(g["exiger_role"]("admin"))
    User = g["User"]

    paiements.brancher(charger_configuration)

    app = g.get("app")
    if app is not None:
        @app.on_event("startup")
        async def _charger_paiements():
            await paiements.rafraichir(ttl=0)

    def _connu(nom: str) -> str:
        if nom not in paiements.noms:
            raise HTTPException(404, "Fournisseur de paiement inconnu.")
        return nom

    async def _email(db, uid) -> Optional[str]:
        if not uid:
            return None
        u = await db.get(User, uid)
        return u.email if u else None

    async def _ligne(db, nom) -> PaiementConfig:
        l = await db.get(PaiementConfig, nom)
        if l is None:
            l = PaiementConfig(prestataire=nom)
            db.add(l)
        return l

    def _iso(ts) -> Optional[str]:
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts)) if ts else None

    async def _vue(db) -> dict:
        await paiements.rafraichir(db, ttl=0)
        ok, raison = chiffrement.operationnel()
        source = paiements.identifiants.source()
        sel = paiements.selection()
        prestataires = []
        for nom in paiements.noms:
            p = paiements.pour(nom)
            etat = paiements.identifiants.etat(nom)
            t, m = paiements.test(nom), paiements.meta(nom)
            raisons = paiements.raisons_refus(nom)
            prestataires.append({
                "id": nom, "libelle": p.libelle, "actif": nom == paiements.actif(),
                **etat,
                "dernier_test": ({"ok": bool(t.get("ok")), "message": t.get("message") or "", "mode": t.get("mode") or None,
                                  "le": _iso(t.get("ts")), "a_jour": bool(t.get("empreinte")) and t.get("empreinte") == etat["empreinte"]}
                                 if t.get("ts") else None),
                "maj_le": _iso(m.get("maj_ts")), "maj_par": await _email(db, m.get("maj_par")),
                "activable": not raisons, "raisons": raisons,
                "webhook_url": p.webhook_url(),
                "saisie_possible": source == "base" and ok,
            })
        return {"source": source, "variable_source": VARIABLE_SOURCE,
                "chiffrement": {"operationnel": ok, "message": raison},
                "actif": paiements.actif(),
                "selection": {"version": sel.get("version", 0), "maj_le": _iso(sel.get("maj_ts")),
                              "maj_par": await _email(db, sel.get("maj_par"))},
                "prestataires": prestataires}

    @api.get("/admin/paiements/config")
    async def paiements_config(db: AsyncSession = Depends(get_db), _r=admin):
        return await _vue(db)

    class ClesIn(BaseModel):
        valeurs: dict[str, str] = Field(default_factory=dict)
        mode: str = Field(pattern="^(test|production)$")

    @api.put("/admin/paiements/{nom}/cles")
    async def paiements_enregistrer_cles(nom: str, body: ClesIn, db: AsyncSession = Depends(get_db), _r=admin):
        _connu(nom)
        await paiements.rafraichir(db, ttl=0)
        try:
            chiffres, candidats = paiements.identifiants.preparer_ecriture(nom, body.valeurs, body.mode)
        except PermissionError as e:
            raise HTTPException(409, str(e)) from None
        except ChiffrementIndisponible as e:
            raise HTTPException(503, f"Enregistrement refusé : {e}") from None
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        ligne = await _ligne(db, nom)
        if nom == paiements.actif() and paiements.identifiants.source() == "base":
            # Fournisseur actif : de nouvelles clés ne remplacent les anciennes que si elles fonctionnent.
            res = await paiements.pour(nom).tester(candidats)
            if not res["ok"]:
                raise HTTPException(422, f"Clés refusées, rien n'a été modifié : {res['message']}")
            ligne.test_ok, ligne.test_message, ligne.test_mode = True, res["message"][:255], res.get("mode") or ""
            ligne.test_empreinte, ligne.test_ts = candidats.empreinte(), int(time.time())
        else:
            ligne.test_ok, ligne.test_message, ligne.test_mode, ligne.test_empreinte, ligne.test_ts = None, "", "", "", 0
        ligne.cles_chiffrees = json.dumps(chiffres)
        ligne.mode = body.mode
        ligne.maj_ts, ligne.maj_par = int(time.time()), _uid()
        await db.commit()
        log.info("Clés %s enregistrées (chiffrées) par %s.", nom, _uid())
        return await _vue(db)

    @api.delete("/admin/paiements/{nom}/cles")
    async def paiements_effacer_cles(nom: str, db: AsyncSession = Depends(get_db), _r=admin):
        _connu(nom)
        await paiements.rafraichir(db, ttl=0)
        if paiements.identifiants.source() != "base":
            raise HTTPException(409, "Source « railway » : les clés se gèrent dans les variables Railway.")
        if nom == paiements.actif():
            raise HTTPException(409, "Fournisseur actif : activez d'abord l'autre fournisseur.")
        ligne = await _ligne(db, nom)
        ligne.cles_chiffrees, ligne.mode = None, ""
        ligne.test_ok, ligne.test_message, ligne.test_mode, ligne.test_empreinte, ligne.test_ts = None, "", "", "", 0
        ligne.maj_ts, ligne.maj_par = int(time.time()), _uid()
        await db.commit()
        log.info("Clés %s effacées par %s.", nom, _uid())
        return await _vue(db)

    @api.post("/admin/paiements/{nom}/tester")
    async def paiements_tester(nom: str, db: AsyncSession = Depends(get_db), _r=admin):
        _connu(nom)
        await paiements.rafraichir(db, ttl=0)
        etat = paiements.identifiants.etat(nom)
        if etat["erreur"]:
            res = {"ok": False, "message": etat["erreur"], "mode": None}
        elif not etat["complet"]:
            res = {"ok": False, "message": "Configuration incomplète : renseignez les champs obligatoires.", "mode": None}
        else:
            res = await paiements.pour(nom).tester()
        ligne = await _ligne(db, nom)
        ligne.test_ok, ligne.test_message, ligne.test_mode = bool(res["ok"]), (res["message"] or "")[:255], res.get("mode") or ""
        ligne.test_empreinte, ligne.test_ts = (etat["empreinte"] or "") if res["ok"] else "", int(time.time())
        await db.commit()
        return {"resultat": res, "config": await _vue(db)}

    class ActiverIn(BaseModel):
        prestataire: str
        confirmation: bool = False
        version: Optional[int] = None

    @api.post("/admin/paiements/activer")
    async def paiements_activer(body: ActiverIn, db: AsyncSession = Depends(get_db), _r=admin):
        nom = _connu(body.prestataire)
        if not body.confirmation:
            raise HTTPException(422, "Confirmation requise pour changer de fournisseur de paiement.")
        await paiements.rafraichir(db, ttl=0)
        avant = paiements.actif()
        if nom == avant:
            return await _vue(db)
        raisons = paiements.raisons_refus(nom)
        if raisons:
            raise HTTPException(409, " ".join(raisons))
        sel = await db.get(PaiementSelection, 1)
        maintenant, auteur = int(time.time()), _uid()
        if sel is None:
            if body.version not in (None, 0):
                raise HTTPException(409, "La configuration a changé entre-temps : rechargez la page.")
            db.add(PaiementSelection(id=1, prestataire=nom, version=1, maj_ts=maintenant, maj_par=auteur))
            try:
                await db.commit()
            except IntegrityError:
                await db.rollback()
                raise HTTPException(409, "La configuration a changé entre-temps : rechargez la page.") from None
        else:
            version = sel.version if body.version is None else body.version
            r = await db.execute(update(PaiementSelection)
                                 .where(PaiementSelection.id == 1, PaiementSelection.version == version)
                                 .values(prestataire=nom, version=version + 1, maj_ts=maintenant, maj_par=auteur))
            if r.rowcount != 1:
                await db.rollback()
                raise HTTPException(409, "La configuration a changé entre-temps : rechargez la page.")
            await db.commit()
        log.warning("Fournisseur de paiement actif : %s → %s (par %s).", avant, nom, auteur)
        db.expire_all()
        return await _vue(db)
