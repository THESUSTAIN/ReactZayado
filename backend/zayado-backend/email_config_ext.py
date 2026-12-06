"""Admin › Paramètres › Configuration des SSO › Fournisseur d'e-mails : le service qui envoie TOUS les e-mails.

Une seule configuration, globale au serveur, partagée par Zayado App et la Marketplace (liens magiques,
vérification d'adresse, invitations, notifications…). Les interrupteurs « Lien magique » de chaque application
(sso_config_ext) restent séparés : ils disent seulement si la méthode est proposée ; l'envoi passe toujours ici.

Fournisseurs : SMTP personnalisé, Microsoft 365, Brevo, Gmail SMTP, Gmail API, Sender.net, Amazon SES, Resend,
Mailchimp Transactional (Mandrill) — en SMTP ou en API quand le service propose les deux.

Choix du fournisseur (table email_config, ligne « selection ») : modifiable dans l'administration, jamais secret.
Tant qu'aucun fournisseur n'est choisi : « automatique » = comportement historique de send_email (Brevo par
BREVO_API_KEY, puis relais Emergent).

Source des identifiants, fixée par USER_BD_EMAIL_KEYS (false si absente ou vide ; variable serveur,
jamais modifiable depuis une interface) :
  • absente ou « false » (défaut) → variables d'environnement (BREVO_API_KEY, SMTP_HOST…), consultables en état ;
  • « true » → saisis dans l'administration, secrets chiffrés avec FERNET_KEY, pris en compte sans redéploiement.
FERNET_KEY n'est jamais générée ici : absente ou invalide, l'enregistrement et la lecture des secrets sont bloqués
avec un diagnostic explicite. Les secrets ne sont jamais renvoyés au frontend ni journalisés (le journal admin
ignore le corps des requêtes /api/admin/email/).
"""
import asyncio
import base64
import json
import logging
import os
import re
import smtplib
import ssl
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, make_msgid
from typing import Optional

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db

log = logging.getLogger("zayado.email")

AUTOMATIQUE = "automatique"
TTL_S = 10.0
LIBELLES_MODE = {"api": "API", "smtp": "SMTP"}
# Serveurs SMTP fixés par le fournisseur (l'administrateur ne les saisit pas).
SMTP_FIXE = {
    "microsoft365": ("smtp.office365.com", 587, "starttls"),
    "brevo": ("smtp-relay.brevo.com", 587, "starttls"),
    "gmail_smtp": ("smtp.gmail.com", 587, "starttls"),
    "sendernet": ("smtp.sender.net", 587, "starttls"),
    "resend": ("smtp.resend.com", 465, "ssl"),
    "mailchimp": ("smtp.mandrillapp.com", 587, "starttls"),
}

