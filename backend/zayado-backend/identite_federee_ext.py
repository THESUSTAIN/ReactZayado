"""Connexion Google / Facebook rattachée à l'identité Zayado unique (OAuth 2.0 + OIDC, PKCE).

Ce flux s'ajoute à l'existant sans le modifier : la connexion Google/Microsoft actuelle de l'App
(/api/connexion/oauth/…) et les sessions déjà ouvertes restent inchangées.

Déroulé (exemple : la Marketplace) :
  1. POST /api/identite/oauth/{fournisseur}/debut      (public, appelé par la page de connexion de l'espace)
     • l'en-tête Origin doit être l'adresse configurée de l'espace (pas de démarrage depuis un site tiers) ;
     • le serveur crée un « state » (aléatoire, empreinte en base, usage unique, 10 min), un code_verifier PKCE
       (S256), un nonce OIDC, et pose un cookie HttpOnly « zy_sso » qui lie le flux à CE navigateur (CSRF) ;
     • renvoie l'adresse d'autorisation du fournisseur. L'adresse de retour est FIXE (calculée côté serveur,
       jamais fournie par le navigateur) : {origine de l'espace}/api/identite/oauth/{fournisseur}/retour.
  2. GET  /api/identite/oauth/{fournisseur}/retour      (le fournisseur y renvoie le navigateur)
     • state connu, non expiré, consommé une seule fois (mise à jour atomique), même navigateur (cookie) ;
     • échange du code avec le code_verifier ;
     • Google : id_token vérifié (signature RS256 par les clés publiques Google, iss, aud, exp, iat, nonce,
       email_verified) ; Facebook : jeton vérifié par debug_token (app_id, validité, utilisateur), profil lu avec
       appsecret_proof ;
     • identité externe (fournisseur, sujet) → compte Zayado :
         - déjà liée → ce compte ;
         - e-mail Google vérifié d'un compte existant → liaison automatique (Google garantit l'adresse) ;
         - e-mail d'un compte existant sans garantie équivalente (Facebook) → AUCUNE fusion automatique :
           l'utilisateur doit d'abord se connecter à ce compte, puis confirmer la liaison ;
         - aucun compte → création seulement avec le consentement explicite (CGU, confidentialité) ;
     • retour vers l'espace par le transfert de session existant : {espace}/auth/retour#code=… (aucun jeton
       dans une adresse). En cas d'étape restante : {espace}/auth/sso#ticket=… ; en cas d'erreur :
       {espace}/auth/sso?erreur=<code> (codes stables, messages affichés par l'interface).
  3. Étapes restantes (ticket à usage unique, 15 min, même navigateur) :
       POST /api/identite/en-attente          → nature de l'étape (création ou liaison), e-mail concerné ;
       POST /api/identite/en-attente/creer    → création du compte avec consentement + profil choisi ;
       POST /api/identite/en-attente/lier     → (connecté) liaison au compte connecté.

Fournisseurs : Google, Facebook, Microsoft, TheSustain. Identifiants lus par sso_config_ext (variables serveur
ou base chiffrée selon USER_BD_SSO_KEYS) ; une méthode désactivée pour l'espace dans Admin › Configuration des
SSO est refusée ici. Microsoft et Facebook ne garantissent pas l'adresse : jamais de fusion automatique ;
TheSustain seulement si userinfo affirme email_verified=true. Adresses de retour : GET /api/identite/oauth/config.
Les rôles ne viennent jamais de l'interface : un compte créé ici est « client » ; le profil VENDEUR choisi
n'ouvre qu'une demande, validée ensuite par un administrateur Marketplace.
"""

import base64
import hashlib
import hmac
import logging
import os
import secrets
import time
from typing import Optional
from urllib.parse import urlencode

import httpx
import jwt as pyjwt
from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, String, UniqueConstraint, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle import evenements
from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import new_uuid

import sso_config_ext as _sso
from sessions_domaines_ext import chemin_sur, creer_code_transfert, origine, origines_espaces

log = logging.getLogger("zayado.identite")

