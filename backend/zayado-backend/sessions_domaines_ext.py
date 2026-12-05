"""Session commune aux trois frontends (app., admin., entreprise.) et déconnexion globale.

Chaque domaine garde son propre jeton (le stockage du navigateur est propre à chaque domaine). Pour passer
d'un domaine à l'autre sans se reconnecter :
  1. POST /api/auth/transfert {espace, chemin}   (connecté) → code aléatoire, usage unique, 60 s, lié au compte
     et au domaine cible ; renvoie l'adresse de retour du domaine cible avec le code dans le FRAGMENT (#code=…),
     jamais transmis au serveur, ni aux journaux, ni aux sites tiers (Referer) ;
  2. POST /api/auth/transfert/echange {code}       (public, appelé PAR le domaine cible) → le serveur vérifie
     le code (empreinte SHA-256 en base), son délai, son usage unique (mise à jour atomique) et que l'appel
     vient bien du domaine prévu (en-tête Origin), revérifie le compte (suspension, rôle admin en base),
     puis renvoie un jeton dans le CORPS de la réponse. Aucun jeton dans une URL.
  3. POST /api/auth/deconnexion-globale            (connecté) → incrémente la version de session du compte :
     tous ses jetons, sur les trois domaines et tous les appareils, sont refusés dès la requête suivante.

Domaines : URL_ESPACE_APP (défaut PUBLIC_FRONTEND_URL), URL_ESPACE_ADMIN, URL_ESPACE_ENTREPRISE,
URL_ESPACE_MARKETPLACE (défaut MARKETPLACE_URL) — la Marketplace est ouverte à tout compte non suspendu.
Un espace sans adresse configurée est inactif : sans ces variables, rien ne change pour l'application actuelle.
Bascule : BASCULE_ESPACES (ex. « admin ») — les anciennes adresses du tableau de bord (/admin) renvoient alors
vers le domaine dédié. Une adresse configurée SANS bascule permet de tester le nouveau domaine sans rien changer
pour les utilisateurs ; retirer un espace de BASCULE_ESPACES rétablit l'ancienne adresse immédiatement.
Les droits restent vérifiés par chaque route du backend ; ce module ne fait que transporter la session.
"""
import hashlib
import logging
import os
import secrets
import time
from typing import Optional
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import BigInteger, Integer, String, delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db

log = logging.getLogger("zayado.sessions")

DUREE_CODE_S = 60
RAFRAICHISSEMENT_S = 15
ESPACES = ("app", "admin", "entreprise", "marketplace")

# Versions de session > 0 (comptes passés par une déconnexion globale), relues toutes les 15 s.
_VERSIONS: dict = {"t": 0.0, "v": {}}


class SessionCompte(Base):
    __tablename__ = "sessions_comptes"
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, default=0)
    maj_ts: Mapped[int] = mapped_column(BigInteger, default=0)


class TransfertSession(Base):
    __tablename__ = "auth_transferts"
    code_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    espace: Mapped[str] = mapped_column(String(20))
    origine: Mapped[str] = mapped_column(String(255))
    expire_ts: Mapped[int] = mapped_column(BigInteger, index=True)
    utilise_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    cree_ts: Mapped[int] = mapped_column(BigInteger)


def origine(url: str) -> Optional[str]:
    """« https://admin.zayado.net/x » → « https://admin.zayado.net » ; None si l'adresse n'est pas exploitable."""
    p = urlsplit((url or "").strip())
    if p.scheme not in ("https", "http") or not p.hostname:
        return None
    if p.scheme == "http" and p.hostname not in ("localhost", "127.0.0.1"):
        return None  # en clair : seulement en développement local
    return f"{p.scheme}://{p.hostname}" + (f":{p.port}" if p.port else "")


