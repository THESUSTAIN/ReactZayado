"""Admin › Paramètres › Configuration des SSO : méthodes de connexion par application, identifiants OAuth.

SEUL endroit qui lit les identifiants OAuth (Google, Microsoft, Facebook, TheSustain) et qui dit si une méthode
de connexion est permise pour une application. La connexion de l'App (server.py), celle de la Marketplace
(identite_federee_ext) et le rafraîchissement des jetons Drive / OneDrive passent tous par ici.

Six méthodes : mot_de_passe, google, microsoft, facebook, thesustain, lien_magique.
Deux applications : « app » (Zayado App, avec Admin et Entreprise qui partagent sa connexion) et « marketplace ».

Source des identifiants, fixée par USER_BD_SSO_KEYS (variable serveur, jamais modifiable depuis une interface) :
  • absente ou « false » (défaut) → « env » : variables Railway / serveur (GOOGLE_CLIENT_ID, …), consultables
    en état seulement depuis l'administration ;
  • « true » → « base » : identifiants saisis dans l'administration, secrets chiffrés avec FERNET_KEY (Fernet)
    dans la table sso_methodes, pris en compte sans redéploiement (relus toutes les 10 s par chaque instance).
Aucun repli d'une source vers l'autre. FERNET_KEY n'est jamais générée ni remplacée ici : absente ou invalide,
l'enregistrement et la lecture des secrets sont bloqués avec un diagnostic explicite.

Trois états distincts, par méthode et par application :
  CONFIGURÉ    les identifiants nécessaires sont présents et lisibles (toujours vrai pour mot de passe / lien) ;
  ACTIVÉ       l'interrupteur de l'application est sur ON (par défaut : ON, rien ne change au déploiement) ;
  OPÉRATIONNEL configuré ET activé ET pris en charge par cette application (et e-mails sortants pour le lien).
Une méthode désactivée est refusée par le serveur (403), pas seulement masquée dans l'interface.
Les secrets ne sont jamais renvoyés au frontend ni écrits dans les journaux (le journal admin ignore le corps
des requêtes /api/admin/sso/).
"""
import json
import logging
import os
import re
import time
from typing import Optional

import httpx

from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_partages.socle.contexte import uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db

log = logging.getLogger("zayado.sso")

VARIABLE_SOURCE = "USER_BD_SSO_KEYS"
APPLICATIONS = {"marketplace": "Marketplace", "app": "Zayado App"}
TTL_S = 10.0

# (champ, libellé, secret, requis)
METHODES = {
    "mot_de_passe": {"libelle": "E-mail et mot de passe", "champs": ()},
    "google": {"libelle": "Google SSO", "champs": (
        ("client_id", "Client ID", False, True), ("client_secret", "Client secret", True, True))},
    "microsoft": {"libelle": "Microsoft SSO", "champs": (
        ("client_id", "Application (client) ID", False, True), ("client_secret", "Client secret", True, True),
        ("tenant", "Locataire (tenant) — « common » par défaut", False, False))},
    "facebook": {"libelle": "Facebook SSO", "champs": (
        ("client_id", "Identifiant de l'application (App ID)", False, True),
        ("client_secret", "Clé secrète de l'application (App secret)", True, True))},
    "thesustain": {"libelle": "TheSustain SSO", "champs": (
        ("client_id", "Client ID", False, True), ("client_secret", "Client secret", True, True),
        ("oidc_issuer", "Émetteur OIDC (découverte automatique)", False, False),
        ("authorize_url", "Adresse d'autorisation (sans émetteur OIDC)", False, False),
        ("token_url", "Adresse du jeton (sans émetteur OIDC)", False, False),
        ("userinfo_url", "Adresse userinfo (sans émetteur OIDC)", False, False),
        ("scope", "Portée (scope) — « openid email profile » par défaut", False, False))},
    "lien_magique": {"libelle": "Lien magique par e-mail", "champs": ()},
}
VARIABLES = {
    "google": {"client_id": "GOOGLE_CLIENT_ID", "client_secret": "GOOGLE_CLIENT_SECRET"},
    "microsoft": {"client_id": "MICROSOFT_CLIENT_ID", "client_secret": "MICROSOFT_CLIENT_SECRET", "tenant": "MICROSOFT_TENANT"},
    "facebook": {"client_id": "FACEBOOK_CLIENT_ID", "client_secret": "FACEBOOK_CLIENT_SECRET"},
    "thesustain": {"client_id": "THESUSTAIN_CLIENT_ID", "client_secret": "THESUSTAIN_CLIENT_SECRET",
                   "oidc_issuer": "THESUSTAIN_OIDC_ISSUER", "authorize_url": "THESUSTAIN_OAUTH_AUTHORIZE_URL",
                   "token_url": "THESUSTAIN_OAUTH_TOKEN_URL", "userinfo_url": "THESUSTAIN_OAUTH_USERINFO_URL",
                   "scope": "THESUSTAIN_OAUTH_SCOPE"},
}
# Ce que chaque écran de connexion sait réellement faire aujourd'hui.
PRISE_EN_CHARGE = {
    "app": {"mot_de_passe", "lien_magique", "google", "microsoft", "thesustain"},
    "marketplace": {"mot_de_passe", "lien_magique", "google", "microsoft", "facebook", "thesustain"},
}
NON_PRIS_EN_CHARGE = {("facebook", "app"): "L'écran de connexion de Zayado App ne propose pas encore Facebook."}


