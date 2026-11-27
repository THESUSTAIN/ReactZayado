"""Téléversement de fichiers (photos du mur d'Élan) vers le stockage de fichiers
(services_partages/socle/stockage.py : Emergent en production, disque local en développement) —
chemin namespacé par utilisateur, référence gardée en base (soft-delete : le stockage objet n'a pas
d'API de suppression), téléchargement servi par le backend avec contrôle d'accès."""
import asyncio
from datetime import datetime

from fastapi import Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy import DateTime, String, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column
from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle import stockage
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import new_uuid, utcnow

# Limites par nature de fichier — l'envoi part du téléphone : une vidéo dépasse vite 10 Mo.
LIMITES_MO = {"image": 10, "audio": 20, "video": 50, "autre": 10}
TAILLE_MAX = LIMITES_MO["autre"] * 1024 * 1024  # garde-fou par défaut
PREFIXE_APP = "zayado"


def install_uploads(g: dict) -> None:
    api = g["api"]

    class Fichier(Base):
        __tablename__ = "fichiers"
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
        user_id: Mapped[str] = mapped_column(String(36), index=True)
        chemin: Mapped[str] = mapped_column(String(300), index=True)
        nom_original: Mapped[str] = mapped_column(String(255), default="")
        content_type: Mapped[str] = mapped_column(String(100), default="application/octet-stream")
        taille: Mapped[int] = mapped_column(default=0)
        supprime: Mapped[bool] = mapped_column(default=False)
        created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    g["Fichier"] = Fichier

    stockage.initialiser()  # sinon au premier usage, si l'environnement n'est pas encore prêt

    @api.post("/uploads", tags=["fichiers"])
    async def televerser(file: UploadFile = File(...), db: AsyncSession = Depends(get_db)):
        contenu = await file.read()
        nature = ((file.content_type or "").split("/")[0] or "autre")
        mo = LIMITES_MO.get(nature, LIMITES_MO["autre"])
        if len(contenu) > mo * 1024 * 1024:
            raise HTTPException(413, f"Fichier trop lourd : {mo} Mo maximum pour ce type de fichier.")
        ext = (file.filename.rsplit(".", 1)[-1] if "." in (file.filename or "") else "bin").lower()[:8]
        chemin = f"{PREFIXE_APP}/uploads/{_uid()}/{new_uuid()}.{ext}"
        try:
            chemin_final = await asyncio.to_thread(
                stockage.deposer, chemin, contenu, file.content_type or "application/octet-stream", 120)
        except stockage.StockageIndisponible:
            raise HTTPException(502, "Stockage indisponible — réessaie dans un instant.")
        f = Fichier(user_id=_uid(), chemin=chemin_final, nom_original=(file.filename or "")[:255],
                    content_type=file.content_type or "application/octet-stream", taille=len(contenu))
        db.add(f)
        await db.commit()
        return {"path": chemin_final, "url": f"/api/files/{chemin_final}", "taille": len(contenu)}

    @api.get("/files/{chemin:path}", tags=["fichiers"])
    async def telecharger(chemin: str, db: AsyncSession = Depends(get_db)):
        """Servi authentifié (le front récupère en blob — jamais de token dans l'URL)."""
        f = (await db.execute(select(Fichier).where(
            Fichier.chemin == chemin, Fichier.user_id == _uid(), Fichier.supprime == False))).scalar_one_or_none()  # noqa: E712
        if not f:
            raise HTTPException(404, "Fichier introuvable.")
        try:
            contenu, _type = await asyncio.to_thread(stockage.lire, chemin, 60)
        except stockage.StockageIndisponible:
            raise HTTPException(502, "Stockage indisponible — réessaie dans un instant.")
        return Response(content=contenu, media_type=f.content_type,
                        headers={"Cache-Control": "private, max-age=86400"})

    @api.delete("/files/{chemin:path}", tags=["fichiers"])
    async def marquer_supprime(chemin: str, db: AsyncSession = Depends(get_db)):
        """Soft-delete : le stockage objet n'offre pas de suppression."""
        f = (await db.execute(select(Fichier).where(
            Fichier.chemin == chemin, Fichier.user_id == _uid(), Fichier.supprime == False))).scalar_one_or_none()  # noqa: E712
        if not f:
            raise HTTPException(404, "Fichier introuvable.")
        f.supprime = True
        await db.commit()
        return {"ok": True}
