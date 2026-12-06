"""E-mails par application : paramètres d'expédition, templates versionnés et journal des envois.

Trois espaces dans Admin › Paramètres › E-mails :
  1. le fournisseur global (email_config_ext) — identifiants saisis une seule fois, partagés ;
  2. Marketplace Email Settings (application « marketplace ») ;
  3. Zayado App Email Settings (application « app »).

Isolation stricte : chaque paramètre, template et version porte son application. Toutes les requêtes
filtrent sur l'application de l'adresse ; un template de la Marketplace n'est jamais lu pour Zayado App,
et inversement (même identifiant → 404). Seuls les identifiants du fournisseur sont communs.

Templates : brouillon modifiable (éditeur visuel, HTML ou texte brut) ; « Publier » fige une version
numérotée ; seule la version publiée part. Toute version peut être restaurée dans le brouillon.
Sans template publié, le texte d'origine du code est utilisé (aucune régression).

Journal : application, type, destinataire, fournisseur, date, statut, identifiant du message, erreur.
Jamais de mot de passe, de clé ni de jeton (les liens sont retirés des messages d'erreur).
"""

import logging
import re
import time
import uuid
from datetime import datetime, timezone
from html import escape, unescape
from typing import Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, Integer, String, Text, UniqueConstraint, delete, func, select
from sqlalchemy.dialects.mysql import MEDIUMTEXT
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db

log = logging.getLogger("zayado.email.modeles")

APPLICATIONS = {"marketplace": "Marketplace", "app": "Zayado App"}
LANGUES = {"fr": "Français", "en": "English", "es": "Español", "de": "Deutsch", "it": "Italiano", "pt": "Português", "nl": "Nederlands"}
DUREE_LIEN_DEFAUT, DUREE_LIEN_MIN, DUREE_LIEN_MAX = 15, 5, 1440

VARIABLES_COMMUNES = {
    "application": "Nom de l'application (Marketplace ou Zayado App)",
    "email": "Adresse du destinataire",
    "annee": "Année en cours",
}
# Types d'e-mails envoyés par le code. Un template d'un autre identifiant peut exister (brouillon, copie) sans être envoyé.
TYPES = {
    "lien_magique": {
        "libelle": "Lien magique (connexion sans mot de passe)",
        "variables": {"lien": "Adresse du lien de connexion (obligatoire)", "duree_minutes": "Durée de validité du lien, en minutes"},
        "obligatoires": ("lien",),
    },
}
EXEMPLES = {"lien": "https://zayado.net/login?token=exemple", "duree_minutes": "15", "email": "exemple@zayado.net"}

# Hooks posés par server.py (enveloppe Zayado, contrôle de sécurité des e-mails, envoi).
_SERVEUR: dict = {"envelopper": None, "verifier": None, "envoyer": None}

_BOUTON = ('<p style="margin:22px 0"><a href="{{lien}}" style="background:#DEC2A3;color:#0B1F3A;padding:12px 22px;'
           'border-radius:10px;text-decoration:none;font-weight:bold">{libelle}</a></p>')

# Textes d'origine (ceux du code avant les templates) : utilisés tant qu'aucune version n'est publiée.
DEFAUTS = {
    ("app", "lien_magique", "fr"): {
        "sujet": "Ton lien de connexion Zayado",
        "html": ('<p>Bonjour,</p><p>Voici ton lien de connexion à Zayado. Il est valable {{duree_minutes}} minutes et ne fonctionne '
                 "qu'une fois.</p>" + _BOUTON.replace("{libelle}", "Me connecter")
                 + '<p style="font-size:12px;color:#888">Tu n\'as pas demandé ce lien ? Ignore cet e-mail.</p>'),
    },
    ("app", "lien_magique", "en"): {
        "sujet": "Your Zayado sign-in link",
        "html": ("<p>Hello,</p><p>Here is your Zayado sign-in link. It is valid for {{duree_minutes}} minutes and works only once.</p>"
                 + _BOUTON.replace("{libelle}", "Sign in")
                 + '<p style="font-size:12px;color:#888">Didn\'t ask for this link? Just ignore this e-mail.</p>'),
    },
    ("marketplace", "lien_magique", "fr"): {
        "sujet": "Votre lien de connexion à la Marketplace Zayado",
        "html": ("<p>Bonjour,</p><p>Voici votre lien de connexion à la Marketplace Zayado. Il est valable {{duree_minutes}} minutes "
                 "et ne fonctionne qu'une fois.</p>" + _BOUTON.replace("{libelle}", "Accéder à la Marketplace")
                 + '<p style="font-size:12px;color:#888">Vous n\'avez pas demandé ce lien ? Ignorez cet e-mail.</p>'),
    },
    ("marketplace", "lien_magique", "en"): {
        "sujet": "Your Zayado Marketplace sign-in link",
        "html": ("<p>Hello,</p><p>Here is your Zayado Marketplace sign-in link. It is valid for {{duree_minutes}} minutes and works only once.</p>"
                 + _BOUTON.replace("{libelle}", "Go to the Marketplace")
                 + '<p style="font-size:12px;color:#888">Didn\'t ask for this link? Just ignore this e-mail.</p>'),
    },
}