FOURNISSEURS = ("google", "facebook", "microsoft", "thesustain")
ESPACES_SSO = ("marketplace",)          # espaces dont l'interface porte les pages /auth/sso et /auth/retour
DUREE_ETAT_S = 600
DUREE_TICKET_S = 900
COOKIE = "zy_sso"
GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN = "https://oauth2.googleapis.com/token"
GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
FB_VERSION = "v21.0"
FB_AUTH = f"https://www.facebook.com/{FB_VERSION}/dialog/oauth"
FB_TOKEN = f"https://graph.facebook.com/{FB_VERSION}/oauth/access_token"
FB_DEBUG = "https://graph.facebook.com/debug_token"
FB_ME = f"https://graph.facebook.com/{FB_VERSION}/me"
MS_GRAPH_ME = "https://graph.microsoft.com/v1.0/me"


class ErreurSso(Exception):
    """Erreur affichable : `code` est stable (l'interface le traduit), le détail technique reste dans les journaux."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(code)
        self.code, self.detail = code, detail


class IdentiteExterne(Base):
    __tablename__ = "identites_externes"
    __table_args__ = (UniqueConstraint("fournisseur", "sujet", name="uq_identite_fournisseur_sujet"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    fournisseur: Mapped[str] = mapped_column(String(20))
    sujet: Mapped[str] = mapped_column(String(255))
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    consentement_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)   # création de compte par ce biais
    cree_ts: Mapped[int] = mapped_column(BigInteger)
    utilise_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)


class EtatOAuth(Base):
    __tablename__ = "identite_oauth_etats"
    etat_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    fournisseur: Mapped[str] = mapped_column(String(20))
    code_verifier: Mapped[str] = mapped_column(String(128))
    nonce: Mapped[str] = mapped_column(String(64))
    navigateur_hash: Mapped[str] = mapped_column(String(64))
    espace: Mapped[str] = mapped_column(String(20))
    suite: Mapped[str] = mapped_column(String(500))
    profil: Mapped[str] = mapped_column(String(20), default="client")
    consentement: Mapped[bool] = mapped_column(Boolean, default=False)
    expire_ts: Mapped[int] = mapped_column(BigInteger, index=True)
    utilise_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    cree_ts: Mapped[int] = mapped_column(BigInteger)


class IdentiteEnAttente(Base):
    """Identité externe vérifiée mais pas encore rattachée : création (consentement) ou liaison (connexion)."""
    __tablename__ = "identite_en_attente"
    ticket_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    nature: Mapped[str] = mapped_column(String(20))   # creation | liaison
    fournisseur: Mapped[str] = mapped_column(String(20))
    sujet: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255))
    prenom: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    navigateur_hash: Mapped[str] = mapped_column(String(64))
    espace: Mapped[str] = mapped_column(String(20))
    suite: Mapped[str] = mapped_column(String(500))
    profil: Mapped[str] = mapped_column(String(20), default="client")
    expire_ts: Mapped[int] = mapped_column(BigInteger, index=True)
    utilise_ts: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    cree_ts: Mapped[int] = mapped_column(BigInteger)


def _h(v: str) -> str:
    return hashlib.sha256(v.encode()).hexdigest()


def _b64(octets: bytes) -> str:
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode()


def defi_pkce(verifier: str) -> str:
    return _b64(hashlib.sha256(verifier.encode()).digest())


def identifiants(fournisseur: str) -> tuple[str, str]:
    return _sso.valeur(fournisseur, "client_id"), _sso.valeur(fournisseur, "client_secret")


def configure(fournisseur: str) -> bool:
    return _sso.configure(fournisseur)


def tenant_microsoft() -> str:
    return _sso.valeur("microsoft", "tenant", "common")


def adresse_retour(espace: str, fournisseur: str) -> Optional[str]:
    if espace == "marketplace":   # adresse saisie dans Admin › Configuration des SSO, sinon calculée
        return _sso.retour(fournisseur, "retour_marketplace") or None
    base = origines_espaces().get(espace)
    return f"{base}/api/identite/oauth/{fournisseur}/retour" if base else None


# ─────────────── Vérification des jetons (fonctions isolées : testées sans réseau) ───────────────

_CLES_GOOGLE: dict = {"t": 0.0, "jwks": None}


async def cles_google(forcer: bool = False) -> dict:
    if forcer or not _CLES_GOOGLE["jwks"] or time.time() - _CLES_GOOGLE["t"] > 3600:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(GOOGLE_CERTS)
        r.raise_for_status()
        _CLES_GOOGLE.update(jwks=r.json(), t=time.time())
    return _CLES_GOOGLE["jwks"]


async def verifier_id_token_google(id_token: str, client_id: str, nonce: str) -> dict:
    """Signature (clé publique Google désignée par « kid »), émetteur, audience, expiration, nonce, e-mail vérifié."""
    try:
        entete = pyjwt.get_unverified_header(id_token)
    except pyjwt.PyJWTError as e:
        raise ErreurSso("jeton_invalide", f"en-tête illisible : {e}")
    if entete.get("alg") != "RS256":
        raise ErreurSso("jeton_invalide", f"algorithme refusé : {entete.get('alg')}")
    jwks = await cles_google()
    cle = next((k for k in jwks.get("keys", []) if k.get("kid") == entete.get("kid")), None)
    if cle is None:   # rotation des clés Google : une relecture, pas plus
        jwks = await cles_google(forcer=True)
        cle = next((k for k in jwks.get("keys", []) if k.get("kid") == entete.get("kid")), None)
    if cle is None:
        raise ErreurSso("jeton_invalide", "clé de signature inconnue")
    try:
        revendications = pyjwt.decode(id_token, pyjwt.PyJWK(cle).key, algorithms=["RS256"], audience=client_id,
                                      issuer=GOOGLE_ISSUERS, leeway=60,
                                      options={"require": ["exp", "iat", "iss", "aud", "sub"]})
    except pyjwt.PyJWTError as e:
        raise ErreurSso("jeton_invalide", str(e))
    if not nonce or not hmac.compare_digest(str(revendications.get("nonce") or ""), nonce):
        raise ErreurSso("jeton_invalide", "nonce différent")
    if revendications.get("email_verified") is not True or not revendications.get("email"):
        raise ErreurSso("email_non_verifie", "Google : adresse non vérifiée")
    return {"sujet": str(revendications["sub"]), "email": str(revendications["email"]).strip().lower(),
            "prenom": (revendications.get("given_name") or "")[:80], "email_garanti": True}


async def echanger_google(code: str, verifier: str, redirect_uri: str, nonce: str) -> dict:
    cid, sec = identifiants("google")
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(GOOGLE_TOKEN, data={"code": code, "client_id": cid, "client_secret": sec,
                                             "redirect_uri": redirect_uri, "grant_type": "authorization_code",
                                             "code_verifier": verifier})
    if r.status_code >= 400:
        raise ErreurSso("echange_refuse", f"Google token {r.status_code}")
    id_token = (r.json() or {}).get("id_token")
    if not id_token:
        raise ErreurSso("jeton_invalide", "id_token absent")
    return await verifier_id_token_google(id_token, cid, nonce)


async def echanger_facebook(code: str, verifier: str, redirect_uri: str, nonce: str) -> dict:  # noqa: ARG001
    cid, sec = identifiants("facebook")
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(FB_TOKEN, params={"client_id": cid, "client_secret": sec, "redirect_uri": redirect_uri,
                                          "code": code, "code_verifier": verifier})
        if r.status_code >= 400:
            raise ErreurSso("echange_refuse", f"Facebook token {r.status_code}")
        jeton = (r.json() or {}).get("access_token")
        if not jeton:
            raise ErreurSso("jeton_invalide", "access_token absent")
        # Le jeton a-t-il été émis pour NOTRE application, est-il valide, et pour quel utilisateur ?
        d = await c.get(FB_DEBUG, params={"input_token": jeton, "access_token": f"{cid}|{sec}"})
        infos = ((d.json() or {}).get("data") or {}) if d.status_code < 400 else {}
        if not infos.get("is_valid") or str(infos.get("app_id")) != cid or not infos.get("user_id"):
            raise ErreurSso("jeton_invalide", "debug_token refusé")
        if infos.get("expires_at") and int(infos["expires_at"]) and int(infos["expires_at"]) < time.time():
            raise ErreurSso("jeton_invalide", "jeton expiré")
        preuve = hmac.new(sec.encode(), jeton.encode(), hashlib.sha256).hexdigest()
        m = await c.get(FB_ME, params={"fields": "id,first_name,email", "access_token": jeton, "appsecret_proof": preuve})
    if m.status_code >= 400:
        raise ErreurSso("echange_refuse", f"Facebook /me {m.status_code}")
    moi = m.json() or {}
    if str(moi.get("id")) != str(infos["user_id"]):
        raise ErreurSso("jeton_invalide", "utilisateur différent")
    if not moi.get("email"):
        raise ErreurSso("email_absent", "Facebook n'a pas transmis d'adresse e-mail")
    # Facebook ne fournit pas de garantie « email_verified » équivalente à OIDC : jamais de fusion automatique.
    return {"sujet": str(moi["id"]), "email": str(moi["email"]).strip().lower(),
            "prenom": (moi.get("first_name") or "")[:80], "email_garanti": False}


async def echanger_microsoft(code: str, verifier: str, redirect_uri: str, nonce: str) -> dict:  # noqa: ARG001
    cid, sec = identifiants("microsoft")
    base = f"https://login.microsoftonline.com/{tenant_microsoft()}/oauth2/v2.0"
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(f"{base}/token", data={"client_id": cid, "client_secret": sec, "code": code,
                                                "redirect_uri": redirect_uri, "grant_type": "authorization_code",
                                                "code_verifier": verifier, "scope": "openid email profile User.Read"})
        if r.status_code >= 400:
            raise ErreurSso("echange_refuse", f"Microsoft token {r.status_code}")
        jeton = (r.json() or {}).get("access_token")
        if not jeton:
            raise ErreurSso("jeton_invalide", "access_token absent")
        # Jeton obtenu directement de Microsoft (TLS, secret client) : le profil Graph fait foi pour l'identifiant.
        m = await c.get(MS_GRAPH_ME, headers={"Authorization": f"Bearer {jeton}"})
    if m.status_code >= 400:
        raise ErreurSso("echange_refuse", f"Microsoft /me {m.status_code}")
    moi = m.json() or {}
    email = (moi.get("mail") or (moi.get("userPrincipalName") if "@" in str(moi.get("userPrincipalName") or "") else "") or "")
    if not moi.get("id"):
        raise ErreurSso("jeton_invalide", "identifiant Microsoft absent")
    if not email:
        raise ErreurSso("email_absent", "Microsoft n'a pas transmis d'adresse e-mail")
    # Microsoft ne garantit pas la propriété de l'adresse (comptes d'organisation) : jamais de fusion automatique.
    return {"sujet": str(moi["id"]), "email": str(email).strip().lower(), "prenom": (moi.get("givenName") or "")[:80],
            "email_garanti": False}


async def echanger_thesustain(code: str, verifier: str, redirect_uri: str, nonce: str) -> dict:  # noqa: ARG001
    cid, sec = identifiants("thesustain")
    conf = await _sso.adresses_thesustain()
    if not conf.get("token") or not conf.get("userinfo"):
        raise ErreurSso("non_configure", "adresses TheSustain absentes")
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(conf["token"], data={"client_id": cid, "client_secret": sec, "code": code,
                                              "redirect_uri": redirect_uri, "grant_type": "authorization_code",
                                              "code_verifier": verifier})
        if r.status_code >= 400:
            raise ErreurSso("echange_refuse", f"TheSustain token {r.status_code}")
        jeton = (r.json() or {}).get("access_token")
        if not jeton:
            raise ErreurSso("jeton_invalide", "access_token absent")
        i = await c.get(conf["userinfo"], headers={"Authorization": f"Bearer {jeton}"})
    if i.status_code >= 400:
        raise ErreurSso("echange_refuse", f"TheSustain userinfo {i.status_code}")
    infos = i.json() or {}
    if infos.get("email_verified") is False:
        raise ErreurSso("email_non_verifie", "TheSustain : adresse non vérifiée")
    email = infos.get(os.environ.get("THESUSTAIN_OAUTH_EMAIL_FIELD", "email"))
    if not infos.get("sub") or not email:
        raise ErreurSso("email_absent", "TheSustain n'a pas transmis d'identifiant ou d'adresse e-mail")
    return {"sujet": str(infos["sub"]), "email": str(email).strip().lower(),
            "prenom": (infos.get("given_name") or "")[:80], "email_garanti": infos.get("email_verified") is True,
            "infos": {k: infos.get(k) for k in ("given_name", "name") if infos.get(k)}}


ECHANGES = {"google": echanger_google, "facebook": echanger_facebook, "microsoft": echanger_microsoft,
            "thesustain": echanger_thesustain}


def install_identite_federee(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    creer_token, trouver_ou_creer = g["_creer_token"], g["_trouver_ou_creer_compte"]

    def _verifier_fournisseur(fournisseur: str) -> str:
        f = (fournisseur or "").lower()
        if f not in FOURNISSEURS:
            raise HTTPException(404, "Fournisseur inconnu.")
        if not configure(f):
            raise HTTPException(503, f"La connexion avec {f.capitalize()} n'est pas encore activée.")
        return f

    def _cookie_navigateur(request: Request) -> str:
        return (request.cookies.get(COOKIE) or "").strip()

    def _poser_cookie(reponse, valeur: str, espace: str, duree: int) -> None:
        securise = (origines_espaces().get(espace) or "").startswith("https://")
        reponse.set_cookie(COOKIE, valeur, max_age=duree, httponly=True, secure=securise, samesite="lax",
                           path="/api/identite")

    def _vers_espace(espace: str, chemin: str):
        return f"{origines_espaces().get(espace) or ''}{chemin}"

    async def _creer_compte(db: AsyncSession, email: str, profil: str, fournisseur: str):
        # Même création que le lien magique / OAuth de l'App : rôle « client », mot de passe aléatoire inutilisable,
        # parrainage activé. Appelé seulement quand aucun compte n'existe pour cet e-mail.
        u = await trouver_ou_creer(db, email)
        # Les espaces abonnés (Marketplace : profil CLIENT) réagissent sans dépendance directe entre modules.
        await evenements.publier("compte.cree", db=db, user=u, origine=fournisseur)
        await db.commit()
        log.info("Compte créé par %s (profil demandé : %s)", fournisseur, profil)
        return u

    async def _lier(db: AsyncSession, user_id: str, fournisseur: str, ident: dict, consentement: bool) -> None:
        maintenant = int(time.time())
        db.add(IdentiteExterne(user_id=user_id, fournisseur=fournisseur, sujet=ident["sujet"], email=ident["email"],
                               consentement_ts=maintenant if consentement else None, cree_ts=maintenant,
                               utilise_ts=maintenant))
        await db.commit()

    def _suite_apres(espace: str, suite: str, profil: str) -> str:
        # Choix VENDEUR : direction l'onboarding vendeur de la Marketplace (la demande reste à valider).
        return "/vendor/onboarding" if (espace == "marketplace" and profil == "vendeur") else suite

    async def _ticket(db: AsyncSession, nature: str, fournisseur: str, ident: dict, etat: EtatOAuth) -> str:
        t = secrets.token_urlsafe(32)
        maintenant = int(time.time())
        db.add(IdentiteEnAttente(ticket_hash=_h(t), nature=nature, fournisseur=fournisseur, sujet=ident["sujet"],
                                 email=ident["email"], prenom=ident.get("prenom") or None,
                                 navigateur_hash=etat.navigateur_hash, espace=etat.espace, suite=etat.suite,
                                 profil=etat.profil, expire_ts=maintenant + DUREE_TICKET_S, cree_ts=maintenant))
        await db.commit()
        return t

    # ══════════ Informations publiques ══════════
    @api.get("/identite/fournisseurs", tags=["auth"])
    async def fournisseurs(db: AsyncSession = Depends(get_db)):
        """Méthodes proposées par l'écran de connexion de la Marketplace : configurées ET activées (Admin › SSO)."""
        await _sso.rafraichir(db)
        return _sso.disponibles("marketplace")

    @api.get("/identite/oauth/config", tags=["auth"])
    async def config_oauth():
        """Adresses de retour EXACTES à déclarer chez Google et Facebook (aucun secret)."""
        return {f: {"configure": configure(f), "adresses_retour": [a for a in (adresse_retour(e, f) for e in ESPACES_SSO) if a]}
                for f in FOURNISSEURS}

    # ══════════ 1. Démarrage ══════════
    class DebutIn(BaseModel):
        espace: str = "marketplace"
        suite: str = "/"
        profil: str = "client"
        consentement: bool = False

    @api.post("/identite/oauth/{fournisseur}/debut", tags=["auth"])
    async def debut(fournisseur: str, body: DebutIn, request: Request, db: AsyncSession = Depends(get_db)):
        f = _verifier_fournisseur(fournisseur)
        if body.espace not in ESPACES_SSO:
            raise HTTPException(422, "Espace inconnu.")
        await _sso.exiger(db, f, body.espace)
        attendu = origines_espaces().get(body.espace)
        if not attendu:
            raise HTTPException(404, "Cet espace n'est pas encore ouvert.")
        if origine(request.headers.get("origin") or "") != attendu:
            raise HTTPException(403, "Origine non autorisée.")
        if body.profil not in ("client", "vendeur"):
            raise HTTPException(422, "Profil inconnu.")
        etat, verifier, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(64), secrets.token_urlsafe(24)
        navigateur = _cookie_navigateur(request) or secrets.token_urlsafe(32)
        maintenant = int(time.time())
        db.add(EtatOAuth(etat_hash=_h(etat), fournisseur=f, code_verifier=verifier, nonce=nonce,
                         navigateur_hash=_h(navigateur), espace=body.espace, suite=chemin_sur(body.suite),
                         profil=body.profil, consentement=bool(body.consentement),
                         expire_ts=maintenant + DUREE_ETAT_S, cree_ts=maintenant))
        await db.commit()
        cid, _ = identifiants(f)
        params = {"client_id": cid, "redirect_uri": adresse_retour(body.espace, f), "response_type": "code",
                  "state": etat, "code_challenge": defi_pkce(verifier), "code_challenge_method": "S256"}
        if f == "google":
            params.update(scope="openid email profile", nonce=nonce, prompt="select_account")
            url = f"{GOOGLE_AUTH}?{urlencode(params)}"
        elif f == "microsoft":
            params.update(scope="openid email profile User.Read", nonce=nonce, prompt="select_account")
            url = f"https://login.microsoftonline.com/{tenant_microsoft()}/oauth2/v2.0/authorize?{urlencode(params)}"
        elif f == "thesustain":
            autorisation = (await _sso.adresses_thesustain()).get("authorize")
            if not autorisation:
                raise HTTPException(503, "La connexion avec TheSustain n'est pas encore activée.")
            params.update(scope=_sso.valeur("thesustain", "scope", "openid email profile"), nonce=nonce)
            url = f"{autorisation}?{urlencode(params)}"
        else:
            params.update(scope="email,public_profile")
            url = f"{FB_AUTH}?{urlencode(params)}"
        reponse = JSONResponse({"url": url})
        _poser_cookie(reponse, navigateur, body.espace, DUREE_ETAT_S + DUREE_TICKET_S)
        return reponse

    # ══════════ 2. Retour du fournisseur ══════════
    @api.get("/identite/oauth/{fournisseur}/retour", tags=["auth"])
    async def retour(fournisseur: str, request: Request, code: Optional[str] = None, state: Optional[str] = None,
                     error: Optional[str] = None, db: AsyncSession = Depends(get_db)):
        f = (fournisseur or "").lower()
        etat = await db.get(EtatOAuth, _h(state)) if state and len(state) <= 200 else None
        espace = etat.espace if etat else "marketplace"

        def _erreur(code_erreur: str):
            return RedirectResponse(_vers_espace(espace, f"/auth/sso?erreur={code_erreur}"), status_code=303)

        maintenant = int(time.time())
        if etat is None or etat.fournisseur != f:
            return _erreur("lien_expire")
        # Usage unique : une seule requête peut consommer le state.
        r = await db.execute(update(EtatOAuth).where(EtatOAuth.etat_hash == etat.etat_hash, EtatOAuth.utilise_ts.is_(None))
                             .values(utilise_ts=maintenant))
        await db.commit()
        if r.rowcount != 1 or etat.expire_ts < maintenant:
            return _erreur("lien_expire")
        navigateur = _cookie_navigateur(request)
        if not navigateur or not hmac.compare_digest(_h(navigateur), etat.navigateur_hash):
            log.warning("SSO %s : navigateur différent de celui qui a démarré la connexion", f)
            return _erreur("navigateur_different")
        if error or not code:
            return _erreur("annule")
        if f not in FOURNISSEURS or not configure(f):
            return _erreur("non_configure")
        await _sso.rafraichir(db)
        if not _sso.active(f, etat.espace):
            return _erreur("methode_desactivee")
        try:
            ident = await ECHANGES[f](code, etat.code_verifier, adresse_retour(etat.espace, f), etat.nonce)
        except ErreurSso as e:
            log.warning("SSO %s refusé : %s (%s)", f, e.code, e.detail)
            return _erreur(e.code)
        except Exception as e:  # noqa: BLE001 — jamais de 500 brut au retour du fournisseur
            log.warning("SSO %s : échec inattendu %s", f, type(e).__name__)
            return _erreur("indisponible")

        lien = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.fournisseur == f,
                                                               IdentiteExterne.sujet == ident["sujet"]))).scalar_one_or_none()
        user = await db.get(User, lien.user_id) if lien else None
        if lien is None:
            existant = (await db.execute(select(User).where(User.email == ident["email"]))).scalar_one_or_none()
            if existant is not None and ident["email_garanti"]:
                user = existant
                await _lier(db, user.id, f, ident, consentement=False)
                # Adresse prouvée par Google : vérification en attente close (verification_email_ext).
                await evenements.publier("email.prouve", db=db, user=user, methode=f)
            elif existant is not None:
                t = await _ticket(db, "liaison", f, ident, etat)
                return RedirectResponse(_vers_espace(etat.espace, f"/auth/sso#ticket={t}"), status_code=303)
            elif etat.consentement:
                user = await _creer_compte(db, ident["email"], etat.profil, f)
                await _lier(db, user.id, f, ident, consentement=True)
            else:
                t = await _ticket(db, "creation", f, ident, etat)
                return RedirectResponse(_vers_espace(etat.espace, f"/auth/sso#ticket={t}"), status_code=303)
        else:
            lien.utilise_ts = maintenant
            await db.commit()
        if user is None:
            return _erreur("compte_introuvable")
        if getattr(user, "bloque", False):
            return _erreur("compte_suspendu")
        if f == "thesustain":   # membre TheSustain : même marquage que la connexion de l'App (abonné dans server.py)
            await evenements.publier("identite.thesustain", db=db, user=user, infos=ident.get("infos"))
        url = await creer_code_transfert(db, user.id, etat.espace, _suite_apres(etat.espace, etat.suite, etat.profil))
        reponse = RedirectResponse(url, status_code=303)
        reponse.delete_cookie(COOKIE, path="/api/identite")
        return reponse

    # ══════════ 3. Étapes restantes ══════════
    class TicketIn(BaseModel):
        ticket: str = Field(min_length=20, max_length=100)

    async def _lire_ticket(db: AsyncSession, ticket: str, request: Request) -> IdentiteEnAttente:
        t = await db.get(IdentiteEnAttente, _h(ticket))
        navigateur = _cookie_navigateur(request)
        if (t is None or t.utilise_ts is not None or t.expire_ts < int(time.time()) or not navigateur
                or not hmac.compare_digest(_h(navigateur), t.navigateur_hash)):
            raise HTTPException(410, "Cette étape a expiré. Recommencez la connexion.")
        return t

    async def _consommer(db: AsyncSession, t: IdentiteEnAttente) -> None:
        r = await db.execute(update(IdentiteEnAttente).where(IdentiteEnAttente.ticket_hash == t.ticket_hash,
                                                             IdentiteEnAttente.utilise_ts.is_(None))
                             .values(utilise_ts=int(time.time())))
        await db.commit()
        if r.rowcount != 1:
            raise HTTPException(410, "Cette étape a déjà été utilisée.")

    @api.post("/identite/en-attente", tags=["auth"])
    async def en_attente(body: TicketIn, request: Request, db: AsyncSession = Depends(get_db)):
        t = await _lire_ticket(db, body.ticket, request)
        return {"nature": t.nature, "fournisseur": t.fournisseur, "email": t.email, "prenom": t.prenom or "",
                "profil": t.profil, "expire_dans": max(0, t.expire_ts - int(time.time()))}

    class CreationIn(TicketIn):
        consentement: bool
        profil: str = "client"

    @api.post("/identite/en-attente/creer", tags=["auth"])
    async def en_attente_creer(body: CreationIn, request: Request, db: AsyncSession = Depends(get_db)):
        if not body.consentement:
            raise HTTPException(422, "Acceptez les conditions d'utilisation et la politique de confidentialité.")
        if body.profil not in ("client", "vendeur"):
            raise HTTPException(422, "Profil inconnu.")
        t = await _lire_ticket(db, body.ticket, request)
        await _sso.exiger(db, t.fournisseur, t.espace)
        if t.nature != "creation":
            raise HTTPException(409, "Un compte existe déjà avec cette adresse : connectez-vous pour le relier.")
        if (await db.execute(select(User).where(User.email == t.email))).scalar_one_or_none() is not None:
            raise HTTPException(409, "Un compte existe déjà avec cette adresse : connectez-vous pour le relier.")
        deja = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.fournisseur == t.fournisseur,
                                                               IdentiteExterne.sujet == t.sujet))).scalar_one_or_none()
        if deja is not None:
            raise HTTPException(409, "Cette identité est déjà reliée à un compte Zayado.")
        await _consommer(db, t)
        u = await _creer_compte(db, t.email, body.profil, t.fournisseur)
        await _lier(db, u.id, t.fournisseur, {"sujet": t.sujet, "email": t.email}, consentement=True)
        reponse = JSONResponse({"access_token": creer_token(u.id, u.role), "email": u.email,
                                "suite": _suite_apres(t.espace, t.suite, body.profil)})
        reponse.delete_cookie(COOKIE, path="/api/identite")
        return reponse

    @api.post("/identite/en-attente/lier", tags=["auth"])
    async def en_attente_lier(body: TicketIn, request: Request, db: AsyncSession = Depends(get_db)):
        """Le compte existant est prouvé par la connexion (mot de passe, lien e-mail ou session Zayado)."""
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous d'abord au compte Zayado à relier.")
        u = await db.get(User, uid)
        if u is None or getattr(u, "bloque", False):
            raise HTTPException(403, "Compte indisponible.")
        t = await _lire_ticket(db, body.ticket, request)
        await _sso.exiger(db, t.fournisseur, t.espace)
        deja = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.fournisseur == t.fournisseur,
                                                               IdentiteExterne.sujet == t.sujet))).scalar_one_or_none()
        if deja is not None and deja.user_id != u.id:
            raise HTTPException(409, "Cette identité est déjà reliée à un autre compte Zayado.")
        await _consommer(db, t)
        if deja is None:
            await _lier(db, u.id, t.fournisseur, {"sujet": t.sujet, "email": t.email}, consentement=False)
        log.info("Identité %s reliée à un compte existant", t.fournisseur)
        reponse = JSONResponse({"ok": True, "fournisseur": t.fournisseur, "suite": t.suite})
        reponse.delete_cookie(COOKIE, path="/api/identite")
        return reponse

    # ══════════ Identités reliées au compte connecté ══════════
    @api.get("/identite/liaisons", tags=["auth"])
    async def liaisons(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connexion requise.")
        rows = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.user_id == uid))).scalars().all()
        await _sso.rafraichir(db)
        return {"items": [{"fournisseur": r.fournisseur, "email": r.email, "depuis": r.cree_ts} for r in rows],
                "disponibles": {f: _sso.operationnel(f, "marketplace") for f in FOURNISSEURS}}

    @api.delete("/identite/liaisons/{fournisseur}", tags=["auth"])
    async def delier(fournisseur: str, db: AsyncSession = Depends(get_db)):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connexion requise.")
        rows = (await db.execute(select(IdentiteExterne).where(IdentiteExterne.user_id == uid,
                                                               IdentiteExterne.fournisseur == fournisseur.lower()))).scalars().all()
        for r in rows:
            await db.delete(r)
        await db.commit()
        return {"ok": True, "retirees": len(rows)}