class SsoMethode(Base):
    """Une ligne par méthode : interrupteurs par application et, en source « base », identifiants (secrets chiffrés)."""
    __tablename__ = "sso_methodes"
    methode: Mapped[str] = mapped_column(String(20), primary_key=True)
    actif_app: Mapped[bool] = mapped_column(Boolean, default=True)
    actif_marketplace: Mapped[bool] = mapped_column(Boolean, default=True)
    champs_publics: Mapped[Optional[str]] = mapped_column(Text, nullable=True)     # {champ: valeur} non secrets
    secrets_chiffres: Mapped[Optional[str]] = mapped_column(Text, nullable=True)   # {champ: jeton Fernet}
    maj_ts: Mapped[int] = mapped_column(BigInteger, default=0)
    maj_par: Mapped[str] = mapped_column(String(36), default="")


class ChiffrementIndisponible(Exception):
    """FERNET_KEY absente, invalide, ou différente de celle qui a chiffré les secrets."""


# ─────────────── Chiffrement strict (aucun repli en clair, aucune clé générée) ───────────────

def _fernet() -> Fernet:
    cle = (os.environ.get("FERNET_KEY") or "").strip()
    if not cle:
        raise ChiffrementIndisponible("FERNET_KEY absente : les secrets SSO ne peuvent être ni enregistrés ni lus.")
    try:
        return Fernet(cle.encode())
    except (ValueError, TypeError):
        raise ChiffrementIndisponible("FERNET_KEY invalide : les secrets SSO ne peuvent être ni enregistrés ni lus.") from None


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
        raise ChiffrementIndisponible("Secrets SSO illisibles avec la FERNET_KEY actuelle (clé changée depuis l'enregistrement ?).") from None


# ─────────────── État en mémoire (copie des lignes, secrets toujours chiffrés) ───────────────

_ETAT: dict = {"t": 0.0, "lignes": {}}
_ENVOI_EMAIL = {"possible": lambda: True}


def source() -> str:
    v = (os.environ.get("USER_BD_SSO_KEYS") or "").strip().lower()
    return "base" if v in ("true", "1", "oui", "yes") else "env"


def _ligne_vers_dict(l: SsoMethode) -> dict:
    def _json(t):
        try:
            v = json.loads(t) if t else {}
        except ValueError:
            v = {}
        return v if isinstance(v, dict) else {}
    return {"actif": {"app": l.actif_app is not False, "marketplace": l.actif_marketplace is not False},
            "publics": _json(l.champs_publics), "secrets": _json(l.secrets_chiffres),
            "maj_ts": l.maj_ts or 0, "maj_par": l.maj_par or ""}