# ─────────────── Tables ───────────────

# Contenu d'un template : MEDIUMTEXT sur MariaDB/MySQL (TEXT y est limité à 64 Ko).
TexteLong = Text().with_variant(MEDIUMTEXT(), "mysql", "mariadb")

class EmailAppParametres(Base):
    """Paramètres d'expédition propres à une application (jamais partagés)."""
    __tablename__ = "email_app_parametres"
    application: Mapped[str] = mapped_column(String(20), primary_key=True)
    expediteur_nom: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    expediteur_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    repondre_a: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    langue_defaut: Mapped[str] = mapped_column(String(8), default="fr")
    lien_magique_minutes: Mapped[int] = mapped_column(Integer, default=DUREE_LIEN_DEFAUT)
    logo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    maj_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class EmailModele(Base):
    """Template d'une application : brouillon courant + pointeur vers la version publiée."""
    __tablename__ = "email_modeles"
    __table_args__ = (UniqueConstraint("application", "cle", "langue", name="uq_email_modele_app_cle_langue"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    application: Mapped[str] = mapped_column(String(20), index=True)
    cle: Mapped[str] = mapped_column(String(60))
    langue: Mapped[str] = mapped_column(String(8), default="fr")
    nom: Mapped[str] = mapped_column(String(120))
    sujet: Mapped[str] = mapped_column(String(255), default="")
    html: Mapped[str] = mapped_column(TexteLong, default="")
    texte: Mapped[str] = mapped_column(TexteLong, default="")
    editeur: Mapped[str] = mapped_column(String(10), default="visuel")
    envelopper: Mapped[bool] = mapped_column(Boolean, default=True)
    version_publiee: Mapped[int] = mapped_column(Integer, default=0)
    cree_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    maj_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    maj_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class EmailModeleVersion(Base):
    """Version publiée (figée) d'un template — historique et restauration."""
    __tablename__ = "email_modele_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    modele_id: Mapped[str] = mapped_column(String(36), index=True)
    application: Mapped[str] = mapped_column(String(20), index=True)
    numero: Mapped[int] = mapped_column(Integer)
    sujet: Mapped[str] = mapped_column(String(255), default="")
    html: Mapped[str] = mapped_column(TexteLong, default="")
    texte: Mapped[str] = mapped_column(TexteLong, default="")
    envelopper: Mapped[bool] = mapped_column(Boolean, default=True)
    note: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    publie_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    publie_par: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)


class EmailJournal(Base):
    """Un envoi d'e-mail (réussi ou non). Aucun secret ni jeton."""
    __tablename__ = "email_journal"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    ts: Mapped[int] = mapped_column(BigInteger, index=True)
    application: Mapped[str] = mapped_column(String(20), index=True)
    type_email: Mapped[str] = mapped_column(String(60))
    destinataire: Mapped[str] = mapped_column(String(255))
    fournisseur: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    statut: Mapped[str] = mapped_column(String(10))
    message_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    erreur: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)


# ─────────────── Rendu ───────────────

_VAR = re.compile(r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}")


def variables_autorisees(cle: str) -> dict:
    return {**VARIABLES_COMMUNES, **(TYPES.get(cle, {}).get("variables") or {})}


