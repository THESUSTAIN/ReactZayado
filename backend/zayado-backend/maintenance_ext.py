"""Mode maintenance, application par application (Marketplace, Zayado App, Zayado Entreprise).

Réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement :
  • GET  /api/public/maintenance               (public)  état des trois applications, lu par les frontends ;
  • GET  /api/admin/maintenance                (admin)   état + auteur et date du dernier changement ;
  • PUT  /api/admin/maintenance/{application}  (admin)   {active, message} → effet immédiat.

Règles (demandées le 18/12/2026) :
  • Zayado Admin n'a pas de mode maintenance : il reste toujours accessible ;
  • les administrateurs (rôle « admin », y compris les administrateurs Marketplace, qui le sont aussi) gardent
    un accès normal à toutes les applications ;
  • la page de connexion de Zayado App reste accessible (côté serveur : /api/auth/* n'est jamais bloqué) ;
  • la maintenance d'une application ne touche jamais les autres : le serveur reconnaît l'application à l'origine
    de l'appel (en-tête Origin, ou Referer), comparée aux adresses des espaces (URL_ESPACE_*, voir
    sessions_domaines_ext). Un appel sans origine reconnue (webhooks Mollie/Stripe, tâches de fond, autre
    application) n'est jamais bloqué.

Effet immédiat : l'instance qui reçoit le changement l'applique tout de suite ; les autres relisent la base toutes
les 5 secondes au plus ; les frontends relisent l'état toutes les 20 secondes et dès qu'un appel répond
« maintenance ». Aucune donnée utilisateur n'est modifiée.
"""
from __future__ import annotations

import logging
import time
from datetime import datetime
from typing import Optional
from urllib.parse import urlsplit

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, DateTime, String, Text, select
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import role_courant as _role_courant, uid_courant as _uid
from services_partages.socle.db import Base, async_session
from services_partages.socle.temps import utcnow

log = logging.getLogger("zayado.maintenance")

APPLICATIONS = {"marketplace": "Marketplace", "app": "Zayado App", "entreprise": "Zayado Entreprise"}
MESSAGE_DEFAUT = "Nous améliorons Zayado. Le service revient très vite : merci de ta patience."
RELECTURE_S = 5

# Routes jamais bloquées : connexion et session (la page Login doit rester utilisable, et un admin doit pouvoir
# se connecter), l'état de maintenance lui-même, l'administration, les pages légales et la santé du serveur.
_TOUJOURS_OUVERTES = (
    "/api/auth/", "/api/connexion/", "/api/identite/oauth/", "/api/public/", "/api/admin/",
    "/api/fonctionnalites", "/api/health", "/api/mollie/", "/api/stripe/", "/api/webhooks/",
)


class MaintenanceApplication(Base):
    __tablename__ = "maintenance_applications"
    application: Mapped[str] = mapped_column(String(20), primary_key=True)
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    maj_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=True)


# État en mémoire : {application: {"active": bool, "message": str, "maj_le": iso|None, "maj_par": uid|None}}
_ETAT: dict = {"t": 0.0, "v": {}}


def _vide() -> dict:
    return {a: {"active": False, "message": "", "maj_le": None, "maj_par": None} for a in APPLICATIONS}


def etat_courant() -> dict:
    v = _vide()
    v.update({a: dict(x) for a, x in _ETAT["v"].items() if a in APPLICATIONS})
    return v


async def rafraichir(force: bool = False) -> dict:
    """Relit la base au plus toutes les RELECTURE_S secondes. En cas d'erreur de lecture, garde l'état connu :
    une base indisponible n'ouvre ni ne ferme une application par surprise."""
    if not force and time.time() - _ETAT["t"] < RELECTURE_S:
        return etat_courant()
    try:
        async with async_session() as db:
            lignes = list((await db.execute(select(MaintenanceApplication))).scalars())
        v = _vide()
        for x in lignes:
            if x.application in v:
                v[x.application] = {"active": bool(x.active), "message": x.message or "",
                                    "maj_le": x.maj_le.isoformat() if x.maj_le else None, "maj_par": x.maj_par}
        _ETAT["v"] = v
    except Exception as e:  # noqa: BLE001
        log.warning("État de maintenance non relu (%s) : état précédent conservé.", e)
    _ETAT["t"] = time.time()
    return etat_courant()