async def rafraichir(db: Optional[AsyncSession] = None, ttl: float = TTL_S) -> None:
    if ttl and time.monotonic() - _ETAT["t"] < ttl:
        return
    try:
        async def _lire(s):
            return {l.methode: _ligne_vers_dict(l) for l in (await s.execute(select(SsoMethode))).scalars().all()}
        if db is not None:
            lignes = await _lire(db)
        else:
            async with async_session() as s:
                lignes = await _lire(s)
        _ETAT.update(lignes=lignes, t=time.monotonic())
    except Exception as e:  # noqa: BLE001 — base momentanément indisponible : dernière lecture conservée
        log.warning("Configuration SSO non relue (%s) : dernière configuration conservée.", type(e).__name__)


def _ligne(methode: str) -> dict:
    return _ETAT["lignes"].get(methode) or {}


def _env(methode: str) -> dict:
    # Lectures littérales, une par variable (l'inventaire de référence les retrouve).
    lues = {
        "google": lambda: {"client_id": os.environ.get("GOOGLE_CLIENT_ID"), "client_secret": os.environ.get("GOOGLE_CLIENT_SECRET")},
        "microsoft": lambda: {"client_id": os.environ.get("MICROSOFT_CLIENT_ID"), "client_secret": os.environ.get("MICROSOFT_CLIENT_SECRET"),
                              "tenant": os.environ.get("MICROSOFT_TENANT")},
        "facebook": lambda: {"client_id": os.environ.get("FACEBOOK_CLIENT_ID"), "client_secret": os.environ.get("FACEBOOK_CLIENT_SECRET")},
        "thesustain": lambda: {"client_id": os.environ.get("THESUSTAIN_CLIENT_ID"), "client_secret": os.environ.get("THESUSTAIN_CLIENT_SECRET"),
                               "oidc_issuer": os.environ.get("THESUSTAIN_OIDC_ISSUER"),
                               "authorize_url": os.environ.get("THESUSTAIN_OAUTH_AUTHORIZE_URL"),
                               "token_url": os.environ.get("THESUSTAIN_OAUTH_TOKEN_URL"),
                               "userinfo_url": os.environ.get("THESUSTAIN_OAUTH_USERINFO_URL"),
                               "scope": os.environ.get("THESUSTAIN_OAUTH_SCOPE")},
    }.get(methode)
    return {c: (v or "").strip() for c, v in (lues() if lues else {}).items()}


def _en_base(methode: str) -> dict:
    l = _ligne(methode)
    valeurs = {c: str(v).strip() for c, v in (l.get("publics") or {}).items() if v}
    valeurs.update({c: _dechiffrer(j) for c, j in (l.get("secrets") or {}).items() if j})
    return valeurs


def identifiants(methode: str) -> dict:
    """Identifiants en clair, EN MÉMOIRE seulement, pour l'appel au fournisseur. Lève ChiffrementIndisponible."""
    if methode not in VARIABLES:
        return {}
    return _en_base(methode) if source() == "base" else _env(methode)


def valeur(methode: str, champ: str, defaut: str = "") -> str:
    """Une valeur, ou `defaut` si absente ou illisible (FERNET_KEY) — jamais d'exception."""
    try:
        return identifiants(methode).get(champ) or defaut
    except ChiffrementIndisponible:
        return defaut


def _complet(methode: str, v: dict) -> bool:
    if methode not in VARIABLES:
        return True
    if not all(v.get(c) for c, _, _, requis in METHODES[methode]["champs"] if requis):
        return False
    if methode == "thesustain":
        return bool(v.get("oidc_issuer") or v.get("authorize_url"))
    return True


def configure(methode: str) -> bool:
    try:
        return _complet(methode, identifiants(methode))
    except ChiffrementIndisponible:
        return False


def active(methode: str, application: str) -> bool:
    return (_ligne(methode).get("actif") or {}).get(application, True) is not False


def raisons_non_operationnel(methode: str, application: str, actifs: Optional[dict] = None) -> list:
    r = []
    if methode not in PRISE_EN_CHARGE.get(application, set()):
        r.append(NON_PRIS_EN_CHARGE.get((methode, application), "Non proposé par cette application."))
    est_actif = (actifs or {}).get((methode, application), active(methode, application))
    if not est_actif:
        r.append(f"Désactivé pour {APPLICATIONS.get(application, application)}.")
    if methode in VARIABLES:
        try:
            if not _complet(methode, identifiants(methode)):
                r.append("Identifiants incomplets.")
        except ChiffrementIndisponible as e:
            r.append(str(e))
    if methode == "lien_magique" and not _ENVOI_EMAIL["possible"]():
        r.append("Aucun service d'envoi d'e-mails configuré : les liens ne peuvent pas partir.")
    return r