def rendre(gabarit: str, valeurs: dict, html: bool) -> str:
    def _v(m):
        x = str(valeurs.get(m.group(1), ""))
        return escape(x, quote=True) if html else x
    return _VAR.sub(_v, gabarit or "")


def variables_utilisees(*textes: str) -> set:
    return {m.group(1) for t in textes for m in _VAR.finditer(t or "")}


def html_vers_texte(html: str) -> str:
    """Version texte brut d'un HTML simple (liens conservés entre parenthèses)."""
    t = re.sub(r'<a\s[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r"\2 (\1)", html or "", flags=re.I | re.S)
    t = re.sub(r"<(br|/p|/div|/h[1-6]|/li|/tr)\s*/?>", "\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"[ \t]+", " ", unescape(t))
    return re.sub(r"\n\s*\n+", "\n\n", t).strip()


def _sans_jeton(texte: str) -> str:
    """Le journal ne garde jamais de lien (il peut contenir un jeton de connexion)."""
    return re.sub(r"https?://\S+", "[lien]", texte or "")


def _ts_iso(ts: Optional[int]) -> Optional[str]:
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if ts else None


# ─────────────── Lecture (envoi) ───────────────

def _params_dict(p: Optional[EmailAppParametres], application: str) -> dict:
    return {
        "application": application,
        "expediteur_nom": (p.expediteur_nom if p else None) or "",
        "expediteur_email": (p.expediteur_email if p else None) or "",
        "repondre_a": (p.repondre_a if p else None) or "",
        "langue_defaut": (p.langue_defaut if p else None) or "fr",
        "lien_magique_minutes": (p.lien_magique_minutes if p and p.lien_magique_minutes else DUREE_LIEN_DEFAUT),
        "logo_url": (p.logo_url if p else None) or "",
        "maj_le": _ts_iso(p.maj_ts) if p else None,
    }


async def parametres(application: str, db: Optional[AsyncSession] = None) -> dict:
    async def _lire(s):
        return _params_dict(await s.get(EmailAppParametres, application), application)
    try:
        if db is not None:
            return await _lire(db)
        async with async_session() as s:
            return await _lire(s)
    except Exception as e:  # noqa: BLE001 — table absente ou base indisponible : valeurs d'origine
        log.warning("Paramètres e-mail %s non lus (%s) : valeurs par défaut.", application, type(e).__name__)
        return _params_dict(None, application)


async def duree_lien_magique(application: str) -> int:
    return int((await parametres(application))["lien_magique_minutes"])


def _defaut(application: str, cle: str, langue: str) -> Optional[dict]:
    d = DEFAUTS.get((application, cle, langue))
    return {"sujet": d["sujet"], "html": d["html"], "texte": "", "envelopper": True} if d else None


async def modele_publie(application: str, cle: str, langue: str) -> Optional[dict]:
    """Version publiée de CETTE application (langue demandée, puis français), sinon texte d'origine."""
    langues = [langue] + (["fr"] if langue != "fr" else [])
    try:
        async with async_session() as s:
            for lg in langues:
                m = (await s.execute(select(EmailModele).where(
                    EmailModele.application == application, EmailModele.cle == cle, EmailModele.langue == lg))).scalar_one_or_none()
                if m and m.version_publiee:
                    v = (await s.execute(select(EmailModeleVersion).where(
                        EmailModeleVersion.modele_id == m.id, EmailModeleVersion.application == application,
                        EmailModeleVersion.numero == m.version_publiee))).scalar_one_or_none()
                    if v:
                        return {"sujet": v.sujet, "html": v.html, "texte": v.texte, "envelopper": v.envelopper}
    except Exception as e:  # noqa: BLE001
        log.warning("Template %s/%s non lu (%s) : texte d'origine.", application, cle, type(e).__name__)
    for lg in langues:
        d = _defaut(application, cle, lg)
        if d:
            return d
    return None


def _composer(application: str, cle: str, modele: dict, params: dict, a: str, valeurs: dict) -> dict:
    vals = {"application": APPLICATIONS[application], "email": a, "annee": str(datetime.now(timezone.utc).year), **valeurs}
    corps = rendre(modele["html"], vals, html=True)
    env = _SERVEUR.get("envelopper")
    html = env(corps, logo_url=params.get("logo_url") or "") if (modele.get("envelopper", True) and env) else corps
    return {"sujet": rendre(modele["sujet"], vals, html=False)[:255], "html": html,
            "texte": rendre(modele.get("texte") or "", vals, html=False) or html_vers_texte(corps)}


async def envoyer_modele(application: str, cle: str, a: str, valeurs: dict, langue: Optional[str] = None,
                         logo_defaut: str = "") -> Optional[str]:
    """Envoie le template publié de l'application. Lève l'erreur d'envoi (déjà journalisée)."""
    if application not in APPLICATIONS:
        raise ValueError("Application inconnue.")
    params = await parametres(application)
    if not params["logo_url"] and logo_defaut:
        params = {**params, "logo_url": logo_defaut}
    modele = await modele_publie(application, cle, (langue or params["langue_defaut"]).lower()[:8])
    if modele is None:
        raise ValueError(f"Aucun template « {cle} » pour {APPLICATIONS[application]}.")
    e = _composer(application, cle, modele, params, a, valeurs)
    return await _SERVEUR["envoyer"](to=a, subject=e["sujet"], html=e["html"], texte=e["texte"], application=application,
                                     type_email=cle, expediteur=_expediteur(params))


def _expediteur(params: dict) -> dict:
    return {"nom": params.get("expediteur_nom") or "", "adresse": params.get("expediteur_email") or "",
            "repondre_a": params.get("repondre_a") or ""}


async def journaliser(*, application: str, type_email: str, destinataire: str, fournisseur: str,
                      statut: str, message_id: Optional[str] = None, erreur: Optional[str] = None) -> None:
    """N'interrompt jamais un envoi : une erreur de journal est seulement tracée."""
    try:
        async with async_session() as s:
            s.add(EmailJournal(ts=int(time.time()), application=(application if application in APPLICATIONS else "app"),
                               type_email=(type_email or "autre")[:60], destinataire=(destinataire or "")[:255],
                               fournisseur=(fournisseur or "")[:120], statut=statut[:10],
                               message_id=(str(message_id)[:255] if message_id else None),
                               erreur=(_sans_jeton(erreur)[:500] if erreur else None)))
            await s.commit()
    except Exception as e:  # noqa: BLE001
        log.warning("Journal des e-mails non écrit (%s).", type(e).__name__)


# ─────────────── Administration ───────────────

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_CLE = re.compile(r"^[a-z][a-z0-9_]{1,59}$")


def install_email_modeles(g: dict) -> None:
    api = g["api"]
    admin = Depends(g["exiger_role"]("admin"))
    User = g["User"]

    def _app(application: str) -> str:
        if application not in APPLICATIONS:
            raise HTTPException(404, "Application inconnue (marketplace ou app).")
        return application

    async def _email_de(db: AsyncSession, uid: Optional[str]) -> Optional[str]:
        u = await db.get(User, uid) if uid else None
        return u.email if u else None

    async def _modele(db: AsyncSession, application: str, mid: str) -> EmailModele:
        m = (await db.execute(select(EmailModele).where(EmailModele.id == mid, EmailModele.application == application))).scalar_one_or_none()
        if m is None:  # un template d'une autre application est introuvable ici (isolation)
            raise HTTPException(404, "Template introuvable pour cette application.")
        return m

    def _controler(application: str, cle: str, sujet: str, html: str, texte: str, params: dict) -> None:
        """Variables connues, lien obligatoire présent, et e-mail conforme aux règles de sécurité (liens https…)."""
        autorisees = variables_autorisees(cle)
        inconnues = variables_utilisees(sujet, html, texte) - set(autorisees)
        if inconnues:
            raise HTTPException(422, "Variable inconnue : " + ", ".join("{{" + v + "}}" for v in sorted(inconnues))
                                + ". Variables possibles : " + ", ".join("{{" + v + "}}" for v in autorisees) + ".")
        manquantes = [v for v in TYPES.get(cle, {}).get("obligatoires", ()) if v not in variables_utilisees(sujet, html, texte)]
        if manquantes:
            raise HTTPException(422, "Variable obligatoire absente : " + ", ".join("{{" + v + "}}" for v in manquantes) + ".")
        if not (sujet or "").strip():
            raise HTTPException(422, "L'objet de l'e-mail est obligatoire.")
        e = _composer(application, cle, {"sujet": sujet, "html": html, "texte": texte, "envelopper": True}, params,
                      EXEMPLES["email"], {**EXEMPLES, "duree_minutes": str(params["lien_magique_minutes"])})
        verif = _SERVEUR.get("verifier")
        if verif:
            try:
                verif(e["sujet"], e["html"])
            except ValueError as err:
                raise HTTPException(422, f"E-mail refusé par le contrôle de sécurité : {err}") from None

    def _vue_modele(m: EmailModele, complet: bool = False) -> dict:
        d = {"id": m.id, "application": m.application, "cle": m.cle, "langue": m.langue, "nom": m.nom,
             "type_connu": m.cle in TYPES, "version_publiee": m.version_publiee, "maj_le": _ts_iso(m.maj_ts), "par_defaut": False}
        if complet:
            d.update(sujet=m.sujet, html=m.html, texte=m.texte, editeur=m.editeur, envelopper=m.envelopper)
        return d

    # ── Paramètres d'expédition ──

    @api.get("/admin/email/apps/{application}/parametres")
    async def email_app_parametres(application: str, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        return {**(await parametres(a, db)), "libelle": APPLICATIONS[a], "langues": LANGUES,
                "duree_min": DUREE_LIEN_MIN, "duree_max": DUREE_LIEN_MAX}

    class ParametresIn(BaseModel):
        expediteur_nom: str = Field(default="", max_length=120)
        expediteur_email: str = Field(default="", max_length=255)
        repondre_a: str = Field(default="", max_length=255)
        langue_defaut: str = Field(default="fr", max_length=8)
        lien_magique_minutes: int = DUREE_LIEN_DEFAUT
        logo_url: str = Field(default="", max_length=500)

    @api.put("/admin/email/apps/{application}/parametres")
    async def email_app_parametres_maj(application: str, body: ParametresIn, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        erreurs = []
        for champ, v in (("Adresse d'expédition", body.expediteur_email), ("Adresse de réponse", body.repondre_a)):
            if v.strip() and not _EMAIL.match(v.strip()):
                erreurs.append(f"{champ} invalide.")
        if body.langue_defaut not in LANGUES:
            erreurs.append("Langue par défaut inconnue.")
        if not DUREE_LIEN_MIN <= body.lien_magique_minutes <= DUREE_LIEN_MAX:
            erreurs.append(f"Durée du lien magique : entre {DUREE_LIEN_MIN} et {DUREE_LIEN_MAX} minutes.")
        if body.logo_url.strip() and not body.logo_url.strip().lower().startswith("https://"):
            erreurs.append("Le logo doit être une adresse https://.")
        if erreurs:
            raise HTTPException(422, " ".join(erreurs))
        p = await db.get(EmailAppParametres, a)
        if p is None:
            p = EmailAppParametres(application=a)
            db.add(p)
        p.expediteur_nom, p.expediteur_email = body.expediteur_nom.strip() or None, body.expediteur_email.strip().lower() or None
        p.repondre_a, p.langue_defaut = body.repondre_a.strip().lower() or None, body.langue_defaut
        p.lien_magique_minutes, p.logo_url = body.lien_magique_minutes, body.logo_url.strip() or None
        p.maj_ts, p.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        log.info("E-mails %s : paramètres d'expédition modifiés par %s.", a, _uid())
        return await email_app_parametres(a, db)

    # ── Templates ──

    @api.get("/admin/email/apps/{application}/modeles")
    async def email_modeles(application: str, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        lignes = (await db.execute(select(EmailModele).where(EmailModele.application == a)
                                   .order_by(EmailModele.cle, EmailModele.langue))).scalars().all()
        modeles = [_vue_modele(m) for m in lignes]
        presents = {(m.cle, m.langue) for m in lignes}
        # Textes d'origine pas encore personnalisés : affichés pour être « créés depuis l'original ».
        for (app_d, cle, lg) in DEFAUTS:
            if app_d == a and (cle, lg) not in presents:
                modeles.append({"id": None, "application": a, "cle": cle, "langue": lg, "nom": TYPES[cle]["libelle"],
                                "type_connu": True, "version_publiee": 0, "maj_le": None, "par_defaut": True})
        types = {c: {"libelle": t["libelle"], "variables": variables_autorisees(c), "obligatoires": list(t.get("obligatoires", ()))}
                 for c, t in TYPES.items()}
        return {"application": a, "libelle": APPLICATIONS[a], "modeles": modeles, "types": types,
                "variables_communes": VARIABLES_COMMUNES, "langues": LANGUES}

    class CreerIn(BaseModel):
        cle: str = Field(max_length=60)
        langue: str = Field(default="fr", max_length=8)
        nom: str = Field(default="", max_length=120)

    async def _creer(db: AsyncSession, a: str, cle: str, langue: str, nom: str, contenu: Optional[dict]) -> EmailModele:
        if not _CLE.match(cle):
            raise HTTPException(422, "Identifiant du template : lettres minuscules, chiffres et _ (ex. lien_magique).")
        if langue not in LANGUES:
            raise HTTPException(422, "Langue inconnue.")
        existe = (await db.execute(select(EmailModele.id).where(EmailModele.application == a, EmailModele.cle == cle,
                                                                EmailModele.langue == langue))).scalar_one_or_none()
        if existe:
            raise HTTPException(409, "Ce template existe déjà dans cette langue pour cette application.")
        contenu = contenu or _defaut(a, cle, langue) or _defaut(a, cle, "fr") or {"sujet": "", "html": "", "texte": "", "envelopper": True}
        now = int(time.time())
        m = EmailModele(application=a, cle=cle, langue=langue, nom=(nom.strip() or TYPES.get(cle, {}).get("libelle") or cle)[:120],
                        sujet=contenu["sujet"], html=contenu["html"], texte=contenu.get("texte") or "",
                        envelopper=contenu.get("envelopper", True), editeur="visuel", version_publiee=0,
                        cree_ts=now, maj_ts=now, maj_par=_uid() or "")
        db.add(m)
        await db.commit()
        await db.refresh(m)
        return m

    @api.post("/admin/email/apps/{application}/modeles")
    async def email_modele_creer(application: str, body: CreerIn, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        m = await _creer(db, a, body.cle.strip().lower(), body.langue, body.nom, None)
        return await email_modele(a, m.id, db)

    @api.get("/admin/email/apps/{application}/modeles/{mid}")
    async def email_modele(application: str, mid: str, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        m = await _modele(db, a, mid)
        versions = (await db.execute(select(EmailModeleVersion).where(
            EmailModeleVersion.modele_id == m.id, EmailModeleVersion.application == a)
            .order_by(EmailModeleVersion.numero.desc()))).scalars().all()
        publiee = next((v for v in versions if v.numero == m.version_publiee), None)
        modifie = publiee is None or (publiee.sujet, publiee.html, publiee.texte, publiee.envelopper) != (m.sujet, m.html, m.texte, m.envelopper)
        return {**_vue_modele(m, complet=True), "brouillon_modifie": modifie, "maj_par": await _email_de(db, m.maj_par),
                "variables": variables_autorisees(m.cle), "obligatoires": list(TYPES.get(m.cle, {}).get("obligatoires", ())),
                "versions": [{"numero": v.numero, "note": v.note, "publie_le": _ts_iso(v.publie_ts),
                              "publie_par": await _email_de(db, v.publie_par), "publiee": v.numero == m.version_publiee,
                              "sujet": v.sujet} for v in versions]}

    class ModeleIn(BaseModel):
        nom: str = Field(default="", max_length=120)
        sujet: str = Field(default="", max_length=255)
        html: str = Field(default="", max_length=200_000)
        texte: str = Field(default="", max_length=100_000)
        editeur: str = Field(default="visuel", max_length=10)
        envelopper: bool = True

    @api.put("/admin/email/apps/{application}/modeles/{mid}")
    async def email_modele_maj(application: str, mid: str, body: ModeleIn, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        m = await _modele(db, a, mid)
        if body.editeur not in ("visuel", "html", "texte"):
            raise HTTPException(422, "Éditeur : visuel, html ou texte.")
        _controler(a, m.cle, body.sujet, body.html, body.texte, await parametres(a, db))
        m.nom = body.nom.strip()[:120] or m.nom
        m.sujet, m.html, m.texte, m.editeur, m.envelopper = body.sujet.strip(), body.html, body.texte, body.editeur, body.envelopper
        m.maj_ts, m.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        return await email_modele(a, m.id, db)

    class PublierIn(BaseModel):
        note: str = Field(default="", max_length=255)

    @api.post("/admin/email/apps/{application}/modeles/{mid}/publier")
    async def email_modele_publier(application: str, mid: str, body: PublierIn, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        m = await _modele(db, a, mid)
        _controler(a, m.cle, m.sujet, m.html, m.texte, await parametres(a, db))
        dernier = (await db.execute(select(func.max(EmailModeleVersion.numero)).where(EmailModeleVersion.modele_id == m.id))).scalar() or 0
        v = EmailModeleVersion(modele_id=m.id, application=a, numero=dernier + 1, sujet=m.sujet, html=m.html, texte=m.texte,
                               envelopper=m.envelopper, note=body.note.strip() or None, publie_ts=int(time.time()), publie_par=_uid() or "")
        db.add(v)
        m.version_publiee = v.numero
        await db.commit()
        log.info("E-mails %s : template %s/%s publié (v%s) par %s.", a, m.cle, m.langue, v.numero, _uid())
        return await email_modele(a, m.id, db)

    class RestaurerIn(BaseModel):
        numero: int
        publier: bool = False

    @api.post("/admin/email/apps/{application}/modeles/{mid}/restaurer")
    async def email_modele_restaurer(application: str, mid: str, body: RestaurerIn, db: AsyncSession = Depends(get_db), _r=admin):
        """Recopie une version dans le brouillon ; avec publier=true, elle redevient la version envoyée."""
        a = _app(application)
        m = await _modele(db, a, mid)
        v = (await db.execute(select(EmailModeleVersion).where(EmailModeleVersion.modele_id == m.id, EmailModeleVersion.application == a,
                                                              EmailModeleVersion.numero == body.numero))).scalar_one_or_none()
        if v is None:
            raise HTTPException(404, "Version introuvable.")
        m.sujet, m.html, m.texte, m.envelopper = v.sujet, v.html, v.texte, v.envelopper
        m.maj_ts, m.maj_par = int(time.time()), _uid() or ""
        if body.publier:
            m.version_publiee = v.numero
        await db.commit()
        return await email_modele(a, m.id, db)

    class DupliquerIn(BaseModel):
        cle: str = Field(default="", max_length=60)
        langue: str = Field(default="", max_length=8)
        nom: str = Field(default="", max_length=120)

    @api.post("/admin/email/apps/{application}/modeles/{mid}/dupliquer")
    async def email_modele_dupliquer(application: str, mid: str, body: DupliquerIn, db: AsyncSession = Depends(get_db), _r=admin):
        """Copie DANS la même application (autre langue, ou autre identifiant). Jamais vers l'autre application."""
        a = _app(application)
        m = await _modele(db, a, mid)
        cle = (body.cle.strip().lower() or m.cle)
        langue = body.langue or m.langue
        if (cle, langue) == (m.cle, m.langue):
            cle = f"{m.cle}_copie"[:60]
        copie = await _creer(db, a, cle, langue, body.nom or f"{m.nom} (copie)",
                             {"sujet": m.sujet, "html": m.html, "texte": m.texte, "envelopper": m.envelopper})
        return await email_modele(a, copie.id, db)

    @api.delete("/admin/email/apps/{application}/modeles/{mid}")
    async def email_modele_supprimer(application: str, mid: str, db: AsyncSession = Depends(get_db), _r=admin):
        a = _app(application)
        m = await _modele(db, a, mid)
        await db.execute(delete(EmailModeleVersion).where(EmailModeleVersion.modele_id == m.id, EmailModeleVersion.application == a))
        await db.delete(m)
        await db.commit()
        return {"ok": True, "repli": "texte d'origine" if (a, m.cle, m.langue) in DEFAUTS else None}

    class ApercuIn(BaseModel):
        cle: str = Field(max_length=60)
        sujet: str = Field(default="", max_length=255)
        html: str = Field(default="", max_length=200_000)
        texte: str = Field(default="", max_length=100_000)
        envelopper: bool = True

    @api.post("/admin/email/apps/{application}/apercu")
    async def email_apercu(application: str, body: ApercuIn, db: AsyncSession = Depends(get_db), _r=admin):
        """Rendu réel (enveloppe Zayado, variables remplacées par des exemples) ; avertissements sans bloquer."""
        a = _app(application)
        params = await parametres(a, db)
        e = _composer(a, body.cle, body.model_dump(), params, EXEMPLES["email"],
                      {**EXEMPLES, "duree_minutes": str(params["lien_magique_minutes"])})
        avertissements = []
        try:
            _controler(a, body.cle, body.sujet, body.html, body.texte, params)
        except HTTPException as err:
            avertissements.append(err.detail)
        return {**e, "avertissements": avertissements}

    class TesterIn(BaseModel):
        version: str = Field(default="brouillon", max_length=10)  # brouillon | publiee
        destinataire: str = Field(default="", max_length=255)    # facultatif : sinon l'administrateur connecté

    @api.post("/admin/email/apps/{application}/modeles/{mid}/tester")
    async def email_modele_tester(application: str, mid: str, body: TesterIn, db: AsyncSession = Depends(get_db), _r=admin):
        """Envoie le template (valeurs d'exemple) au destinataire indiqué, sinon à l'administrateur connecté."""
        a = _app(application)
        m = await _modele(db, a, mid)
        dest = body.destinataire.strip().lower() or await _email_de(db, _uid())
        if not dest:
            raise HTTPException(400, "Adresse de l'administrateur introuvable.")
        if not _EMAIL.match(dest):
            raise HTTPException(422, "Adresse du destinataire de test invalide.")
        params = await parametres(a, db)
        contenu = {"sujet": m.sujet, "html": m.html, "texte": m.texte, "envelopper": m.envelopper}
        if body.version == "publiee":
            v = (await db.execute(select(EmailModeleVersion).where(EmailModeleVersion.modele_id == m.id,
                                                                  EmailModeleVersion.numero == m.version_publiee))).scalar_one_or_none()
            if v is None:
                raise HTTPException(409, "Aucune version publiée.")
            contenu = {"sujet": v.sujet, "html": v.html, "texte": v.texte, "envelopper": v.envelopper}
        _controler(a, m.cle, contenu["sujet"], contenu["html"], contenu["texte"], params)
        e = _composer(a, m.cle, contenu, params, dest, {**EXEMPLES, "duree_minutes": str(params["lien_magique_minutes"])})
        try:
            mid_envoi = await _SERVEUR["envoyer"](to=dest, subject=f"[Essai] {e['sujet']}"[:255], html=e["html"], texte=e["texte"],
                                                  application=a, type_email=f"essai:{m.cle}", expediteur=_expediteur(params))
        except HTTPException as err:
            raise HTTPException(502, f"Envoi impossible : {err.detail}") from None
        return {"ok": True, "destinataire": dest, "message_id": mid_envoi}

    # ── Journal ──

    @api.get("/admin/email/journal")
    async def email_journal(application: str = Query(default=""), statut: str = Query(default=""),
                            type_email: str = Query(default="", max_length=60), limite: int = Query(default=100, ge=1, le=500),
                            db: AsyncSession = Depends(get_db), _r=admin):
        q = select(EmailJournal).order_by(EmailJournal.ts.desc()).limit(limite)
        if application:
            q = q.where(EmailJournal.application == _app(application))
        if statut in ("envoye", "echec"):
            q = q.where(EmailJournal.statut == statut)
        if type_email:
            q = q.where(EmailJournal.type_email == type_email)
        lignes = (await db.execute(q)).scalars().all()
        return {"envois": [{"id": j.id, "date": _ts_iso(j.ts), "application": j.application, "type": j.type_email,
                            "destinataire": j.destinataire, "fournisseur": j.fournisseur, "statut": j.statut,
                            "message_id": j.message_id, "erreur": j.erreur} for j in lignes]}