def _origine(url: str) -> Optional[str]:
    p = urlsplit((url or "").strip())
    if not p.scheme or not p.hostname:
        return None
    return f"{p.scheme}://{p.hostname}" + (f":{p.port}" if p.port else "")


def application_de_la_requete(request: Request, origines: dict) -> Optional[str]:
    """Application à l'origine de l'appel, d'après Origin (ou Referer) et les adresses des espaces.
    Zayado Admin n'est jamais renvoyé : il n'a pas de maintenance."""
    o = _origine(request.headers.get("origin") or "") or _origine(request.headers.get("referer") or "")
    if not o:
        return None
    for application in APPLICATIONS:
        if origines.get(application) and origines[application] == o:
            return application
    return None


def reponse_maintenance(application: str, etat: dict) -> JSONResponse:
    return JSONResponse(status_code=503, headers={"Retry-After": "60"}, content={
        "detail": etat.get("message") or MESSAGE_DEFAUT, "code": "maintenance", "application": application})


async def requete_bloquee(request: Request, role: str, origines: dict) -> Optional[JSONResponse]:
    """Réponse 503 « maintenance » si l'appel vient d'une application en maintenance, None sinon."""
    path = request.url.path
    if request.method == "OPTIONS" or not path.startswith("/api") or role == "admin":
        return None
    if path in ("/api", "/api/") or path.startswith(_TOUJOURS_OUVERTES):
        return None
    application = application_de_la_requete(request, origines)
    if not application:
        return None
    etat = (await rafraichir()).get(application) or {}
    return reponse_maintenance(application, etat) if etat.get("active") else None


class MaintenanceIn(BaseModel):
    active: bool
    message: Optional[str] = Field(default=None, max_length=500)


def install_maintenance(g: dict) -> None:
    api = g["api"]

    def _origines() -> dict:
        from sessions_domaines_ext import origines_espaces  # adresses des espaces (URL_ESPACE_*), lues à chaque appel
        try:
            return origines_espaces()
        except Exception:  # noqa: BLE001
            return {}

    async def _maintenance_bloque(request: Request, role: str) -> Optional[JSONResponse]:
        return await requete_bloquee(request, role, _origines())

    g["_maintenance_bloque"] = _maintenance_bloque  # appelé par le middleware d'authentification de server.py

    def _public(etat: dict) -> dict:
        return {a: {"active": x["active"], "message": (x["message"] or MESSAGE_DEFAUT) if x["active"] else ""}
                for a, x in etat.items()}

    @api.get("/public/maintenance")
    async def maintenance_publique():
        return {"applications": _public(await rafraichir())}

    @api.get("/admin/maintenance")
    async def maintenance_admin():
        if _role_courant() != "admin":
            raise HTTPException(403, "Réservé aux administrateurs")
        etat = await rafraichir(force=True)
        return {"applications": [{"cle": a, "nom": nom, **etat[a]} for a, nom in APPLICATIONS.items()],
                "message_defaut": MESSAGE_DEFAUT, "origines_configurees": {a: bool(_origines().get(a)) for a in APPLICATIONS}}

    @api.put("/admin/maintenance/{application}")
    async def maintenance_regler(application: str, body: MaintenanceIn):
        if _role_courant() != "admin":
            raise HTTPException(403, "Réservé aux administrateurs")
        if application not in APPLICATIONS:
            raise HTTPException(404, "Application inconnue (Zayado Admin n'a pas de mode maintenance).")
        async with async_session() as db:
            ligne = await db.get(MaintenanceApplication, application)
            if ligne is None:
                ligne = MaintenanceApplication(application=application)
                db.add(ligne)
            ligne.active = body.active
            if body.message is not None:
                ligne.message = body.message.strip()
            ligne.maj_par, ligne.maj_le = _uid(), utcnow()
            await db.commit()
        etat = await rafraichir(force=True)
        log.warning("Maintenance %s : %s (par %s)", APPLICATIONS[application], "ACTIVÉE" if body.active else "désactivée", _uid())
        return {"cle": application, "nom": APPLICATIONS[application], **etat[application]}
