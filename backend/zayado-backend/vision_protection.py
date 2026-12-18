"""Tableaux Vision : versions précédentes et garde-fous d'écriture (audit du 10/12/2026, VIS-02 : perte de données).

Utilisé par les routes d'écriture des tableaux de server.py (PUT /api/vision/board, restauration, suppression d'un
tableau) et de vision_plus (PUT /api/vision/partages/{cle}) :
  1. un tableau qui contient des cartes n'est JAMAIS vidé sans intention explicite (`vider: true`) : un écran qui
     n'a pas réussi à charger le tableau ne peut plus l'écraser avec une liste vide ;
  2. avant toute écriture qui retire des cartes (ou au plus toutes les 30 min), l'état précédent est copié dans
     `vision_board_historique` (30 versions par tableau) : il se restaure depuis /vision/boards/{cle}/historique.
La table est créée au démarrage (create_all) ; SQL Hostinger : 2026-12-18_vision_historique_maintenance.sql.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import JSON, DateTime, Integer, String, delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.db import Base
from services_partages.socle.temps import new_uuid, utcnow

HISTORIQUE_BOARD_MAX = 30
HISTORIQUE_BOARD_INTERVALLE = timedelta(minutes=30)


class VisionBoardHistorique(Base):
    """Versions précédentes d'un tableau Vision (les 30 dernières de chaque tableau)."""
    __tablename__ = "vision_board_historique"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    board_id: Mapped[str] = mapped_column(String(36), index=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)      # propriétaire du tableau
    cle: Mapped[str] = mapped_column(String(40))
    cards: Mapped[list] = mapped_column(JSON, default=list)
    nb: Mapped[int] = mapped_column(Integer, default=0)
    raison: Mapped[str] = mapped_column(String(40), default="")
    auteur_id: Mapped[str] = mapped_column(String(36), default="")    # qui a déclenché l'écriture
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


def _empreinte_cartes(cards: list) -> str:
    return hashlib.sha256(json.dumps(cards or [], sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()


async def _historiser_board(db: AsyncSession, row, raison: str, auteur_id: str) -> None:
    """Copie l'état actuel du tableau dans l'historique et ne garde que les HISTORIQUE_BOARD_MAX dernières versions."""
    db.add(VisionBoardHistorique(board_id=row.id, user_id=row.user_id, cle=row.cle, cards=list(row.cards or []),
                                 nb=len(row.cards or []), raison=raison[:40], auteur_id=auteur_id or ""))
    await db.flush()
    anciennes = list((await db.execute(
        select(VisionBoardHistorique.id).where(VisionBoardHistorique.board_id == row.id)
        .order_by(VisionBoardHistorique.created_at.desc()).offset(HISTORIQUE_BOARD_MAX))).scalars())
    if anciennes:
        await db.execute(delete(VisionBoardHistorique).where(VisionBoardHistorique.id.in_(anciennes)))


async def _proteger_ecriture_board(db: AsyncSession, row, nouvelles: list, vider: bool, auteur_id: str) -> None:
    """À appeler AVANT `row.cards = nouvelles` (voir la docstring du module)."""
    anciennes = row.cards or []
    if anciennes and not nouvelles and not vider:
        raise HTTPException(status_code=409, detail=(
            "Enregistrement refusé : il viderait ton board, qui contient des cartes. "
            "Recharge la page — rien n'a été effacé."))
    if not anciennes or _empreinte_cartes(anciennes) == _empreinte_cartes(nouvelles):
        return
    if len(nouvelles) < len(anciennes):
        await _historiser_board(db, row, "vidage" if not nouvelles else "suppression", auteur_id)
        return
    derniere = (await db.execute(
        select(VisionBoardHistorique.created_at).where(VisionBoardHistorique.board_id == row.id)
        .order_by(VisionBoardHistorique.created_at.desc()).limit(1))).scalar_one_or_none()
    if derniere is not None and derniere.tzinfo is None:
        derniere = derniere.replace(tzinfo=timezone.utc)
    if derniere is None or datetime.now(timezone.utc) - derniere >= HISTORIQUE_BOARD_INTERVALLE:
        await _historiser_board(db, row, "periodique", auteur_id)


def install_vision_protection(g: dict) -> None:
    """Rien à brancher : server.py et vision_plus importent ce module directement (déclaré au registre pour le
    contexte propriétaire de la table vision_board_historique)."""
