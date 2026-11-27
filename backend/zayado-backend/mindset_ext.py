"""
Bien-être & Mindset : carte du jour, parcours de 7 jours, carnet privé,
recadrage d'une pensée qui bloque, déclencheurs au bon moment, et
mini-exercice public intégrable dans les articles du Journal Shopify.

Déclencheurs (suggestion contextuelle) :
  • énergie ≤ 2 sur les 3 derniers check-ins → carte « Journée allégée »
  • prospect marqué « écarté » dans le Radar (3 derniers jours) → parcours « Rebondir »
  • chiffre du mois < 50 % de l'objectif (Pouls business) → parcours « Revenus irréguliers »
"""
import asyncio
import hashlib
import json
import logging
import re
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, String, Text, UniqueConstraint, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from foi_pratique import (GESTES_FOI, PARCOURS_FOI, descripteur_parcours_foi, normaliser_progress,
                          parcours_foi_en_cours, ref_geste, ref_jour_parcours)
from mindset_contenus import CARTE_ALLEGEE, CARTES, MINI, PARCOURS
from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import new_uuid, utcnow

log = logging.getLogger("kairos.mindset")
PAR_ID = {p["id"]: p for p in PARCOURS}

# Détresse : on ne « recadre » pas, on oriente vers une aide humaine.
MOTS_DETRESSE = ("suicide", "suicid", "me tuer", "en finir", "plus envie de vivre", "me faire du mal",
                 "mourir", "disparaître pour toujours", "disparaitre pour toujours", "je veux mourir")
MESSAGE_DETRESSE = (
    "Ce que tu écris a l'air très lourd, et c'est important de ne pas rester seul avec ça. "
    "Tu peux appeler le 3114, numéro national de prévention du suicide : gratuit, 24 h/24, 7 j/7. "
    "En cas de danger immédiat, appelle le 15 ou le 112. Parler à un proche ou à ton médecin peut aussi aider."
)


def carte_du_jour(uid: str, jour: date) -> dict:
    """Carte stable pour la journée, différente d'un jour à l'autre et d'une personne à l'autre."""
    h = int(hashlib.sha256(f"{uid}:{jour.isoformat()}".encode()).hexdigest(), 16)
    return CARTES[h % len(CARTES)]


def detresse(texte: str) -> bool:
    t = (texte or "").lower()
    return any(m in t for m in MOTS_DETRESSE)


