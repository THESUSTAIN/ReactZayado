"""Vérification de l'adresse e-mail des comptes créés par mot de passe (identité Zayado unique).

Principes :
  • seuls les comptes créés par mot de passe (POST /auth/register) ont une vérification « en attente » ; les comptes
    créés par lien magique, Google ou Facebook ont déjà prouvé leur adresse. Les comptes antérieurs à cette fonction
    n'ont pas de ligne et restent considérés comme vérifiés (aucune rupture pour les utilisateurs existants) ;
  • lien envoyé par e-mail : jeton aléatoire à usage unique, valable 48 h, stocké haché, placé après « # » dans l'adresse
    (jamais envoyé au serveur web ni dans les journaux) ; le lien CONFIRME l'adresse, il n'ouvre pas de session ;
  • preuve par un autre canal (lien magique, Google à e-mail vérifié) : l'adresse devient vérifiée ET le mot de passe
    choisi à l'inscription est neutralisé. Sans cela, quelqu'un pourrait créer un compte au nom d'une adresse qui n'est
    pas la sienne, attendre que la vraie personne s'y connecte avec Google, puis garder l'accès par mot de passe ;
  • actions qui exigent une adresse vérifiée : commander sur la Marketplace, demander le profil VENDEUR.
"""

import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle import evenements
from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from sessions_domaines_ext import origine, origines_espaces

log = logging.getLogger("zayado.verification_email")

DUREE_JETON = timedelta(hours=48)
DELAI_RENVOI = timedelta(seconds=60)
MESSAGE_NON_VERIFIEE = ("Confirmez d'abord votre adresse e-mail : ouvrez le lien que nous vous avons envoyé "
                        "(ou renvoyez-le depuis « Mon compte »).")


class VerificationEmail(Base):
    __tablename__ = "verifications_email"
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    email: Mapped[str] = mapped_column(String(255))                       # adresse à confirmer
    verifie_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    methode: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)   # lien, lien_magique, google
    jeton_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    jeton_expire: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    envoye_le: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    espace: Mapped[str] = mapped_column(String(20), default="app")          # interface où ouvrir le lien
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


def _h(jeton: str) -> str:
    return hashlib.sha256(jeton.encode()).hexdigest()


def _naif(dt: Optional[datetime]) -> Optional[datetime]:
    """SQLite relit sans fuseau, MySQL avec : comparaison en UTC naïf des deux côtés."""
    if dt is None:
        return None
    return dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo else dt


def _maintenant() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ─────────────── Fonctions partagées (import direct par la Marketplace) ───────────────

async def email_verifie(db: AsyncSession, user) -> bool:
    if user is None:
        return False
    v = await db.get(VerificationEmail, user.id)
    if v is None:
        return True   # compte antérieur, ou créé par un canal qui prouve déjà l'adresse
    return v.verifie_le is not None and (v.email or "").lower() == (user.email or "").lower()


async def exiger_email_verifie(db: AsyncSession, user) -> None:
    if not await email_verifie(db, user):
        raise HTTPException(403, MESSAGE_NON_VERIFIEE)


