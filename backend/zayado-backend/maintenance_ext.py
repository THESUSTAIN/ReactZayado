"""Mode maintenance, application par application (Marketplace, Zayado App, Zayado Entreprise).

Réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement :
  • GET  /api/public/maintenance               (public)  état des trois applications, lu par les frontends ;
  • GET  /api/admin/maintenance                (admin)   état + auteur et date du dernier changement ;
  • PUT  /api/admin/maintenance/{application}  (admin)   {active, message} → effet immédiat.

Règles (demandées le 18/12/2026) :
  • Zayado Admin n'a pas de mode maintenance : il reste toujours accessible ;
  • les pages de connexion de toutes les applications restent accessibles (côté serveur : /api/auth/*,
    /api/connexion/* et /api/identite/oauth/* ne sont jamais bloqués) ; chacun se connecte normalement ;
  • après connexion, le SERVEUR vérifie les droits : un administrateur (rôle « admin » relu EN BASE, ou adresse
    de ADMIN_EMAILS, compte non suspendu — même règle que marketplace_acces_ext.est_admin_central) garde un
    accès normal ; tout autre utilisateur reçoit 503 « maintenance ». Le rôle écrit dans le jeton n'est jamais
    suffisant à lui seul (un administrateur rétrogradé perd l'exception dans les 15 s), et l'interface ne décide
    rien : elle lit `acces` dans GET /api/public/maintenance, calculé ici ;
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
import os

from sqlalchemy import Boolean, DateTime, String, Text, column, select, table
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, role_courant as _role_courant, uid_courant as _uid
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
# Fichiers lus par <img>/<video> (GET/HEAD seuls) : ils servent aussi le site zayado.net, les e-mails et les autres
# espaces. Une application en maintenance ne doit jamais vider les illustrations ailleurs (retest du 20/12).
_MEDIAS_TOUJOURS_LISIBLES = ("/api/vendeur/images/", "/api/vision/images/", "/api/medias/")


class MaintenanceApplication(Base):
    __tablename__ = "maintenance_applications"
    application: Mapped[str] = mapped_column(String(20), primary_key=True)
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    maj_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=True)


# Comptes, lus sans dépendre du modèle User de server.py (rôle, adresse, suspension).
_COMPTES = table("users", column("id"), column("role"), column("email"), column("bloque"))
_ADMINS: dict = {}          # uid → (horodatage, est administrateur) ; relu toutes les 15 s au plus
ADMIN_RELECTURE_S = 15


async def est_administrateur(uid: Optional[str]) -> bool:
    """Administrateur vérifié EN BASE (jamais d'après le jeton seul). En cas d'erreur de lecture : non."""
    if not uid or uid == DEMO_USER_ID:
        return False
    connu = _ADMINS.get(uid)
    if connu and time.time() - connu[0] < ADMIN_RELECTURE_S:
        return connu[1]
    try:
        async with async_session() as db:
            ligne = (await db.execute(select(_COMPTES.c.role, _COMPTES.c.email, _COMPTES.c.bloque)
                                      .where(_COMPTES.c.id == uid))).first()
    except Exception as e:  # noqa: BLE001
        log.warning("Rôle non vérifié pour la maintenance (%s) : accès administrateur refusé par prudence.", e)
        return False
    admins_env = {x.strip().lower() for x in os.environ.get("ADMIN_EMAILS", "").split(",") if x.strip()}
    ok = bool(ligne and not ligne.bloque and (ligne.role == "admin" or (ligne.email or "").lower() in admins_env))
    _ADMINS[uid] = (time.time(), ok)
    return ok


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


async def requete_bloquee(request: Request, uid_verifie: Optional[str], origines: dict) -> Optional[JSONResponse]:
    """Réponse 503 « maintenance » si l'appel vient d'une application en maintenance et que le compte connecté
    (jeton valide, `uid_verifie`) n'est pas administrateur EN BASE ; None sinon."""
    path = request.url.path
    if request.method == "OPTIONS" or not path.startswith("/api"):
        return None
    if path in ("/api", "/api/") or path.startswith(_TOUJOURS_OUVERTES):
        return None
    if request.method in ("GET", "HEAD") and path.startswith(_MEDIAS_TOUJOURS_LISIBLES):
        return None
    application = application_de_la_requete(request, origines)
    if not application:
        return None
    etat = (await rafraichir()).get(application) or {}
    if not etat.get("active") or await est_administrateur(uid_verifie):
        return None
    return reponse_maintenance(application, etat)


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

    async def _maintenance_bloque(request: Request, uid_verifie: Optional[str]) -> Optional[JSONResponse]:
        request.state.uid_verifie = uid_verifie   # lu par GET /api/public/maintenance (champ « acces »)
        return await requete_bloquee(request, uid_verifie, _origines())

    g["_maintenance_bloque"] = _maintenance_bloque  # appelé par le middleware d'authentification de server.py

    @api.get("/public/maintenance")
    async def maintenance_publique(request: Request):
        """État des applications et, pour le compte connecté, `acces` : décidé ICI après vérification du compte
        en base. Les frontends n'affichent la page de maintenance que si `acces` est faux."""
        etat = await rafraichir()
        admin = await est_administrateur(getattr(request.state, "uid_verifie", None)) \
            if any(x["active"] for x in etat.values()) else False
        return {"applications": {a: {"active": x["active"], "message": (x["message"] or MESSAGE_DEFAUT) if x["active"] else "",
                                     "acces": (not x["active"]) or admin} for a, x in etat.items()}}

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