def install_mindset(g: dict) -> None:
    api = g["api"]
    logger = g["logger"]
    _profil = g["_profil"]

    class MindsetEntree(Base):
        __tablename__ = "mindset_entrees"
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
        user_id: Mapped[str] = mapped_column(String(36), index=True)
        source: Mapped[str] = mapped_column(String(20))           # carte | parcours | pensee
        ref: Mapped[str] = mapped_column(String(80))               # id carte, « parcours:jour », etc.
        titre: Mapped[str] = mapped_column(String(200), default="")
        reponses: Mapped[list] = mapped_column(JSON, default=list)  # [{question, reponse}]
        jour: Mapped[str] = mapped_column(String(10), index=True)
        created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    class MindsetParcours(Base):
        __tablename__ = "mindset_parcours"
        __table_args__ = (UniqueConstraint("user_id", "parcours_id", name="uq_mindset_parcours"),)
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
        user_id: Mapped[str] = mapped_column(String(36), index=True)
        parcours_id: Mapped[str] = mapped_column(String(40))
        jours_faits: Mapped[list] = mapped_column(JSON, default=list)
        derniere_date: Mapped[str] = mapped_column(String(10), nullable=True)
        demarre_le: Mapped[str] = mapped_column(String(10))
        termine_le: Mapped[str] = mapped_column(String(10), nullable=True)

    g["MindsetEntree"], g["MindsetParcours"] = MindsetEntree, MindsetParcours

    def _suivi_json(p: dict, s: Optional[MindsetParcours]) -> dict:
        faits = sorted(set((s.jours_faits or []) if s else []))
        prochain = next((n for n in range(1, 8) if n not in faits), None)
        aujourd = date.today().isoformat()
        dispo = bool(s) and prochain is not None and (not s.derniere_date or s.derniere_date < aujourd or not faits)
        return {"source": "mindset",
                "id": p["id"], "titre": p["titre"], "sous_titre": p["sous_titre"], "pour_qui": p["pour_qui"],
                "couleur": p["couleur"], "demarre": bool(s), "jours_faits": faits, "prochain_jour": prochain,
                "jour_disponible": dispo, "termine": bool(s and s.termine_le),
                "jours": [{"n": i + 1, "titre": j["titre"]} for i, j in enumerate(p["jours"])]}

    async def _suivis(db, uid) -> dict:
        rows = (await db.execute(select(MindsetParcours).where(MindsetParcours.user_id == uid))).scalars().all()
        return {r.parcours_id: r for r in rows}

    # ── Passerelle Ma Foi ↔ Bien-être ──
    # Ma Foi écrivait tout dans son coin (table générique foi_etat, remplie par le
    # navigateur) : sa pause du jour ne comptait pas dans la série du compte, ses
    # écrits n'arrivaient pas dans le carnet, et son parcours biblique ignorait
    # celui de Bien-être. D'où deux disciplines quotidiennes au lieu d'une.
    # Ici, le serveur lit et écrit la MÊME clé « parcours_progress » que le
    # navigateur (forme inchangée : {parcours: [jours]}) — rien à migrer, rien à
    # perdre — et chaque geste de Ma Foi devient une entrée du carnet unique,
    # donc un jour actif de la série unique.
    async def _foi_etat_ligne(db, uid, cle: str):
        FoiEtat = g.get("FoiEtat")
        if FoiEtat is None:
            return None
        return (await db.execute(select(FoiEtat).where(FoiEtat.user_id == uid, FoiEtat.cle == cle))).scalar_one_or_none()

    async def _foi_progress(db, uid) -> dict:
        r = await _foi_etat_ligne(db, uid, "parcours_progress")
        return normaliser_progress((r.valeur or {}).get("v") if r is not None else None)

    async def _ecrire_foi_progress(db, uid, progress: dict) -> None:
        FoiEtat = g.get("FoiEtat")
        if FoiEtat is None:
            raise HTTPException(503, "Ma Foi n'est pas disponible sur ce serveur.")
        r = await _foi_etat_ligne(db, uid, "parcours_progress")
        if r is None:
            db.add(FoiEtat(user_id=uid, cle="parcours_progress", valeur={"v": progress}))
        else:
            r.valeur = {"v": progress}

    async def _geste_foi_du_jour(db, uid):
        """Le geste de Ma Foi déjà posé aujourd'hui, s'il y en a un : c'est lui qui
        évite à Bien-être de redemander la carte du jour à quelqu'un qui a déjà fait
        sa part."""
        return (await db.execute(select(MindsetEntree).where(
            MindsetEntree.user_id == uid, MindsetEntree.jour == date.today().isoformat(),
            MindsetEntree.source == "foi").order_by(MindsetEntree.created_at.desc()))).scalars().first()

    async def _serie(db, uid) -> Optional[dict]:
        """La série du compte (jours consécutifs avec un geste pour soi) est tenue
        par rituels_ext : Ma Foi la lit au lieu d'en tenir une seconde."""
        f = g.get("_serie_bien_etre")
        return await f(db, uid) if f is not None else None

    async def _parcours_foi_actif(db, uid, foi_ok: bool) -> Optional[dict]:
        if not foi_ok:
            return None
        pf = parcours_foi_en_cours(await _foi_progress(db, uid))
        if pf is None:
            return None
        derniere = (await db.execute(select(MindsetEntree.jour).where(
            MindsetEntree.user_id == uid, MindsetEntree.source == "foi",
            MindsetEntree.ref.like(f"parcours:{pf['id']}:%")).order_by(MindsetEntree.jour.desc()))).scalars().first()
        return descripteur_parcours_foi(pf, derniere, date.today().isoformat())

    async def _suggestion(db, uid) -> Optional[dict]:
        """Le bon exercice au bon moment, à partir des vraies données du compte."""
        VisionCheckin = g.get("VisionCheckin")
        if VisionCheckin is not None:
            derniers = (await db.execute(select(VisionCheckin).where(VisionCheckin.user_id == uid)
                                         .order_by(VisionCheckin.date.desc()).limit(3))).scalars().all()
            if len(derniers) == 3 and all((c.energie or 5) <= 2 for c in derniers):
                return {"type": "carte", "raison": "Ton énergie est basse depuis 3 check-ins.", "carte": CARTE_ALLEGEE}
        RadarProspect = g.get("RadarProspect")
        if RadarProspect is not None:
            depuis = (date.today() - timedelta(days=3)).isoformat()
            ecarte = (await db.execute(select(RadarProspect).where(
                RadarProspect.user_id == uid, RadarProspect.statut == "ecarte", RadarProspect.jour >= depuis).limit(1))).scalar_one_or_none()
            if ecarte:
                return {"type": "parcours", "raison": "Tu as essuyé un refus récemment.", "parcours": "rebondir"}
        Pouls = g.get("VisionPoulsBusiness")
        if Pouls is not None:
            p = (await db.execute(select(Pouls).where(Pouls.user_id == uid))).scalar_one_or_none()
            if p and p.ca_objectif and p.ca_mensuel < 0.5 * p.ca_objectif and date.today().day >= 15:
                return {"type": "parcours", "raison": "Ton chiffre du mois est sous la moitié de ton objectif.", "parcours": "revenus-irreguliers"}
        return None

    @api.get("/mindset/aujourdhui")
    async def mindset_aujourdhui(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        jour = date.today()
        carte = carte_du_jour(uid, jour)
        fait = (await db.execute(select(MindsetEntree).where(MindsetEntree.user_id == uid, MindsetEntree.jour == jour.isoformat(),
                                                             MindsetEntree.source == "carte"))).scalars().first()
        suivis = await _suivis(db, uid)
        foi_ok = await _foi_autorisee(db, uid)
        actif = next((_suivi_json(PAR_ID[k], s) for k, s in suivis.items()
                      if k in PAR_ID and not s.termine_le and (foi_ok or not PAR_ID[k].get("foi"))), None)
        # Un seul parcours à la fois : si celui du moment est un parcours biblique
        # de Ma Foi, on le montre tel quel plutôt que d'en proposer un deuxième.
        if actif is None:
            actif = await _parcours_foi_actif(db, uid, foi_ok)
        geste = await _geste_foi_du_jour(db, uid) if foi_ok else None
        sugg = await _suggestion(db, uid)
        if sugg and sugg["type"] == "parcours":
            sugg["parcours"] = _suivi_json(PAR_ID[sugg["parcours"]], suivis.get(sugg["parcours"]))
        return {"carte": carte, "carte_faite": bool(fait), "parcours_actif": actif, "suggestion": sugg,
                # « Fait aujourd'hui » commun aux deux pages : la carte de Bien-être
                # OU un geste de Ma Foi. Avant, chaque page ne voyait que le sien et
                # réclamait sa propre pratique quotidienne.
                "foi_active": foi_ok, "pratique_faite": bool(fait) or geste is not None,
                "geste_foi": {"titre": geste.titre, "ref": geste.ref} if geste is not None else None,
                # La série du compte, pour que Ma Foi l'affiche au lieu d'en tenir
                # une seconde dans le navigateur.
                "serie": await _serie(db, uid)}

    async def _foi_autorisee(db, uid) -> bool:
        """Le contenu Foi (TheSustain x Zayado) est OPT-IN : Zayado est ouvert à
        tous — il n'apparaît que si l'utilisateur l'active (Paramètres →
        Personnalisation). Jamais affiché, jamais suggéré par défaut."""
        p = await _profil(db, uid)
        return bool((p.contexte_metier or {}).get("parcours_foi"))

    @api.get("/mindset/parcours")
    async def mindset_parcours(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        suivis = await _suivis(db, uid)
        foi_ok = await _foi_autorisee(db, uid)
        return {"items": [_suivi_json(p, suivis.get(p["id"])) for p in PARCOURS if foi_ok or not p.get("foi")],
                "foi_disponible": True, "foi_active": foi_ok,
                "parcours_foi_actif": await _parcours_foi_actif(db, uid, foi_ok)}

    @api.get("/mindset/parcours/{pid}")
    async def mindset_parcours_detail(pid: str, db: AsyncSession = Depends(get_db)):
        p = PAR_ID.get(pid)
        uid = _uid()
        if not p or (p.get("foi") and not await _foi_autorisee(db, uid)):
            raise HTTPException(404, "Parcours introuvable.")
        s = (await _suivis(db, uid)).get(pid)
        suivi = _suivi_json(p, s)
        entrees = (await db.execute(select(MindsetEntree).where(MindsetEntree.user_id == uid, MindsetEntree.source == "parcours",
                                                                MindsetEntree.ref.like(f"{pid}:%")))).scalars().all()
        par_jour = {int(e.ref.split(":")[1]): e.reponses for e in entrees if e.ref.split(":")[1].isdigit()}
        suivi["contenu"] = [{"n": i + 1, **j, "reponses": par_jour.get(i + 1)} for i, j in enumerate(p["jours"])]
        return suivi

    async def _refuser_si_parcours_foi(db, uid) -> None:
        """Un seul parcours de 7 jours à la fois, d'où qu'il ait été lancé : demander
        deux engagements quotidiens à quelqu'un à qui on promet de ne pas l'épuiser,
        c'était le contraire de la promesse."""
        pf = await _parcours_foi_actif(db, uid, await _foi_autorisee(db, uid))
        if pf is not None and not pf["termine"]:
            raise HTTPException(409, f"Le parcours « {pf['titre']} » de Ma Foi est en cours "
                                     "(un seul à la fois). Termine-le, ou reviens ici après.")

    @api.post("/mindset/parcours/{pid}/demarrer")
    async def mindset_demarrer(pid: str, db: AsyncSession = Depends(get_db)):
        if pid not in PAR_ID or (PAR_ID[pid].get("foi") and not await _foi_autorisee(db, _uid())):
            raise HTTPException(404, "Parcours introuvable.")
        uid = _uid()
        s = (await _suivis(db, uid)).get(pid)
        if not s:
            await _refuser_si_parcours_foi(db, uid)
            db.add(MindsetParcours(user_id=uid, parcours_id=pid, jours_faits=[], demarre_le=date.today().isoformat()))
            await db.commit()
        return await mindset_parcours_detail(pid, db)

    class ReponsesIn(BaseModel):
        source: str = Field(pattern="^(carte|parcours)$")
        ref: str = Field(max_length=80)
        reponses: list[str] = Field(default_factory=list, max_length=6)

    @api.post("/mindset/reponses")
    async def mindset_reponses(body: ReponsesIn, db: AsyncSession = Depends(get_db)):
        uid = _uid()
        aujourd = date.today().isoformat()
        textes = [str(r or "").strip()[:2000] for r in body.reponses]
        if not any(textes):
            raise HTTPException(400, "Écris au moins une réponse.")
        victoire = None
        if body.source == "carte":
            carte = next((c for c in CARTES + [CARTE_ALLEGEE] if c["id"] == body.ref), None)
            if not carte:
                raise HTTPException(404, "Carte introuvable.")
            titre, questions = carte["titre"], carte["questions"]
        else:
            m = re.fullmatch(r"([a-z-]+):([1-7])", body.ref)
            if not m or m.group(1) not in PAR_ID:
                raise HTTPException(400, "Référence de parcours invalide.")
            pid, n = m.group(1), int(m.group(2))
            s = (await _suivis(db, uid)).get(pid)
            if not s:
                await _refuser_si_parcours_foi(db, uid)
                s = MindsetParcours(user_id=uid, parcours_id=pid, jours_faits=[], demarre_le=aujourd)
                db.add(s)
            suivi = _suivi_json(PAR_ID[pid], s)
            if n not in suivi["jours_faits"] and n != suivi["prochain_jour"]:
                raise HTTPException(409, "Termine d'abord le jour précédent.")
            if n == suivi["prochain_jour"] and suivi["jours_faits"] and s.derniere_date == aujourd:
                raise HTTPException(409, "Un jour à la fois : le suivant se débloque demain.")
            jour = PAR_ID[pid]["jours"][n - 1]
            titre, questions = f"{PAR_ID[pid]['titre']} · Jour {n} — {jour['titre']}", jour["questions"]
            if n not in (s.jours_faits or []):
                s.jours_faits = sorted(set((s.jours_faits or []) + [n]))
                s.derniere_date = aujourd
                if len(s.jours_faits) == 7:
                    s.termine_le = aujourd
                    Victoire = g.get("VisionVictoire")
                    if Victoire is not None:
                        victoire = f"Parcours « {PAR_ID[pid]['titre']} » terminé"
                        db.add(Victoire(user_id=uid, texte=victoire, detail="7 jours de pratique Mindset", date=aujourd))
            ancienne = (await db.execute(select(MindsetEntree).where(MindsetEntree.user_id == uid, MindsetEntree.source == "parcours",
                                                                     MindsetEntree.ref == body.ref))).scalar_one_or_none()
            if ancienne:
                await db.delete(ancienne)
        e = MindsetEntree(user_id=uid, source=body.source, ref=body.ref, titre=titre, jour=aujourd,
                          reponses=[{"question": q, "reponse": r} for q, r in zip(questions, textes)])
        db.add(e)
        await db.commit()
        return {"ok": True, "id": e.id, "victoire": victoire}

    # ── Reprise unique de l'ancien journal de Ma Foi ──────────────────────
    # Avant l'unification, la « pause du jour » s'écrivait dans la clé
    # sagesse_journal de Ma Foi, invisible depuis le carnet de Bien-être. Ces
    # textes sont ce que la personne a écrit de plus personnel : ils ne peuvent
    # pas rester orphelins, et surtout ils ne doivent rien perdre. On les recopie
    # une seule fois, sans jamais écraser une entrée déjà présente pour ce jour.
    async def _reprendre_journal_foi(db, uid) -> int:
        r = await _foi_etat_ligne(db, uid, "sagesse_journal")
        journal = (r.valeur or {}).get("v") if r is not None else None
        if not isinstance(journal, dict) or not journal:
            return 0
        ref = ref_geste("pause")
        deja = set((await db.execute(select(MindsetEntree.jour).where(
            MindsetEntree.user_id == uid, MindsetEntree.source == "foi",
            MindsetEntree.ref == ref))).scalars())
        titre = GESTES_FOI["pause"]["titre"]
        question = GESTES_FOI["pause"]["questions"][0]
        repris = 0
        for jour, texte in journal.items():
            t = str(texte or "").strip()
            if not t or jour in deja or len(str(jour)) != 10:
                continue
            db.add(MindsetEntree(user_id=uid, source="foi", ref=ref, titre=titre, jour=str(jour),
                                 reponses=[{"question": question, "reponse": t[:2000]}]))
            repris += 1
        if repris:
            await db.commit()
            log.info("Carnet unifié : %s entrée(s) de Ma Foi reprises pour %s", repris, uid)
        return repris

    @api.get("/mindset/carnet")
    async def mindset_carnet(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        # Idempotent : une entrée déjà reprise n'est jamais recopiée.
        if await _foi_autorisee(db, uid):
            await _reprendre_journal_foi(db, uid)
        rows = (await db.execute(select(MindsetEntree).where(MindsetEntree.user_id == uid)
                                 .order_by(MindsetEntree.created_at.desc()).limit(300))).scalars().all()
        return {"items": [{"id": r.id, "source": r.source, "ref": r.ref, "titre": r.titre, "jour": r.jour,
                           "reponses": r.reponses or []} for r in rows]}

    @api.delete("/mindset/carnet/{eid}")
    async def mindset_carnet_supprimer(eid: str, db: AsyncSession = Depends(get_db)):
        r = (await db.execute(select(MindsetEntree).where(MindsetEntree.id == eid, MindsetEntree.user_id == _uid()))).scalar_one_or_none()
        if not r:
            raise HTTPException(404, "Entrée introuvable.")
        await db.delete(r)
        await db.commit()
        return {"ok": True}

    # ── Ma Foi : les gestes du jour nourrissent le carnet et la série du compte ──
    class GesteFoiIn(BaseModel):
        genre: str = Field(max_length=20)
        reponses: list[str] = Field(default_factory=list, max_length=8)

    async def _exiger_foi(db, uid) -> None:
        if not await _foi_autorisee(db, uid):
            raise HTTPException(403, "Ma Foi n'est pas activée sur ce compte.")

    @api.post("/mindset/foi/geste")
    async def mindset_foi_geste(body: GesteFoiIn, db: AsyncSession = Depends(get_db)):
        """Un geste de Ma Foi (pause du jour, verset appris, décision discernée,
        intention de prière) devient UNE entrée du carnet unique, étiquetée « foi ».
        Du coup : la journée compte dans la série du compte (rituels_ext additionne
        les jours du carnet), l'écrit se retrouve dans Bien-être, et Bien-être ne
        redemande pas la carte du jour. Un geste par genre et par jour : réécrire sa
        pause met à jour l'entrée du jour au lieu d'en empiler une nouvelle."""
        uid = _uid()
        await _exiger_foi(db, uid)
        geste = GESTES_FOI.get(body.genre)
        if geste is None:
            raise HTTPException(404, "Geste inconnu.")
        textes = [str(r or "").strip()[:2000] for r in body.reponses][:len(geste["questions"])]
        reponses = [{"question": q, "reponse": r} for q, r in zip(geste["questions"], textes) if r]
        aujourd, ref = date.today().isoformat(), ref_geste(body.genre)
        e = (await db.execute(select(MindsetEntree).where(
            MindsetEntree.user_id == uid, MindsetEntree.jour == aujourd,
            MindsetEntree.source == "foi", MindsetEntree.ref == ref))).scalar_one_or_none()
        if e is None:
            e = MindsetEntree(user_id=uid, source="foi", ref=ref, titre=geste["titre"], jour=aujourd, reponses=reponses)
            db.add(e)
        else:
            e.titre = geste["titre"]
            # Jamais d'écrasement par du vide : ce que la personne a écrit reste.
            if reponses:
                e.reponses = reponses
        await db.commit()
        if body.genre == "decision" and textes:
            await _decision_vers_plan(uid, textes)
        return {"ok": True, "pratique_faite": True, "serie": await _serie(db, uid)}

    async def _decision_vers_plan(uid: str, textes: list[str]) -> None:
        """Ma Foi ↔ Plan d'action : une décision discernée avec une date de réévaluation devient UNE action datée
        « Faire le point sur … » (le Plan reste la seule liste de choses à faire). Jamais bloquant."""
        try:
            decision = textes[0]
            quand = date.fromisoformat(textes[4]) if len(textes) > 4 and textes[4] else None
            if not decision or not quand:
                return
            from lib.db import db as docs
            from routers.radar import MOIS
            cle = f"foi-decision:{hashlib.sha1(decision.lower().encode()).hexdigest()[:12]}"
            titre = f"Faire le point sur « {decision[:120]} »"
            echeance = f"{quand.day} {MOIS[quand.month - 1]}"
            deja = await docs.plan_actions.find_one({"user_id": uid, "cle": cle})
            if deja:
                await docs.plan_actions.update_one({"id": deja["id"]}, {"$set": {"titre": titre, "echeance": echeance, "fait": False}})
                return
            dernier = await docs.plan_actions.find({"user_id": uid}).sort("ordre", -1).to_list(1)
            import uuid as _uuid
            await docs.plan_actions.insert_one({
                "id": str(_uuid.uuid4()), "user_id": uid, "titre": titre, "module": "Ma Foi", "echeance": echeance,
                "source": "Décision discernée", "fait": False, "priorite": False,
                "ordre": (dernier[0]["ordre"] + 1) if dernier else 100, "cle": cle})
        except Exception as e:  # noqa: BLE001
            log.warning("Décision discernée → Plan d'action : %s", e)

    @api.get("/vision/discernement")
    async def vision_discernement(db: AsyncSession = Depends(get_db)):
        """Ma Foi ↔ Vision : les dernières décisions discernées, à afficher sur la page Vision
        (rien si Ma Foi n'est pas activée : la Vision fonctionne exactement pareil sans elle)."""
        uid = _uid()
        if not await _foi_autorisee(db, uid):
            return {"actif": False, "decisions": []}
        rows = (await db.execute(select(MindsetEntree).where(
            MindsetEntree.user_id == uid, MindsetEntree.source == "foi", MindsetEntree.ref == ref_geste("decision"))
            .order_by(MindsetEntree.jour.desc()).limit(5))).scalars().all()
        sortie = []
        for e in rows:
            r = {x.get("question"): x.get("reponse") for x in (e.reponses or [])}
            if r.get("La décision"):
                sortie.append({"jour": e.jour, "decision": r.get("La décision"), "pourquoi": r.get("Pourquoi") or "",
                               "reevaluer_le": r.get("À réévaluer le") or None})
        return {"actif": True, "decisions": sortie}

    class JourFoiIn(BaseModel):
        fait: bool = True

    @api.post("/mindset/foi/parcours/{pid}/jour/{n}")
    async def mindset_foi_parcours_jour(pid: str, n: int, body: JourFoiIn, db: AsyncSession = Depends(get_db)):
        """Cocher un jour d'un parcours biblique passe maintenant par le serveur :
        la progression reste dans la même clé « parcours_progress » (donc rien à
        migrer), mais le jour compte dans la série et apparaît dans le carnet, et le
        serveur peut tenir la règle « un seul parcours à la fois »."""
        uid = _uid()
        await _exiger_foi(db, uid)
        meta = PARCOURS_FOI.get(pid)
        if meta is None:
            raise HTTPException(404, "Parcours introuvable.")
        if not 1 <= n <= meta["jours"]:
            raise HTTPException(422, "Jour hors du parcours.")
        progress = await _foi_progress(db, uid)
        if body.fait:
            autre = parcours_foi_en_cours({k: v for k, v in progress.items() if k != pid})
            if autre is not None:
                raise HTTPException(409, f"Le parcours « {autre['titre']} » est déjà en cours (un seul à la fois).")
            suivis = await _suivis(db, uid)
            encours = next((k for k, v in suivis.items() if k in PAR_ID and not v.termine_le), None)
            if encours is not None:
                raise HTTPException(409, f"Le parcours « {PAR_ID[encours]['titre']} » de Bien-être est en cours "
                                         "(un seul à la fois). Termine-le, ou reviens ici après.")
        jours = set(progress.get(pid) or [])
        if body.fait:
            jours.add(n)
        else:
            jours.discard(n)
        progress[pid] = sorted(jours)
        await _ecrire_foi_progress(db, uid, progress)
        aujourd, ref = date.today().isoformat(), ref_jour_parcours(pid, n)
        marque = (await db.execute(select(MindsetEntree).where(
            MindsetEntree.user_id == uid, MindsetEntree.source == "foi", MindsetEntree.ref == ref))).scalar_one_or_none()
        if body.fait and marque is None:
            db.add(MindsetEntree(user_id=uid, source="foi", ref=ref, jour=aujourd,
                                 titre=f"Ma Foi · {meta['titre']} — Jour {n}", reponses=[]))
        elif not body.fait and marque is not None:
            # Décocher un jour retire sa marque (elle ne contient aucun écrit) —
            # exactement comme décocher un rituel dans Bien-être.
            await db.delete(marque)
        await db.commit()
        return {"ok": True, "fait": body.fait, "progress": progress, "serie": await _serie(db, uid)}

    class PenseeIn(BaseModel):
        pensee: str = Field(min_length=3, max_length=600)

    @api.post("/mindset/recadrer")
    async def mindset_recadrer(body: PenseeIn, db: AsyncSession = Depends(get_db)):
        """Aide à prendre du recul sur une pensée qui bloque (outil de réflexion, pas de diagnostic)."""
        uid = _uid()
        if detresse(body.pensee):
            return {"detresse": True, "message": MESSAGE_DETRESSE}
        res = None
        # L'enrichissement IA (et lui seul) est réservé aux offres actives : avant, c'était tout
        # le recadrage qui était coupé par le paywall, et la personne sans offre repartait avec une
        # erreur de paiement alors même qu'un repli gratuit (sans appel IA, donc sans coût) existe.
        f = g.get("_client_llm")
        f_acces = g.get("_acces_actif")
        if f_acces is not None:
            try:
                if not await f_acces(db, uid):
                    f = None
            except Exception as e:  # noqa: BLE001 — en cas de doute on ne bloque pas l'IA
                logger.info("Accès offre indéterminé pour le recadrage (%s)", e)
        client = f(f"mindset-{uid}-{date.today()}", (
            "Tu aides un entrepreneur à prendre du recul sur une pensée qui le freine, avec bienveillance et lucidité, "
            "sans diagnostic, sans jargon psychologique, sans promesse. Tutoiement. Réponds UNIQUEMENT en JSON : "
            '{"faits":"ce qui est factuel dans la situation (1 phrase)","autre_regard":"une lecture plus juste et nuancée (2 phrases)",'
            '"petit_pas":"une action concrète de moins de 10 minutes"}')) if f else None
        if client is not None:
            try:
                from llm_mammouth import UserMessage
                texte = await asyncio.wait_for(client.send_message(UserMessage(text=body.pensee)), timeout=25)
                m = re.search(r"\{.*\}", str(texte), re.S)
                d = json.loads(m.group(0)) if m else {}
                if d.get("autre_regard"):
                    res = {k: str(d.get(k) or "")[:600] for k in ("faits", "autre_regard", "petit_pas")}
            except Exception as e:  # noqa: BLE001
                logger.info("Recadrage IA indisponible (%s)", e)
        if not res:
            res = {"faits": "Note ce qui s'est réellement passé, sans interprétation.",
                   "autre_regard": "Une pensée n'est pas un fait. Demande-toi ce que tu dirais à un ami qui pense la même chose.",
                   "petit_pas": "Écris une seule petite action qui irait dans le sens contraire de cette pensée, et fais-la aujourd'hui."}
        db.add(MindsetEntree(user_id=uid, source="pensee", ref="recadrage", titre="Une pensée qui bloque", jour=date.today().isoformat(),
                             reponses=[{"question": "La pensée", "reponse": body.pensee.strip()},
                                       {"question": "Les faits", "reponse": res["faits"]},
                                       {"question": "Un autre regard", "reponse": res["autre_regard"]},
                                       {"question": "Mon petit pas", "reponse": res["petit_pas"]}]))
        await db.commit()
        return {"detresse": False, **res}

    # ── Lettre à ton futur moi : une lettre scellée jusqu'à la date choisie.
    #    Le jour venu, la cloche de l'en-tête annonce qu'elle est prête à lire.
    #    Rareté assumée : une seule lettre scellée à la fois.
    class MindsetLettre(Base):
        __tablename__ = "mindset_lettres"
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
        user_id: Mapped[str] = mapped_column(String(36), index=True)
        texte: Mapped[str] = mapped_column(Text)
        ouvre_le: Mapped[str] = mapped_column(String(10), index=True)   # date ISO d'ouverture
        lue_le: Mapped[str] = mapped_column(String(10), nullable=True)
        created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    g["MindsetLettre"] = MindsetLettre

    class LettreIn(BaseModel):
        texte: str = Field(min_length=10, max_length=4000)
        ouvre_le: str = Field(min_length=10, max_length=10)

    def _lettre_json(l: MindsetLettre) -> dict:
        aujourd = date.today().isoformat()
        prete = l.ouvre_le <= aujourd
        return {"id": l.id, "ouvre_le": l.ouvre_le, "prete": prete, "lue": bool(l.lue_le),
                "ecrite_le": l.created_at.date().isoformat(),
                # Le texte ne sort que si la lettre est arrivée à sa date.
                "texte": l.texte if prete else None}

    @api.get("/mindset/lettres")
    async def mindset_lettres(db: AsyncSession = Depends(get_db)):
        rows = (await db.execute(select(MindsetLettre).where(MindsetLettre.user_id == _uid())
                                 .order_by(MindsetLettre.ouvre_le))).scalars().all()
        return {"items": [_lettre_json(r) for r in rows]}

    @api.post("/mindset/lettres")
    async def mindset_lettre_creer(body: LettreIn, db: AsyncSession = Depends(get_db)):
        uid = _uid()
        try:
            ouverture = date.fromisoformat(body.ouvre_le)
        except ValueError:
            raise HTTPException(422, "Date d'ouverture invalide.")
        if ouverture <= date.today():
            raise HTTPException(422, "Choisis une date dans le futur — la lettre se scelle aujourd'hui.")
        en_attente = (await db.execute(select(MindsetLettre).where(
            MindsetLettre.user_id == uid, MindsetLettre.ouvre_le > date.today().isoformat()))).scalars().all()
        if en_attente:
            raise HTTPException(409, "Une lettre est déjà scellée — une seule à la fois, elle n'en aura que plus de poids.")
        l = MindsetLettre(user_id=uid, texte=body.texte.strip(), ouvre_le=body.ouvre_le)
        db.add(l)
        await db.commit()
        return {"ok": True, "lettre": _lettre_json(l)}

    @api.post("/mindset/lettres/{lid}/lue")
    async def mindset_lettre_lue(lid: str, db: AsyncSession = Depends(get_db)):
        l = (await db.execute(select(MindsetLettre).where(MindsetLettre.id == lid, MindsetLettre.user_id == _uid()))).scalar_one_or_none()
        if not l:
            raise HTTPException(404, "Lettre introuvable.")
        if l.ouvre_le > date.today().isoformat():
            raise HTTPException(403, "Cette lettre est encore scellée — patience, elle s'ouvre bientôt.")
        l.lue_le = date.today().isoformat()
        await db.commit()
        return {"ok": True}

    # ── Public : mini-exercice intégré dans les articles du Journal Shopify ──
    @api.get("/public/mindset/{slug}")
    async def mindset_public(slug: str):
        m = MINI.get(slug)
        if not m:
            raise HTTPException(404, "Exercice introuvable.")
        return m