def operationnel(methode: str, application: str) -> bool:
    return not raisons_non_operationnel(methode, application)


def application_de(request: Optional[Request]) -> str:
    """« marketplace » si l'appel vient de l'adresse configurée de la Marketplace (en-tête Origin), sinon « app »."""
    from sessions_domaines_ext import origine, origines_espaces
    o = origine((request.headers.get("origin") or "") if request is not None else "")
    mp = origines_espaces().get("marketplace")
    return "marketplace" if (o and mp and o == mp) else "app"


async def exiger(db: Optional[AsyncSession], methode: str, application: str) -> None:
    """Refuse (403) une connexion par une méthode désactivée pour cette application."""
    await rafraichir(db)
    if not active(methode, application):
        raise HTTPException(403, f"La connexion « {METHODES[methode]['libelle']} » est désactivée pour "
                                 f"{APPLICATIONS.get(application, application)}. Choisissez une autre méthode.")


def disponibles(application: str) -> dict:
    """Pour les écrans de connexion : méthode → proposée (opérationnelle) dans cette application."""
    return {m: operationnel(m, application) for m in METHODES}


# ─────────────── Administration ───────────────

_URL = re.compile(r"^https://[^\s/]+(/[^\s]*)?$")


def _valider(methode: str, valeurs: dict) -> list:
    e = []
    for c, v in valeurs.items():
        if len(v) > 500:
            e.append(f"{c} : valeur trop longue.")
    if methode == "microsoft" and valeurs.get("tenant") and not re.fullmatch(r"[A-Za-z0-9.\-]{2,100}", valeurs["tenant"]):
        e.append("Locataire Microsoft invalide (common, organizations, consumers, un identifiant ou un domaine).")
    if methode == "facebook" and valeurs.get("client_id") and not valeurs["client_id"].isdigit():
        e.append("L'App ID Facebook ne contient que des chiffres.")
    for c in ("oidc_issuer", "authorize_url", "token_url", "userinfo_url"):
        if valeurs.get(c) and not _URL.match(valeurs[c]):
            e.append(f"{c} : adresse https:// attendue.")
    if methode == "thesustain" and valeurs.get("authorize_url") and not valeurs.get("oidc_issuer") \
            and not (valeurs.get("token_url") and valeurs.get("userinfo_url")):
        e.append("Sans émetteur OIDC, les trois adresses (autorisation, jeton, userinfo) sont nécessaires.")
    return e


_THESUSTAIN_OIDC: dict = {}


async def adresses_thesustain() -> dict:
    """Adresses OAuth de TheSustain : saisies (authorize/token/userinfo) ou découvertes via l'émetteur OIDC
    (/.well-known/openid-configuration, en cache 1 h). Partagé par la connexion de l'App et de la Marketplace."""
    conf = {"authorize": valeur("thesustain", "authorize_url"), "token": valeur("thesustain", "token_url"),
            "userinfo": valeur("thesustain", "userinfo_url")}
    emetteur = valeur("thesustain", "oidc_issuer").rstrip("/")
    if emetteur and not all(conf.values()):
        doc = _THESUSTAIN_OIDC.get(emetteur)
        if doc is None or time.time() - doc.get("_t", 0) > 3600:
            try:
                async with httpx.AsyncClient(timeout=8) as client:
                    r = await client.get(f"{emetteur}/.well-known/openid-configuration")
                    r.raise_for_status()
                    doc = {**r.json(), "_t": time.time()}
                    _THESUSTAIN_OIDC[emetteur] = doc
            except Exception as e:  # noqa: BLE001
                log.warning("SSO TheSustain : découverte OIDC impossible (%s)", type(e).__name__)
                doc = {}
        conf["authorize"] = conf["authorize"] or doc.get("authorization_endpoint", "")
        conf["token"] = conf["token"] or doc.get("token_endpoint", "")
        conf["userinfo"] = conf["userinfo"] or doc.get("userinfo_endpoint", "")
    return conf