def origines_espaces() -> dict:
    brut = {"app": os.environ.get("URL_ESPACE_APP") or os.environ.get("PUBLIC_FRONTEND_URL") or "",
            "admin": os.environ.get("URL_ESPACE_ADMIN") or "",
            "entreprise": os.environ.get("URL_ESPACE_ENTREPRISE") or "",
            # Vitrine Marketplace (Next.js) : même identité, profils propres (marketplace_acces_ext).
            "marketplace": os.environ.get("URL_ESPACE_MARKETPLACE") or os.environ.get("MARKETPLACE_URL") or ""}
    return {k: origine(v) for k, v in brut.items()}


def espaces_bascules() -> list:
    """Espaces dont l'ancienne adresse sur app.zayado.net renvoie vers leur domaine (seulement s'ils sont configurés)."""
    urls = origines_espaces()
    demandes = {x.strip().lower() for x in (os.environ.get("BASCULE_ESPACES") or "").split(",") if x.strip()}
    return [e for e in ESPACES if e not in ("app", "marketplace") and e in demandes and urls[e]]


def empreinte(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def chemin_sur(chemin: Optional[str]) -> str:
    """Chemin interne uniquement (« /… », jamais « //hôte » ni une adresse complète)."""
    c = (chemin or "/").strip()
    if not c.startswith("/") or c.startswith("//") or "\\" in c or any(ord(x) < 32 for x in c):
        return "/"
    return c[:500]


async def creer_code_transfert(db: AsyncSession, user_id: str, espace: str, chemin: Optional[str]) -> str:
    """Code à usage unique (60 s) vers un espace configuré ; renvoie l'adresse de retour (code dans le fragment).
    L'appelant a déjà vérifié le compte et ses droits ; commit inclus."""
    cible = origines_espaces().get(espace)
    if not cible:
        raise HTTPException(404, "Cet espace n'est pas encore ouvert.")
    maintenant = int(time.time())
    await db.execute(delete(TransfertSession).where(TransfertSession.expire_ts < maintenant - 86400))
    code = secrets.token_urlsafe(32)
    db.add(TransfertSession(code_hash=empreinte(code), user_id=user_id, espace=espace, origine=cible,
                            expire_ts=maintenant + DUREE_CODE_S, cree_ts=maintenant))
    await db.commit()
    return f"{cible}/auth/retour#code={code}&suite={chemin_sur(chemin)}"


async def rafraichir_versions(force: bool = False) -> None:
    if not force and time.time() - _VERSIONS["t"] < RAFRAICHISSEMENT_S:
        return
    try:
        async with async_session() as db:
            lignes = (await db.execute(select(SessionCompte.user_id, SessionCompte.version)
                                       .where(SessionCompte.version > 0))).all()
        _VERSIONS["v"] = {u: v for u, v in lignes}
        _VERSIONS["t"] = time.time()
    except Exception as e:  # noqa: BLE001 — table absente au premier démarrage, base indisponible : on garde l'état connu
        log.warning("Versions de session indisponibles : %s", type(e).__name__)
        _VERSIONS["t"] = time.time()


def version_session(uid: str) -> int:
    return int(_VERSIONS["v"].get(uid, 0))


async def session_revoquee(uid: str, version_jeton) -> bool:
    """Vrai si le jeton date d'avant la dernière déconnexion globale du compte (jetons anciens : version 0)."""
    await rafraichir_versions()
    try:
        v = int(version_jeton or 0)
    except (TypeError, ValueError):
        v = 0
    return v < version_session(uid)


def install_sessions_domaines(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    creer_token = g["_creer_token"]

    g["_version_session"] = version_session
    g["_session_revoquee"] = session_revoquee
    g["_rafraichir_sessions"] = rafraichir_versions

    async def _compte(db: AsyncSession, uid: str):
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connexion requise.")
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(401, "Session invalide.")
        if getattr(u, "bloque", False):
            raise HTTPException(403, "Ton compte est suspendu. Écris à contact@zayado.net si tu penses que c'est une erreur.")
        return u

    def _autorise(u, espace: str) -> bool:
        return espace != "admin" or u.role == "admin"

    class TransfertIn(BaseModel):
        espace: str
        chemin: Optional[str] = "/"

    class EchangeIn(BaseModel):
        code: str

    @api.get("/auth/espaces", tags=["auth"])
    async def espaces(db: AsyncSession = Depends(get_db)):
        """Adresses des trois espaces et ceux auxquels le compte connecté a droit (vérifié en base)."""
        u = await _compte(db, _uid())
        urls = origines_espaces()
        return {"espaces": urls, "autorises": [e for e in ESPACES if urls[e] and _autorise(u, e)], "role": u.role,
                "bascule": espaces_bascules()}

    @api.get("/auth/espaces/publics", tags=["auth"])
    async def espaces_publics():
        """PUBLIC : adresses des espaces et bascules en cours (rien sur le compte). Sert aux anciennes adresses du
        tableau de bord ouvertes sans session (invitation d'équipe, lien d'e-mail) pour rejoindre le bon domaine."""
        urls = origines_espaces()
        return {"espaces": {k: v for k, v in urls.items() if v}, "bascule": espaces_bascules()}

    @api.post("/auth/transfert", tags=["auth"])
    async def creer_transfert(body: TransfertIn, db: AsyncSession = Depends(get_db)):
        if body.espace not in ESPACES:
            raise HTTPException(422, "Espace inconnu.")
        cible = origines_espaces()[body.espace]
        if not cible:
            raise HTTPException(404, "Cet espace n'est pas encore ouvert.")
        u = await _compte(db, _uid())
        if not _autorise(u, body.espace):
            raise HTTPException(403, "Accès réservé.")
        return {"url": await creer_code_transfert(db, u.id, body.espace, body.chemin), "expire_dans": DUREE_CODE_S}

    @api.post("/auth/transfert/echange", tags=["auth"])
    async def echanger_transfert(body: EchangeIn, request: Request, db: AsyncSession = Depends(get_db)):
        refus = HTTPException(401, "Lien de connexion expiré ou déjà utilisé. Reconnecte-toi.")
        code = (body.code or "").strip()
        if not 20 <= len(code) <= 100:
            raise refus
        t = await db.get(TransfertSession, empreinte(code))
        maintenant = int(time.time())
        if t is None or t.utilise_ts is not None or t.expire_ts < maintenant:
            raise refus
        if origine(request.headers.get("origin") or "") != t.origine:
            log.warning("Transfert de session refusé : origine inattendue pour l'espace %s", t.espace)
            raise refus
        # Usage unique garanti par la base : une seule requête peut passer utilise_ts de NULL à une valeur.
        r = await db.execute(update(TransfertSession)
                             .where(TransfertSession.code_hash == t.code_hash, TransfertSession.utilise_ts.is_(None))
                             .values(utilise_ts=maintenant))
        await db.commit()
        if r.rowcount != 1:
            raise refus
        u = await _compte(db, t.user_id)
        if not _autorise(u, t.espace):
            raise HTTPException(403, "Accès réservé.")
        await rafraichir_versions(force=True)
        return {"access_token": creer_token(u.id, u.role), "email": u.email, "role": u.role, "espace": t.espace}

    @api.post("/auth/deconnexion-globale", tags=["auth"])
    async def deconnexion_globale(db: AsyncSession = Depends(get_db)):
        """Invalide tous les jetons du compte (trois domaines, tous appareils)."""
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connexion requise.")
        s = await db.get(SessionCompte, uid)
        if s is None:
            s = SessionCompte(user_id=uid, version=0)
            db.add(s)
        s.version = int(s.version or 0) + 1
        s.maj_ts = int(time.time())
        await db.commit()
        _VERSIONS["v"][uid] = s.version
        return {"ok": True}

    log.info("Sessions entre domaines installées (espaces configurés : %s).",
             ", ".join(k for k, v in origines_espaces().items() if v) or "aucun")