# (champ, libellé, secret, requis) par fournisseur et par mode de connexion.
FOURNISSEURS = {
    'smtp_perso': {"libelle": 'SMTP personnalisé', "modes": {
        'smtp': (
            ('hote', 'Serveur SMTP', False, True),
            ('port', 'Port', False, True),
            ('securite', 'Sécurité (starttls, ssl ou aucune)', False, False),
            ('utilisateur', 'Utilisateur', False, False),
            ('mot_de_passe', 'Mot de passe', True, False),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'microsoft365': {"libelle": 'Microsoft 365', "modes": {
        'smtp': (
            ('utilisateur', 'Compte Microsoft 365 (SMTP AUTH)', False, True),
            ('mot_de_passe', "Mot de passe (ou mot de passe d'application)", True, True),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
        'api': (
            ('tenant', 'Locataire (tenant ID)', False, True),
            ('client_id', 'Application (client) ID', False, True),
            ('client_secret', 'Client secret', True, True),
            ('expediteur', "Boîte d'expédition (Mail.Send)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'brevo': {"libelle": 'Brevo', "modes": {
        'api': (
            ('api_key', 'Clé API (BREVO_API_KEY)', True, True),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
            ('liste_attente', "Liste d'attente (ID de liste)", False, False),
        ),
        'smtp': (
            ('utilisateur', 'Identifiant SMTP', False, True),
            ('mot_de_passe', 'Clé SMTP', True, True),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'gmail_smtp': {"libelle": 'Gmail SMTP', "modes": {
        'smtp': (
            ('utilisateur', 'Adresse Gmail', False, True),
            ('mot_de_passe', "Mot de passe d'application", True, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'gmail_api': {"libelle": 'Gmail API', "modes": {
        'api': (
            ('client_id', 'Client ID OAuth', False, True),
            ('client_secret', 'Client secret', True, True),
            ('refresh_token', "Jeton d'actualisation (refresh token, gmail.send)", True, True),
            ('expediteur', "Adresse Gmail d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'sendernet': {"libelle": 'Sender.net', "modes": {
        'api': (
            ('api_key', 'Jeton API', True, True),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
        'smtp': (
            ('utilisateur', 'Utilisateur SMTP', False, True),
            ('mot_de_passe', 'Mot de passe SMTP', True, True),
            ('expediteur', "Adresse d'expédition", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'amazon_ses': {"libelle": 'Amazon SES', "modes": {
        'api': (
            ('region', 'Région AWS (ex. eu-west-3)', False, True),
            ('access_key', 'Access key ID', False, True),
            ('secret_key', 'Secret access key', True, True),
            ('expediteur', "Adresse d'expédition (vérifiée dans SES)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
        'smtp': (
            ('region', 'Région AWS (ex. eu-west-3)', False, True),
            ('utilisateur', 'Utilisateur SMTP', False, True),
            ('mot_de_passe', 'Mot de passe SMTP', True, True),
            ('expediteur', "Adresse d'expédition (vérifiée dans SES)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'resend': {"libelle": 'Resend', "modes": {
        'api': (
            ('api_key', 'Clé API', True, True),
            ('expediteur', "Adresse d'expédition (domaine vérifié)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
        'smtp': (
            ('api_key', 'Clé API (mot de passe SMTP)', True, True),
            ('expediteur', "Adresse d'expédition (domaine vérifié)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
    'mailchimp': {"libelle": 'Mailchimp Transactional (Mandrill)', "modes": {
        'api': (
            ('api_key', 'Clé API Transactional', True, True),
            ('expediteur', "Adresse d'expédition (domaine vérifié)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
        'smtp': (
            ('utilisateur', 'Utilisateur SMTP', False, True),
            ('api_key', 'Clé API Transactional (mot de passe SMTP)', True, True),
            ('expediteur', "Adresse d'expédition (domaine vérifié)", False, True),
            ('nom', "Nom d'expéditeur", False, False),
        ),
    }},
}
# Variable d'environnement de chaque champ (mode « variables d'environnement »).
VARIABLES = {
    'smtp_perso': {'hote': 'SMTP_HOST', 'port': 'SMTP_PORT', 'securite': 'SMTP_SECURITE', 'utilisateur': 'SMTP_USER', 'mot_de_passe': 'SMTP_PASSWORD', 'expediteur': 'SMTP_SENDER_EMAIL', 'nom': 'SMTP_SENDER_NAME'},
    'microsoft365': {'utilisateur': 'M365_SMTP_USER', 'mot_de_passe': 'M365_SMTP_PASSWORD', 'expediteur': 'M365_SENDER_EMAIL', 'nom': 'M365_SENDER_NAME', 'tenant': 'M365_TENANT_ID', 'client_id': 'M365_CLIENT_ID', 'client_secret': 'M365_CLIENT_SECRET'},
    'brevo': {'api_key': 'BREVO_API_KEY', 'expediteur': 'BREVO_SENDER_EMAIL', 'nom': 'BREVO_SENDER_NAME', 'liste_attente': 'BREVO_WAITLIST_LIST_ID', 'utilisateur': 'BREVO_SMTP_LOGIN', 'mot_de_passe': 'BREVO_SMTP_KEY'},
    'gmail_smtp': {'utilisateur': 'GMAIL_SMTP_USER', 'mot_de_passe': 'GMAIL_SMTP_APP_PASSWORD', 'nom': 'GMAIL_SENDER_NAME'},
    'gmail_api': {'client_id': 'GMAIL_API_CLIENT_ID', 'client_secret': 'GMAIL_API_CLIENT_SECRET', 'refresh_token': 'GMAIL_API_REFRESH_TOKEN', 'expediteur': 'GMAIL_API_SENDER_EMAIL', 'nom': 'GMAIL_SENDER_NAME'},
    'sendernet': {'api_key': 'SENDER_API_TOKEN', 'expediteur': 'SENDER_SENDER_EMAIL', 'nom': 'SENDER_SENDER_NAME', 'utilisateur': 'SENDER_SMTP_USER', 'mot_de_passe': 'SENDER_SMTP_PASSWORD'},
    'amazon_ses': {'region': 'AWS_SES_REGION', 'access_key': 'AWS_SES_ACCESS_KEY_ID', 'secret_key': 'AWS_SES_SECRET_ACCESS_KEY', 'expediteur': 'AWS_SES_SENDER_EMAIL', 'nom': 'AWS_SES_SENDER_NAME', 'utilisateur': 'AWS_SES_SMTP_USER', 'mot_de_passe': 'AWS_SES_SMTP_PASSWORD'},
    'resend': {'api_key': 'RESEND_API_KEY', 'expediteur': 'RESEND_SENDER_EMAIL', 'nom': 'RESEND_SENDER_NAME'},
    'mailchimp': {'api_key': 'MAILCHIMP_TRANSACTIONAL_API_KEY', 'expediteur': 'MAILCHIMP_SENDER_EMAIL', 'nom': 'MAILCHIMP_SENDER_NAME', 'utilisateur': 'MAILCHIMP_SMTP_USER'},
}


def _environnement() -> dict:
    # Lectures littérales, une par variable (l'inventaire de référence les retrouve).
    return {
        'AWS_SES_ACCESS_KEY_ID': os.environ.get('AWS_SES_ACCESS_KEY_ID'),
        'AWS_SES_REGION': os.environ.get('AWS_SES_REGION'),
        'AWS_SES_SECRET_ACCESS_KEY': os.environ.get('AWS_SES_SECRET_ACCESS_KEY'),
        'AWS_SES_SENDER_EMAIL': os.environ.get('AWS_SES_SENDER_EMAIL'),
        'AWS_SES_SENDER_NAME': os.environ.get('AWS_SES_SENDER_NAME'),
        'AWS_SES_SMTP_PASSWORD': os.environ.get('AWS_SES_SMTP_PASSWORD'),
        'AWS_SES_SMTP_USER': os.environ.get('AWS_SES_SMTP_USER'),
        'BREVO_API_KEY': os.environ.get('BREVO_API_KEY'),
        'BREVO_SENDER_EMAIL': os.environ.get('BREVO_SENDER_EMAIL'),
        'BREVO_SENDER_NAME': os.environ.get('BREVO_SENDER_NAME'),
        'BREVO_SMTP_KEY': os.environ.get('BREVO_SMTP_KEY'),
        'BREVO_SMTP_LOGIN': os.environ.get('BREVO_SMTP_LOGIN'),
        'BREVO_WAITLIST_LIST_ID': os.environ.get('BREVO_WAITLIST_LIST_ID'),
        'GMAIL_API_CLIENT_ID': os.environ.get('GMAIL_API_CLIENT_ID'),
        'GMAIL_API_CLIENT_SECRET': os.environ.get('GMAIL_API_CLIENT_SECRET'),
        'GMAIL_API_REFRESH_TOKEN': os.environ.get('GMAIL_API_REFRESH_TOKEN'),
        'GMAIL_API_SENDER_EMAIL': os.environ.get('GMAIL_API_SENDER_EMAIL'),
        'GMAIL_SENDER_NAME': os.environ.get('GMAIL_SENDER_NAME'),
        'GMAIL_SMTP_APP_PASSWORD': os.environ.get('GMAIL_SMTP_APP_PASSWORD'),
        'GMAIL_SMTP_USER': os.environ.get('GMAIL_SMTP_USER'),
        'M365_CLIENT_ID': os.environ.get('M365_CLIENT_ID'),
        'M365_CLIENT_SECRET': os.environ.get('M365_CLIENT_SECRET'),
        'M365_SENDER_EMAIL': os.environ.get('M365_SENDER_EMAIL'),
        'M365_SENDER_NAME': os.environ.get('M365_SENDER_NAME'),
        'M365_SMTP_PASSWORD': os.environ.get('M365_SMTP_PASSWORD'),
        'M365_SMTP_USER': os.environ.get('M365_SMTP_USER'),
        'M365_TENANT_ID': os.environ.get('M365_TENANT_ID'),
        'MAILCHIMP_SENDER_EMAIL': os.environ.get('MAILCHIMP_SENDER_EMAIL'),
        'MAILCHIMP_SENDER_NAME': os.environ.get('MAILCHIMP_SENDER_NAME'),
        'MAILCHIMP_SMTP_USER': os.environ.get('MAILCHIMP_SMTP_USER'),
        'MAILCHIMP_TRANSACTIONAL_API_KEY': os.environ.get('MAILCHIMP_TRANSACTIONAL_API_KEY'),
        'RESEND_API_KEY': os.environ.get('RESEND_API_KEY'),
        'RESEND_SENDER_EMAIL': os.environ.get('RESEND_SENDER_EMAIL'),
        'RESEND_SENDER_NAME': os.environ.get('RESEND_SENDER_NAME'),
        'SENDER_API_TOKEN': os.environ.get('SENDER_API_TOKEN'),
        'SENDER_SENDER_EMAIL': os.environ.get('SENDER_SENDER_EMAIL'),
        'SENDER_SENDER_NAME': os.environ.get('SENDER_SENDER_NAME'),
        'SENDER_SMTP_PASSWORD': os.environ.get('SENDER_SMTP_PASSWORD'),
        'SENDER_SMTP_USER': os.environ.get('SENDER_SMTP_USER'),
        'SMTP_HOST': os.environ.get('SMTP_HOST'),
        'SMTP_PASSWORD': os.environ.get('SMTP_PASSWORD'),
        'SMTP_PORT': os.environ.get('SMTP_PORT'),
        'SMTP_SECURITE': os.environ.get('SMTP_SECURITE'),
        'SMTP_SENDER_EMAIL': os.environ.get('SMTP_SENDER_EMAIL'),
        'SMTP_SENDER_NAME': os.environ.get('SMTP_SENDER_NAME'),
        'SMTP_USER': os.environ.get('SMTP_USER'),
    }


class EmailConfig(Base):
    """« selection » : fournisseur et mode choisis ; une ligne par fournisseur : identifiants (secrets chiffrés)."""
    __tablename__ = "email_config"
    cle: Mapped[str] = mapped_column(String(30), primary_key=True)
    champs_publics: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    secrets_chiffres: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    maj_ts: Mapped[int] = mapped_column(BigInteger, default=0)
    maj_par: Mapped[str] = mapped_column(String(36), default="")


class ChiffrementIndisponible(Exception):
    """FERNET_KEY absente, invalide, ou différente de celle qui a chiffré les secrets."""


class EnvoiImpossible(Exception):
    """Le fournisseur choisi n'a pas accepté l'e-mail (message sans aucun secret)."""


def _fernet() -> Fernet:
    cle = (os.environ.get("FERNET_KEY") or "").strip()
    if not cle:
        raise ChiffrementIndisponible("FERNET_KEY absente : les secrets d'e-mail ne peuvent être ni enregistrés ni lus.")
    try:
        return Fernet(cle.encode())
    except (ValueError, TypeError):
        raise ChiffrementIndisponible("FERNET_KEY invalide : les secrets d'e-mail ne peuvent être ni enregistrés ni lus.") from None


def chiffrement_operationnel() -> tuple[bool, str]:
    try:
        f = _fernet()
        return (True, "") if f.decrypt(f.encrypt(b"verification")) == b"verification" else (False, "FERNET_KEY ne relit pas ce qu'elle chiffre.")
    except ChiffrementIndisponible as e:
        return False, str(e)


def _dechiffrer(jeton: str) -> str:
    try:
        return _fernet().decrypt(jeton.encode()).decode()
    except InvalidToken:
        raise ChiffrementIndisponible("Secrets d'e-mail illisibles avec la FERNET_KEY actuelle (clé changée depuis l'enregistrement ?).") from None


# ─────────────── État en mémoire (secrets toujours chiffrés) ───────────────

_ETAT: dict = {"t": 0.0, "lignes": {}}


VARIABLE_SOURCE = "USER_BD_EMAIL_KEYS"


def source() -> str:
    """« base » seulement si USER_BD_EMAIL_KEYS vaut true ; absente ou vide = false (variables du serveur)."""
    v = (os.environ.get("USER_BD_EMAIL_KEYS") or "").strip().lower()
    return "base" if v in ("true", "1", "oui", "yes") else "env"


def _json(t) -> dict:
    try:
        v = json.loads(t) if t else {}
    except ValueError:
        v = {}
    return v if isinstance(v, dict) else {}


async def rafraichir(db: Optional[AsyncSession] = None, ttl: float = TTL_S) -> None:
    if ttl and time.monotonic() - _ETAT["t"] < ttl:
        return
    try:
        async def _lire(s):
            return {l.cle: {"publics": _json(l.champs_publics), "secrets": _json(l.secrets_chiffres),
                            "maj_ts": l.maj_ts or 0, "maj_par": l.maj_par or ""}
                    for l in (await s.execute(select(EmailConfig))).scalars().all()}
        if db is not None:
            lignes = await _lire(db)
        else:
            async with async_session() as s:
                lignes = await _lire(s)
        _ETAT.update(lignes=lignes, t=time.monotonic())
    except Exception as e:  # noqa: BLE001 — base momentanément indisponible : dernière lecture conservée
        log.warning("Configuration e-mail non relue (%s) : dernière configuration conservée.", type(e).__name__)


def _ligne(cle: str) -> dict:
    return _ETAT["lignes"].get(cle) or {}


def selection() -> tuple[str, str]:
    """(fournisseur, mode) choisis, ou (AUTOMATIQUE, "")."""
    p = _ligne("selection").get("publics") or {}
    f, m = p.get("fournisseur"), p.get("mode")
    if f in FOURNISSEURS and m in FOURNISSEURS[f]["modes"]:
        return f, m
    return AUTOMATIQUE, ""


def _champs(fournisseur: str, mode: str) -> tuple:
    return FOURNISSEURS[fournisseur]["modes"].get(mode, ())


def identifiants(fournisseur: str) -> dict:
    """Identifiants en clair, EN MÉMOIRE seulement. Lève ChiffrementIndisponible."""
    if source() == "base":
        l = _ligne(fournisseur)
        v = {c: str(x).strip() for c, x in (l.get("publics") or {}).items() if x}
        v.update({c: _dechiffrer(j) for c, j in (l.get("secrets") or {}).items() if j})
        return v
    env = _environnement()
    return {c: (env.get(nom) or "").strip() for c, nom in VARIABLES[fournisseur].items() if (env.get(nom) or "").strip()}


def _complet(fournisseur: str, mode: str, v: dict) -> bool:
    return all(v.get(c) for c, _l, _s, requis in _champs(fournisseur, mode) if requis)


def _automatique_possible() -> bool:
    # Comportement historique de send_email : Brevo (API) puis relais Emergent.
    return bool(os.environ.get("BREVO_API_KEY") or os.environ.get("EMERGENT_EMAIL_KEY"))


def raisons_non_operationnel() -> list:
    f, m = selection()
    if f == AUTOMATIQUE:
        return [] if _automatique_possible() else [
            "Aucun fournisseur d'e-mails choisi, et ni BREVO_API_KEY ni EMERGENT_EMAIL_KEY sur le serveur."]
    try:
        if not _complet(f, m, identifiants(f)):
            return [f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[m]}) : identifiants incomplets."]
    except ChiffrementIndisponible as e:
        return [str(e)]
    return []


def operationnel() -> bool:
    """Un e-mail peut-il partir ? (Lien magique, vérification d'adresse, invitations…)"""
    return not raisons_non_operationnel()


# ─────────────── Envoi ───────────────

def _expediteur(fournisseur: str, v: dict, nom_defaut: str) -> tuple[str, str]:
    adresse = v.get("expediteur") or (v.get("utilisateur") if fournisseur == "gmail_smtp" else "") or ""
    return adresse, (v.get("nom") or nom_defaut or "Zayado")


def _mime(de: str, nom: str, a: str, sujet: str, html: str, texte: str = "", repondre_a: str = ""):
    if texte:
        msg = MIMEMultipart("alternative")
        msg.attach(MIMEText(texte, "plain", "utf-8"))
        msg.attach(MIMEText(html, "html", "utf-8"))
    else:
        msg = MIMEText(html, "html", "utf-8")
    msg["Subject"], msg["From"], msg["To"] = sujet, formataddr((nom, de)), a
    if repondre_a:
        msg["Reply-To"] = repondre_a
    msg["Message-ID"] = make_msgid(domain=(de.split("@", 1)[-1] or None))
    return msg


def _smtp_connexion(hote: str, port: int, securite: str, utilisateur: str, mdp: str):
    """Ouvre, sécurise et authentifie une connexion SMTP (l'appelant la ferme)."""
    ctx = ssl.create_default_context()
    serveur = smtplib.SMTP_SSL(hote, port, timeout=20, context=ctx) if securite == "ssl" else smtplib.SMTP(hote, port, timeout=20)
    serveur.ehlo()
    if securite == "starttls":
        serveur.starttls(context=ctx)
        serveur.ehlo()
    if utilisateur:
        serveur.login(utilisateur, mdp)
    return serveur


def _smtp_envoyer(hote: str, port: int, securite: str, utilisateur: str, mdp: str, msg) -> str:
    with _smtp_connexion(hote, port, securite, utilisateur, mdp) as serveur:
        serveur.send_message(msg)
    return msg["Message-ID"]


def _smtp_parametres(f: str, v: dict) -> tuple:
    if f == "smtp_perso":
        hote, port, securite = v["hote"], int(v.get("port") or 587), (v.get("securite") or "starttls").lower()
        utilisateur, mdp = v.get("utilisateur", ""), v.get("mot_de_passe", "")
    elif f == "amazon_ses":
        hote, port, securite = f"email-smtp.{v['region']}.amazonaws.com", 587, "starttls"
        utilisateur, mdp = v["utilisateur"], v["mot_de_passe"]
    else:
        hote, port, securite = SMTP_FIXE[f]
        utilisateur = {"resend": "resend"}.get(f, v.get("utilisateur", ""))
        mdp = v.get("api_key") if f in ("resend", "mailchimp") else v.get("mot_de_passe", "")
    return hote, port, securite, utilisateur, mdp


async def _via_smtp(f: str, v: dict, msg) -> str:
    return await asyncio.to_thread(_smtp_envoyer, *_smtp_parametres(f, v), msg)


async def _via_api(f: str, v: dict, de: str, nom: str, a: str, sujet: str, html: str, texte: str = "", repondre_a: str = "") -> str:
    async with httpx.AsyncClient(timeout=20) as c:
        if f == "brevo":
            corps = {"sender": {"email": de, "name": nom}, "to": [{"email": a}], "subject": sujet, "htmlContent": html}
            if texte:
                corps["textContent"] = texte
            if repondre_a:
                corps["replyTo"] = {"email": repondre_a}
            r = await c.post("https://api.brevo.com/v3/smtp/email", headers={"api-key": v["api_key"]}, json=corps)
            r.raise_for_status()
            return r.json().get("messageId", "")
        if f == "resend":
            corps = {"from": formataddr((nom, de)), "to": [a], "subject": sujet, "html": html}
            if texte:
                corps["text"] = texte
            if repondre_a:
                corps["reply_to"] = repondre_a
            r = await c.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {v['api_key']}"}, json=corps)
            r.raise_for_status()
            return r.json().get("id", "")
        if f == "mailchimp":
            message = {"html": html, "subject": sujet, "from_email": de, "from_name": nom, "to": [{"email": a, "type": "to"}]}
            if texte:
                message["text"] = texte
            if repondre_a:
                message["headers"] = {"Reply-To": repondre_a}
            r = await c.post("https://mandrillapp.com/api/1.0/messages/send", json={"key": v["api_key"], "message": message})
            r.raise_for_status()
            res = r.json()
            if isinstance(res, list) and res and res[0].get("status") in ("rejected", "invalid"):
                raise EnvoiImpossible(f"Mailchimp a refusé l'e-mail ({res[0].get('reject_reason') or res[0].get('status')}).")
            return (res[0].get("_id", "") if isinstance(res, list) and res else "")
        if f == "sendernet":
            corps = {"from": {"email": de, "name": nom}, "to": {"email": a}, "subject": sujet, "html": html}
            if texte:
                corps["text"] = texte
            r = await c.post("https://api.sender.net/v2/message/send", headers={"Authorization": f"Bearer {v['api_key']}"}, json=corps)
            r.raise_for_status()
            return str((r.json() or {}).get("emailId") or "")
        if f == "microsoft365":
            jt = await c.post(f"https://login.microsoftonline.com/{v['tenant']}/oauth2/v2.0/token",
                              data={"client_id": v["client_id"], "client_secret": v["client_secret"],
                                    "scope": "https://graph.microsoft.com/.default", "grant_type": "client_credentials"})
            jt.raise_for_status()
            message = {"subject": sujet, "body": {"contentType": "HTML", "content": html},
                       "from": {"emailAddress": {"address": de, "name": nom}},
                       "toRecipients": [{"emailAddress": {"address": a}}]}
            if repondre_a:
                message["replyTo"] = [{"emailAddress": {"address": repondre_a}}]
            r = await c.post(f"https://graph.microsoft.com/v1.0/users/{de}/sendMail",
                             headers={"Authorization": f"Bearer {jt.json()['access_token']}"},
                             json={"message": message, "saveToSentItems": False})
            r.raise_for_status()
            return ""
        if f == "gmail_api":
            jt = await c.post("https://oauth2.googleapis.com/token",
                              data={"client_id": v["client_id"], "client_secret": v["client_secret"],
                                    "refresh_token": v["refresh_token"], "grant_type": "refresh_token"})
            jt.raise_for_status()
            brut = base64.urlsafe_b64encode(_mime(de, nom, a, sujet, html, texte, repondre_a).as_bytes()).decode()
            r = await c.post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                             headers={"Authorization": f"Bearer {jt.json()['access_token']}"}, json={"raw": brut})
            r.raise_for_status()
            return r.json().get("id", "")
    if f == "amazon_ses":
        def _ses():
            import boto3
            client = boto3.client("sesv2", region_name=v["region"], aws_access_key_id=v["access_key"],
                                  aws_secret_access_key=v["secret_key"])
            corps = {"Html": {"Data": html, "Charset": "UTF-8"}}
            if texte:
                corps["Text"] = {"Data": texte, "Charset": "UTF-8"}
            extra = {"ReplyToAddresses": [repondre_a]} if repondre_a else {}
            rep = client.send_email(FromEmailAddress=formataddr((nom, de)), Destination={"ToAddresses": [a]},
                                    Content={"Simple": {"Subject": {"Data": sujet, "Charset": "UTF-8"}, "Body": corps}}, **extra)
            return rep.get("MessageId", "")
        return await asyncio.to_thread(_ses)
    raise EnvoiImpossible("Envoi par API non disponible pour ce fournisseur.")


def libelle_actif() -> str:
    """Nom du fournisseur qui enverra le prochain e-mail (journal des envois)."""
    f, m = selection()
    return "Automatique (Brevo, puis relais)" if f == AUTOMATIQUE else f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[m]})"


async def envoyer(*, a: str, sujet: str, html: str, nom_defaut: str = "Zayado", texte: str = "",
                  de: str = "", nom: str = "", repondre_a: str = "") -> Optional[str]:
    """Envoie par le fournisseur choisi et renvoie l'identifiant du message.
    Renvoie AUTOMATIQUE si aucun fournisseur n'est choisi (send_email garde alors son comportement historique).
    Lève EnvoiImpossible avec un message SANS secret."""
    await rafraichir()
    f, mode = selection()
    if f == AUTOMATIQUE:
        return AUTOMATIQUE
    libelle = f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[mode]})"
    try:
        v = identifiants(f)
    except ChiffrementIndisponible as e:
        raise EnvoiImpossible(str(e)) from None
    if not _complet(f, mode, v):
        raise EnvoiImpossible(f"{libelle} : identifiants incomplets.")
    de_f, nom_f = _expediteur(f, v, nom_defaut)
    # Les paramètres d'expédition d'une application (nom, adresse) priment ; sinon ceux du fournisseur.
    de, nom = (de or de_f), (nom or nom_f)
    try:
        if mode == "smtp":
            return await _via_smtp(f, v, _mime(de, nom, a, sujet, html, texte, repondre_a))
        return await _via_api(f, v, de, nom, a, sujet, html, texte, repondre_a)
    except EnvoiImpossible:
        raise
    except httpx.HTTPStatusError as e:
        log.error("E-mail %s refusé : HTTP %s", libelle, e.response.status_code)
        raise EnvoiImpossible(f"{libelle} a refusé l'e-mail (HTTP {e.response.status_code}).") from None
    except smtplib.SMTPAuthenticationError:
        raise EnvoiImpossible(f"{libelle} : authentification SMTP refusée (identifiant ou mot de passe).") from None
    except Exception as e:  # noqa: BLE001 — jamais le détail brut (il peut contenir une adresse de serveur, pas un secret)
        log.error("E-mail %s en échec : %s", libelle, type(e).__name__)
        raise EnvoiImpossible(f"{libelle} injoignable ou en erreur ({type(e).__name__}).") from None


async def verifier_connexion(f: str, mode: str) -> str:
    """Vérifie la connexion au fournisseur SANS envoyer d'e-mail. Renvoie un message ; lève EnvoiImpossible (sans secret)."""
    libelle = f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[mode]})"
    try:
        v = identifiants(f)
    except ChiffrementIndisponible as e:
        raise EnvoiImpossible(str(e)) from None
    if not _complet(f, mode, v):
        raise EnvoiImpossible(f"{libelle} : identifiants incomplets.")
    try:
        if mode == "smtp":
            def _essai():
                with _smtp_connexion(*_smtp_parametres(f, v)) as s:
                    s.noop()
            await asyncio.to_thread(_essai)
            return f"{libelle} : connexion et authentification SMTP réussies."
        async with httpx.AsyncClient(timeout=20) as c:
            if f == "brevo":
                (await c.get("https://api.brevo.com/v3/account", headers={"api-key": v["api_key"]})).raise_for_status()
            elif f == "resend":
                (await c.get("https://api.resend.com/domains", headers={"Authorization": f"Bearer {v['api_key']}"})).raise_for_status()
            elif f == "mailchimp":
                (await c.post("https://mandrillapp.com/api/1.0/users/ping2", json={"key": v["api_key"]})).raise_for_status()
            elif f == "sendernet":
                (await c.get("https://api.sender.net/v2/groups", headers={"Authorization": f"Bearer {v['api_key']}"})).raise_for_status()
            elif f == "microsoft365":
                (await c.post(f"https://login.microsoftonline.com/{v['tenant']}/oauth2/v2.0/token",
                              data={"client_id": v["client_id"], "client_secret": v["client_secret"],
                                    "scope": "https://graph.microsoft.com/.default", "grant_type": "client_credentials"})).raise_for_status()
            elif f == "gmail_api":
                (await c.post("https://oauth2.googleapis.com/token",
                              data={"client_id": v["client_id"], "client_secret": v["client_secret"],
                                    "refresh_token": v["refresh_token"], "grant_type": "refresh_token"})).raise_for_status()
            elif f == "amazon_ses":
                def _ses():
                    import boto3
                    boto3.client("sesv2", region_name=v["region"], aws_access_key_id=v["access_key"],
                                 aws_secret_access_key=v["secret_key"]).get_account()
                await asyncio.to_thread(_ses)
            else:
                raise EnvoiImpossible("Vérification par API non disponible pour ce fournisseur.")
        return f"{libelle} : clé acceptée par le fournisseur."
    except EnvoiImpossible:
        raise
    except httpx.HTTPStatusError as e:
        raise EnvoiImpossible(f"{libelle} a refusé les identifiants (HTTP {e.response.status_code}).") from None
    except smtplib.SMTPAuthenticationError:
        raise EnvoiImpossible(f"{libelle} : authentification SMTP refusée (identifiant ou mot de passe).") from None
    except Exception as e:  # noqa: BLE001
        log.error("Vérification e-mail %s en échec : %s", libelle, type(e).__name__)
        raise EnvoiImpossible(f"{libelle} injoignable ou en erreur ({type(e).__name__}).") from None


# ─────────────── Administration ───────────────

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _valider(fournisseur: str, v: dict) -> list:
    e = []
    for c, x in v.items():
        if len(x) > 2000:
            e.append(f"{c} : valeur trop longue.")
    for c in ("expediteur",) + (("utilisateur",) if fournisseur == "gmail_smtp" else ()):
        if v.get(c) and not _EMAIL.match(v[c]):
            e.append("Adresse d'expédition invalide." if c == "expediteur" else "Adresse Gmail invalide.")
    if v.get("port") and not (v["port"].isdigit() and 0 < int(v["port"]) < 65536):
        e.append("Port SMTP invalide (1 à 65535).")
    if v.get("securite") and v["securite"].lower() not in ("starttls", "ssl", "aucune"):
        e.append("Sécurité SMTP : starttls, ssl ou aucune.")
    if v.get("region") and not re.fullmatch(r"[a-z]{2}(-[a-z]+)+-\d", v["region"]):
        e.append("Région AWS invalide (ex. eu-west-3).")
    if v.get("hote") and not re.fullmatch(r"[A-Za-z0-9.\-]{3,253}", v["hote"]):
        e.append("Serveur SMTP invalide (nom d'hôte sans http://).")
    if v.get("liste_attente") and not v["liste_attente"].isdigit():
        e.append("L'ID de liste Brevo ne contient que des chiffres.")
    return e


def install_email_config(g: dict) -> None:
    api = g["api"]
    admin = Depends(g["exiger_role"]("admin"))
    User = g["User"]

    app = g.get("app")
    if app is not None:
        @app.on_event("startup")
        async def _charger_email():
            await rafraichir(ttl=0)

    def _connu(f: str) -> str:
        if f not in FOURNISSEURS:
            raise HTTPException(404, "Fournisseur d'e-mails inconnu.")
        return f

    async def _ligne_db(db: AsyncSession, cle: str) -> EmailConfig:
        l = await db.get(EmailConfig, cle)
        if l is None:
            l = EmailConfig(cle=cle)
            db.add(l)
        return l

    async def _oublier_verifications(db: AsyncSession, f: str) -> None:
        """Identifiants changés : le dernier statut de connexion ne vaut plus."""
        for m in FOURNISSEURS[f]["modes"]:
            l = await db.get(EmailConfig, f"statut:{f}:{m}")
            if l is not None:
                l.champs_publics = None

    async def _email(db, uid) -> Optional[str]:
        u = await db.get(User, uid) if uid else None
        return u.email if u else None

    async def _vue(db: AsyncSession) -> dict:
        await rafraichir(db, ttl=0)
        src = source()
        chiffre_ok, chiffre_msg = chiffrement_operationnel()
        f_sel, m_sel = selection()
        fournisseurs = []
        for f, d in FOURNISSEURS.items():
            erreur, v = "", {}
            try:
                v = identifiants(f)
            except ChiffrementIndisponible as e:
                erreur = str(e)
            modes = {}
            for m, champs in d["modes"].items():
                verif = _ligne(f"statut:{f}:{m}").get("publics") or {}
                modes[m] = {
                    "libelle": LIBELLES_MODE[m], "configure": _complet(f, m, v) and not erreur,
                    "verification": verif or None,
                    "serveur": (f"email-smtp.<région>.amazonaws.com:587" if f == "amazon_ses" and m == "smtp"
                                else (f"{SMTP_FIXE[f][0]}:{SMTP_FIXE[f][1]}" if m == "smtp" and f in SMTP_FIXE else None)),
                    "champs": [{"id": c, "libelle": lib, "secret": sec, "requis": req, "configure": bool(v.get(c)),
                                **({} if sec else {"valeur": v.get(c, "")}),
                                **({"variable": VARIABLES[f][c]} if src == "env" else {})}
                               for c, lib, sec, req in champs]}
            l = _ligne(f)
            fournisseurs.append({"id": f, "libelle": d["libelle"], "modes": modes, "erreur": erreur,
                                 "maj_le": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(l["maj_ts"])) if l.get("maj_ts") else None,
                                 "maj_par": await _email(db, l.get("maj_par"))})
        sel = _ligne("selection")
        raisons = raisons_non_operationnel()
        return {"source": src, "variable_source": VARIABLE_SOURCE,
                "chiffrement": {"operationnel": chiffre_ok, "message": chiffre_msg},
                "saisie_possible": src == "base" and chiffre_ok,
                "selection": {"fournisseur": f_sel, "mode": m_sel,
                              "maj_le": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(sel["maj_ts"])) if sel.get("maj_ts") else None,
                              "maj_par": await _email(db, sel.get("maj_par"))},
                "automatique_possible": _automatique_possible(),
                "operationnel": not raisons, "raisons": raisons, "fournisseurs": fournisseurs}

    @api.get("/admin/email/config")
    async def email_config(db: AsyncSession = Depends(get_db), _r=admin):
        return await _vue(db)

    class SelectionIn(BaseModel):
        fournisseur: str = Field(max_length=30)
        mode: str = Field(default="", max_length=10)

    @api.put("/admin/email/selection")
    async def email_selection(body: SelectionIn, db: AsyncSession = Depends(get_db), _r=admin):
        await rafraichir(db, ttl=0)
        if body.fournisseur == AUTOMATIQUE:
            if not _automatique_possible():
                raise HTTPException(409, "Mode automatique impossible : ni BREVO_API_KEY ni EMERGENT_EMAIL_KEY sur le serveur. "
                                         "Choisissez et configurez un fournisseur.")
            publics = {}
        else:
            f = _connu(body.fournisseur)
            if body.mode not in FOURNISSEURS[f]["modes"]:
                raise HTTPException(422, f"{FOURNISSEURS[f]['libelle']} : mode de connexion non proposé.")
            try:
                complet = _complet(f, body.mode, identifiants(f))
            except ChiffrementIndisponible as e:
                raise HTTPException(503, str(e)) from None
            if not complet:
                # Jamais de fournisseur actif incomplet : tous les e-mails (liens magiques compris) s'arrêteraient.
                raise HTTPException(409, f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[body.mode]}) n'est pas configuré : "
                                         "renseignez d'abord ses identifiants.")
            publics = {"fournisseur": f, "mode": body.mode}
        l = await _ligne_db(db, "selection")
        l.champs_publics = json.dumps(publics)
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        log.info("E-mails : fournisseur %s %s choisi par %s.", body.fournisseur, body.mode, _uid())
        return await _vue(db)

    class IdentifiantsIn(BaseModel):
        valeurs: dict[str, str] = Field(default_factory=dict)

    @api.put("/admin/email/{fournisseur}/identifiants")
    async def email_identifiants(fournisseur: str, body: IdentifiantsIn, db: AsyncSession = Depends(get_db), _r=admin):
        f = _connu(fournisseur)
        if source() != "base":
            raise HTTPException(409, f"Source « variables d'environnement » ({VARIABLE_SOURCE}=false) : les identifiants se "
                                     "modifient dans les variables Railway / serveur, pas ici.")
        ok, raison = chiffrement_operationnel()
        if not ok:
            raise HTTPException(503, f"Enregistrement refusé : {raison}")
        await rafraichir(db, ttl=0)
        connus = {c: sec for champs in FOURNISSEURS[f]["modes"].values() for c, _l, sec, _r2 in champs}
        inconnus = set(body.valeurs) - set(connus)
        if inconnus:
            raise HTTPException(422, f"Champ inconnu : {', '.join(sorted(inconnus))}.")
        try:
            actuelles = identifiants(f)
        except ChiffrementIndisponible as e:
            raise HTTPException(503, str(e)) from None
        # Secret vide = inchangé (jamais renvoyé, donc jamais ressaisi par erreur) ; champ public vidé = effacé.
        fusion = {**actuelles, **{c: v.strip() for c, v in body.valeurs.items() if isinstance(v, str) and v.strip()}}
        for c, v in body.valeurs.items():
            if not connus[c] and isinstance(v, str) and not v.strip():
                fusion.pop(c, None)
        erreurs = _valider(f, fusion)
        if erreurs:
            raise HTTPException(422, " ".join(erreurs))
        f_sel, m_sel = selection()
        if f_sel == f and not _complet(f, m_sel, fusion):
            raise HTTPException(409, "Ce fournisseur envoie actuellement les e-mails : ses champs obligatoires ne peuvent pas être vidés.")
        fer = _fernet()
        l = await _ligne_db(db, f)
        l.champs_publics = json.dumps({c: v for c, v in fusion.items() if not connus[c]})
        l.secrets_chiffres = json.dumps({c: fer.encrypt(v.encode()).decode() for c, v in fusion.items() if connus[c]})
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await _oublier_verifications(db, f)
        await db.commit()
        log.info("E-mails : identifiants %s enregistrés (secrets chiffrés) par %s.", f, _uid())
        return await _vue(db)

    @api.delete("/admin/email/{fournisseur}/identifiants")
    async def email_effacer(fournisseur: str, db: AsyncSession = Depends(get_db), _r=admin):
        f = _connu(fournisseur)
        if source() != "base":
            raise HTTPException(409, "Source « variables d'environnement » : rien n'est enregistré en base.")
        await rafraichir(db, ttl=0)
        if selection()[0] == f:
            raise HTTPException(409, "Ce fournisseur envoie actuellement les e-mails : choisissez-en un autre avant d'effacer.")
        l = await _ligne_db(db, f)
        l.champs_publics, l.secrets_chiffres = None, None
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await _oublier_verifications(db, f)
        await db.commit()
        return await _vue(db)

    class VerifierIn(BaseModel):
        fournisseur: str = Field(max_length=30)
        mode: str = Field(max_length=10)

    @api.post("/admin/email/verifier")
    async def email_verifier(body: VerifierIn, db: AsyncSession = Depends(get_db), _r=admin):
        """Teste la connexion au fournisseur (sans envoyer d'e-mail) et mémorise le résultat (statut affiché)."""
        f = _connu(body.fournisseur)
        if body.mode not in FOURNISSEURS[f]["modes"]:
            raise HTTPException(422, "Mode de connexion non proposé par ce fournisseur.")
        await rafraichir(db, ttl=0)
        try:
            ok, message = True, await verifier_connexion(f, body.mode)
        except EnvoiImpossible as e:
            ok, message = False, str(e)
        l = await _ligne_db(db, f"statut:{f}:{body.mode}")
        l.champs_publics = json.dumps({"ok": ok, "message": message, "le": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        await rafraichir(db, ttl=0)
        return {"ok": ok, "message": message, "config": await _vue(db)}

    class EssaiIn(BaseModel):
        destinataire: str = Field(default="", max_length=255)

    @api.post("/admin/email/tester")
    async def email_tester(body: Optional[EssaiIn] = None, db: AsyncSession = Depends(get_db), _r=admin):
        """Envoie un e-mail d'essai par le fournisseur choisi : au destinataire indiqué, sinon à l'administrateur connecté."""
        await rafraichir(db, ttl=0)
        a = ((body.destinataire if body else "") or "").strip().lower() or await _email(db, _uid())
        if not a:
            raise HTTPException(400, "Adresse de l'administrateur introuvable.")
        if not _EMAIL.match(a):
            raise HTTPException(422, "Adresse du destinataire de test invalide.")
        f, m = selection()
        nom = "automatique (Brevo, puis relais)" if f == AUTOMATIQUE else f"{FOURNISSEURS[f]['libelle']} ({LIBELLES_MODE[m]})"
        html = (f"<p>Bonjour,</p><p>Cet e-mail d'essai a été envoyé par Zayado avec le fournisseur <b>{nom}</b>.</p>"
                "<p>S'il vous parvient, les liens magiques et les autres e-mails de Zayado App et de la Marketplace partent bien.</p>")
        if f == AUTOMATIQUE:
            envoi = g.get("send_email")
            if envoi is None:
                raise HTTPException(503, "Envoi automatique indisponible.")
            await envoi(to=a, subject="Zayado : e-mail d'essai", html=html)
        else:
            try:
                await envoyer(a=a, sujet="Zayado : e-mail d'essai", html=html)
            except EnvoiImpossible as e:
                raise HTTPException(502, str(e)) from None
        return {"ok": True, "destinataire": a, "fournisseur": nom}