def install_sso_config(g: dict) -> None:
    api = g["api"]
    admin = Depends(g["exiger_role"]("admin"))
    User = g["User"]
    # Mêmes clés d'envoi que send_email (server.py) : Emergent ou Brevo.
    _ENVOI_EMAIL["possible"] = lambda: bool(os.environ.get("EMERGENT_EMAIL_KEY") or os.environ.get("BREVO_API_KEY"))

    app = g.get("app")
    if app is not None:
        @app.on_event("startup")
        async def _charger_sso():
            await rafraichir(ttl=0)

    def _connue(methode: str) -> str:
        if methode not in METHODES:
            raise HTTPException(404, "Méthode de connexion inconnue.")
        return methode

    async def _ligne_db(db: AsyncSession, methode: str) -> SsoMethode:
        l = await db.get(SsoMethode, methode)
        if l is None:
            l = SsoMethode(methode=methode, actif_app=True, actif_marketplace=True)
            db.add(l)
        return l

    def _adresses_retour(methode: str) -> dict:
        from sessions_domaines_ext import origines_espaces
        urls = origines_espaces()
        backend = (os.environ.get("BACKEND_PUBLIC_URL") or "").rstrip("/")
        front = (os.environ.get("FRONTEND_PUBLIC_URL") or os.environ.get("PUBLIC_FRONTEND_URL") or "").rstrip("/")
        res = {}
        if methode in ("google", "microsoft", "thesustain") and front:
            res["app"] = [f"{front}/login"] + ([f"{backend}/api/connexion/oauth/{methode}/callback"] if backend else [])
        if methode in VARIABLES and urls.get("marketplace"):
            res["marketplace"] = [f"{urls['marketplace']}/api/identite/oauth/{methode}/retour"]
        return res

    async def _email(db, uid) -> Optional[str]:
        u = await db.get(User, uid) if uid else None
        return u.email if u else None

    async def _vue(db: AsyncSession) -> dict:
        await rafraichir(db, ttl=0)
        src = source()
        chiffre_ok, chiffre_msg = chiffrement_operationnel()
        methodes = []
        for m, d in METHODES.items():
            erreur, valeurs = "", {}
            try:
                valeurs = identifiants(m)
            except ChiffrementIndisponible as e:
                erreur = str(e)
            l = _ligne(m)
            champs = [{"id": c, "libelle": lib, "secret": sec, "requis": req, "configure": bool(valeurs.get(c)),
                       # Jamais la valeur d'un secret ; les champs publics (Client ID, tenant, adresses) sont montrés.
                       **({} if sec else {"valeur": valeurs.get(c, "")}),
                       **({"variable": VARIABLES[m][c]} if src == "env" else {})}
                      for c, lib, sec, req in d["champs"]]
            applications = {}
            for a in APPLICATIONS:
                raisons = raisons_non_operationnel(m, a)
                applications[a] = {"active": active(m, a), "prise_en_charge": m in PRISE_EN_CHARGE[a],
                                    "operationnel": not raisons, "raisons": raisons}
            methodes.append({
                "id": m, "libelle": d["libelle"], "identifiants_requis": m in VARIABLES,
                "configure": configure(m), "champs": champs, "erreur": erreur, "applications": applications,
                "adresses_retour": _adresses_retour(m),
                "saisie_possible": src == "base" and chiffre_ok and m in VARIABLES,
                "maj_le": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(l["maj_ts"])) if l.get("maj_ts") else None,
                "maj_par": await _email(db, l.get("maj_par")),
            })
        return {"source": src, "variable_source": VARIABLE_SOURCE,
                "chiffrement": {"operationnel": chiffre_ok, "message": chiffre_msg},
                "applications": APPLICATIONS, "methodes": methodes}

    def _verifier_reste_une_methode(application: str, methode: str, actif: bool) -> None:
        """Jamais d'application sans aucune méthode de connexion opérationnelle (sinon plus personne n'entre)."""
        hypothese = {(methode, application): actif}
        restantes = [m for m in METHODES if not raisons_non_operationnel(m, application, hypothese)]
        if not restantes:
            raise HTTPException(409, f"Impossible : {APPLICATIONS[application]} n'aurait plus aucune méthode de connexion opérationnelle.")

    @api.get("/admin/sso/config")
    async def sso_config(db: AsyncSession = Depends(get_db), _r=admin):
        return await _vue(db)

    class ActivationIn(BaseModel):
        application: str = Field(pattern="^(app|marketplace)$")
        actif: bool

    @api.put("/admin/sso/{methode}/activation")
    async def sso_activation(methode: str, body: ActivationIn, db: AsyncSession = Depends(get_db), _r=admin):
        _connue(methode)
        await rafraichir(db, ttl=0)
        if not body.actif:
            _verifier_reste_une_methode(body.application, methode, False)
        l = await _ligne_db(db, methode)
        if body.application == "app":
            l.actif_app = body.actif
        else:
            l.actif_marketplace = body.actif
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        log.info("SSO : %s %s pour %s.", methode, "activée" if body.actif else "désactivée", body.application)
        return await _vue(db)

    class IdentifiantsIn(BaseModel):
        valeurs: dict[str, str] = Field(default_factory=dict)

    @api.put("/admin/sso/{methode}/identifiants")
    async def sso_identifiants(methode: str, body: IdentifiantsIn, db: AsyncSession = Depends(get_db), _r=admin):
        _connue(methode)
        if methode not in VARIABLES:
            raise HTTPException(422, "Cette méthode n'utilise pas d'identifiants OAuth.")
        if source() != "base":
            raise HTTPException(409, f"Source « variables d'environnement » ({VARIABLE_SOURCE}=false) : les identifiants se "
                                     "modifient dans les variables Railway / serveur, pas ici.")
        ok, raison = chiffrement_operationnel()
        if not ok:
            raise HTTPException(503, f"Enregistrement refusé : {raison}")
        await rafraichir(db, ttl=0)
        connus = {c: sec for c, _, sec, _ in METHODES[methode]["champs"]}
        inconnus = set(body.valeurs) - set(connus)
        if inconnus:
            raise HTTPException(422, f"Champ inconnu : {', '.join(sorted(inconnus))}.")
        try:
            actuelles = _en_base(methode)
        except ChiffrementIndisponible as e:
            raise HTTPException(503, str(e)) from None
        # Champ vide = inchangé (un secret enregistré n'est jamais renvoyé, donc jamais ressaisi par erreur).
        fusion = {**actuelles, **{c: v.strip() for c, v in body.valeurs.items() if isinstance(v, str) and v.strip()}}
        erreurs = _valider(methode, fusion)
        if erreurs:
            raise HTTPException(422, " ".join(erreurs))
        f = _fernet()
        l = await _ligne_db(db, methode)
        l.champs_publics = json.dumps({c: v for c, v in fusion.items() if not connus[c]})
        l.secrets_chiffres = json.dumps({c: f.encrypt(v.encode()).decode() for c, v in fusion.items() if connus[c]})
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        log.info("SSO : identifiants %s enregistrés (secrets chiffrés) par %s.", methode, _uid())
        return await _vue(db)

    @api.delete("/admin/sso/{methode}/identifiants")
    async def sso_effacer(methode: str, db: AsyncSession = Depends(get_db), _r=admin):
        _connue(methode)
        if source() != "base":
            raise HTTPException(409, "Source « variables d'environnement » : rien n'est enregistré en base.")
        await rafraichir(db, ttl=0)
        for a in APPLICATIONS:
            if active(methode, a):
                # Effacer rend la méthode non opérationnelle : même garde-fou que la désactivation.
                restantes = [m for m in METHODES if m != methode and operationnel(m, a)]
                if not restantes:
                    raise HTTPException(409, f"Impossible : {APPLICATIONS[a]} n'aurait plus aucune méthode de connexion opérationnelle.")
        l = await _ligne_db(db, methode)
        l.champs_publics, l.secrets_chiffres = None, None
        l.maj_ts, l.maj_par = int(time.time()), _uid() or ""
        await db.commit()
        return await _vue(db)