def install_verification_email(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    send_email, email_wrap, hash_mdp = g["send_email"], g["_email_wrap"], g["_hash_mdp"]

    async def _envoyer(db: AsyncSession, v: VerificationEmail) -> dict:
        """Nouveau jeton (l'ancien ne vaut plus rien), envoi de l'e-mail. Ne lève jamais : l'inscription doit aboutir."""
        jeton = secrets.token_urlsafe(32)
        v.jeton_hash, v.jeton_expire, v.envoye_le = _h(jeton), _maintenant() + DUREE_JETON, _maintenant()
        await db.commit()
        base = origines_espaces().get(v.espace) or origines_espaces().get("app") or ""
        lien = f"{base}/auth/verifier-email#jeton={jeton}" if base else ""
        envoye = False
        if lien.startswith("https://"):
            html = email_wrap(
                "<p>Bonjour,</p>"
                "<p>Confirmez votre adresse e-mail pour terminer la création de votre compte Zayado. "
                "Ce compte unique vous ouvre l'application, la Marketplace et votre espace Entreprise.</p>"
                f'<p style="margin:22px 0"><a href="{escape(lien, quote=True)}" style="background:#294174;color:#ffffff;'
                'padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Confirmer mon adresse</a></p>'
                "<p style=\"font-size:12px;color:#888\">Ce lien est valable 48 heures. Vous n'avez pas créé de compte ? "
                "Ignorez cet e-mail.</p>",
                logo_url=f"{origines_espaces().get('app') or base}/logo-zayado-bleu.png",
            )
            try:
                await send_email(to=v.email, subject="Confirmez votre adresse e-mail Zayado", html=html)
                envoye = True
            except Exception as e:  # noqa: BLE001
                log.warning("E-mail de vérification non envoyé : %s", type(e).__name__)
        reponse = {"envoye": envoye}
        if not envoye and lien.startswith("http://"):
            reponse["lien_direct"] = lien   # développement local uniquement (adresse http://localhost : pas d'e-mail possible)
        return reponse

    # ══════════ Inscription par mot de passe : vérification ouverte ══════════
    async def _compte_cree(db=None, user=None, origine: str = "", origine_web: str = "", **_):
        if db is None or user is None or origine != "mot_de_passe":
            return None
        v = await db.get(VerificationEmail, user.id)
        if v is None:
            v = VerificationEmail(user_id=user.id, email=(user.email or "").lower(), espace=espace_de(origine_web),
                                  cree_le=utcnow())
            db.add(v)
            await db.flush()
        return await _envoyer(db, v)

    evenements.abonner("compte.cree", _compte_cree)

    # ══════════ Adresse prouvée par un autre canal (lien magique, Google vérifié) ══════════
    async def _email_prouve(db=None, user=None, methode: str = "", **_):
        if db is None or user is None:
            return None
        v = await db.get(VerificationEmail, user.id)
        if v is None or (v.verifie_le is not None and v.email == (user.email or "").lower()):
            return None
        v.verifie_le, v.methode, v.email, v.jeton_hash = utcnow(), (methode or "canal")[:20], (user.email or "").lower(), None
        # Le mot de passe choisi à l'inscription n'a jamais été rattaché à cette adresse : il est neutralisé.
        user.password_hash = hash_mdp(secrets.token_hex(32))
        await db.commit()
        log.info("Adresse confirmée par %s ; mot de passe d'inscription neutralisé (compte %s)", methode, user.id)
        return True

    evenements.abonner("email.prouve", _email_prouve)

    # ══════════ Routes ══════════
    async def _compte(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous avec votre compte Zayado.")
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(401, "Session invalide.")
        return u

    @api.get("/auth/verification-email", tags=["auth"])
    async def etat_verification(db: AsyncSession = Depends(get_db)):
        u = await _compte(db)
        v = await db.get(VerificationEmail, u.id)
        return {"email": u.email, "verifie": await email_verifie(db, u),
                "envoye_le": v.envoye_le.isoformat() if v and v.envoye_le else None}

    class EnvoyerIn(BaseModel):
        espace: Optional[str] = Field(default=None, max_length=20)

    @api.post("/auth/verification-email/envoyer", tags=["auth"])
    async def renvoyer(body: EnvoyerIn = None, db: AsyncSession = Depends(get_db)):
        u = await _compte(db)
        if await email_verifie(db, u):
            raise HTTPException(409, "Votre adresse e-mail est déjà confirmée.")
        v = await db.get(VerificationEmail, u.id)
        if v.envoye_le and _maintenant() - _naif(v.envoye_le) < DELAI_RENVOI:
            raise HTTPException(429, "Un e-mail vient d'être envoyé. Patientez une minute avant d'en demander un autre.")
        if body and body.espace in origines_espaces() and origines_espaces().get(body.espace):
            v.espace = body.espace
        v.email = (u.email or "").lower()
        return await _envoyer(db, v)

    class ConfirmerIn(BaseModel):
        jeton: str = Field(min_length=20, max_length=100)

    @api.post("/auth/verification-email/confirmer", tags=["auth"])
    async def confirmer(body: ConfirmerIn, db: AsyncSession = Depends(get_db)):
        refus = HTTPException(400, "Ce lien de confirmation est invalide ou expiré. Demandez-en un nouveau depuis « Mon compte ».")
        v = (await db.execute(select(VerificationEmail).where(VerificationEmail.jeton_hash == _h(body.jeton.strip()))))\
            .scalar_one_or_none()
        if v is None or not v.jeton_expire or _naif(v.jeton_expire) < _maintenant():
            raise refus
        u = await db.get(User, v.user_id)
        if u is None or (u.email or "").lower() != v.email:
            raise refus
        # Usage unique garanti par la base : une seule requête peut effacer ce jeton.
        r = await db.execute(update(VerificationEmail)
                             .where(VerificationEmail.user_id == v.user_id, VerificationEmail.jeton_hash == v.jeton_hash)
                             .values(jeton_hash=None, verifie_le=utcnow(), methode="lien"))
        await db.commit()
        if r.rowcount != 1:
            raise refus
        return {"ok": True, "email": u.email}


def espace_de(origine_web: str) -> str:
    """Interface d'où vient l'inscription (en-tête Origin), pour ouvrir le lien de confirmation au même endroit."""
    o = origine(origine_web or "")
    if o:
        for nom, url in origines_espaces().items():
            if url and url == o:
                return nom
    return "app"
