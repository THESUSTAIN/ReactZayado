"""Bac à sable du développement local : aucun message ne part vers de vrais destinataires.

La base locale peut être une copie des données réelles : sans ce garde-fou, une clé Brevo, Telegram ou VAPID
présente en local écrirait aux vrais clients. Actif seulement si ENV vaut dev / development / local ET que
ENVOIS_REELS n'est pas « 1 ». En production (ENV=production ou absent), installer() ne fait rien.

Intercepte, pour httpx (synchrone et asynchrone) et requests :
  - les e-mails transactionnels (Brevo /v3/smtp/email, relais e-mail Emergent) → remis au SMTP de capture
    (SMTP_CAPTURE_HOTE / SMTP_CAPTURE_PORT, Mailpit en Docker) ou seulement journalisés ;
  - les autres écritures Brevo (contacts, listes, campagnes), Telegram et notifications push → réponse simulée.
Les lectures (GET) vers Brevo passent normalement ; les autres fournisseurs (IA, Mollie en mode test…) ne sont pas touchés.
"""
import json
import logging
import os
import smtplib
import uuid
from email.message import EmailMessage
from urllib.parse import urlsplit

log = logging.getLogger("zayado.bac_a_sable")

ECRITURES = {"POST", "PUT", "PATCH", "DELETE"}
HOTES_PUSH = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", "notify.windows.com")
_installe = False


def actif() -> bool:
    return (os.environ.get("ENV", "").strip().lower() in ("dev", "development", "local")
            and os.environ.get("ENVOIS_REELS", "").strip() != "1")


def _decoder(contenu: bytes) -> dict:
    try:
        return json.loads(contenu or b"{}")
    except (ValueError, TypeError):
        return {}


def _adresses(valeur) -> list:
    sortie = []
    for v in valeur or []:
        adresse = v.get("email") if isinstance(v, dict) else v
        if adresse:
            sortie.append(str(adresse))
    return sortie


def message_depuis(hote: str, chemin: str, corps: dict):
    """Normalise un appel d'envoi d'e-mail (Brevo ou relais Emergent) ; None si ce n'est pas un e-mail."""
    if hote == "api.brevo.com" and chemin.rstrip("/").endswith("/smtp/email"):
        exp = corps.get("sender") or {}
        return {"de": exp.get("email") or "noreply@zayado.net", "nom": exp.get("name") or "",
                "a": _adresses(corps.get("to")), "cc": _adresses(corps.get("cc")), "cci": _adresses(corps.get("bcc")),
                "sujet": corps.get("subject") or "", "html": corps.get("htmlContent") or "",
                "texte": corps.get("textContent") or ""}
    if hote.endswith("emergentagent.com") and chemin.rstrip("/").endswith("/email/send"):
        return {"de": "noreply@zayado.net", "nom": corps.get("from_name") or "", "a": _adresses(corps.get("to")),
                "cc": [], "cci": [], "sujet": corps.get("subject") or "", "html": corps.get("html") or "", "texte": ""}
    return None


def remettre(message: dict) -> None:
    """Dépose l'e-mail dans la boîte de capture (Mailpit) ; sans SMTP de capture, le journalise seulement."""
    hote = os.environ.get("SMTP_CAPTURE_HOTE", "").strip()
    if not hote:
        log.info("[bac à sable] e-mail non envoyé : « %s » → %s", message["sujet"], ", ".join(message["a"]))
        return
    m = EmailMessage()
    m["From"] = f'{message["nom"]} <{message["de"]}>' if message["nom"] else message["de"]
    m["To"] = ", ".join(message["a"]) or "inconnu@exemple.invalid"
    if message["cc"]:
        m["Cc"] = ", ".join(message["cc"])
    m["Subject"] = message["sujet"]
    m.set_content(message["texte"] or "(version HTML)")
    if message["html"]:
        m.add_alternative(message["html"], subtype="html")
    with smtplib.SMTP(hote, int(os.environ.get("SMTP_CAPTURE_PORT", "1025")), timeout=10) as s:
        s.send_message(m, to_addrs=(message["a"] + message["cc"] + message["cci"]) or ["inconnu@exemple.invalid"])


def reponse_simulee(methode: str, url: str, contenu: bytes):
    """(statut, corps JSON, e-mail éventuel) si l'appel doit être intercepté, sinon None."""
    parties = urlsplit(url)
    hote, chemin = (parties.hostname or "").lower(), parties.path
    corps = _decoder(contenu)
    message = message_depuis(hote, chemin, corps) if methode in ECRITURES else None
    if message is not None:
        return 201, {"messageId": f"<bac-a-sable-{uuid.uuid4().hex}@zayado.local>", "id": "bac-a-sable"}, message
    if hote == "api.brevo.com" and methode in ECRITURES:
        log.info("[bac à sable] écriture Brevo simulée : %s %s", methode, chemin)
        return 201, {"id": 0}, None
    if hote == "api.telegram.org":
        log.info("[bac à sable] appel Telegram simulé : %s", chemin.rsplit("/", 1)[-1])
        return 200, {"ok": True, "result": [] if chemin.endswith("/getUpdates") else {}}, None
    if methode in ECRITURES and any(hote == h or hote.endswith("." + h) for h in HOTES_PUSH):
        log.info("[bac à sable] notification push simulée vers %s", hote)
        return 201, {}, None
    return None


def installer() -> bool:
    """Branche l'interception (une seule fois). Renvoie True si le bac à sable est actif."""
    global _installe
    if _installe or not actif():
        return _installe
    import asyncio

    import httpx
    import requests

    def _httpx_reponse(requete, statut, corps):
        return httpx.Response(statut, json=corps, request=requete)

    envoi_async, envoi_sync, envoi_requests = httpx.AsyncClient.send, httpx.Client.send, requests.Session.send

    async def send_async(self, request, *args, **kwargs):
        if request.method in ECRITURES:
            await request.aread()
        r = reponse_simulee(request.method, str(request.url), request.content if request.method in ECRITURES else b"")
        if r is None:
            return await envoi_async(self, request, *args, **kwargs)
        if r[2] is not None:
            await asyncio.to_thread(remettre, r[2])
        return _httpx_reponse(request, r[0], r[1])

    def send_sync(self, request, *args, **kwargs):
        if request.method in ECRITURES:
            request.read()
        r = reponse_simulee(request.method, str(request.url), request.content if request.method in ECRITURES else b"")
        if r is None:
            return envoi_sync(self, request, *args, **kwargs)
        if r[2] is not None:
            remettre(r[2])
        return _httpx_reponse(request, r[0], r[1])

    def send_requests(self, request, **kwargs):
        corps = request.body.encode() if isinstance(request.body, str) else (request.body or b"")
        r = reponse_simulee((request.method or "GET").upper(), request.url, corps if isinstance(corps, bytes) else b"")
        if r is None:
            return envoi_requests(self, request, **kwargs)
        if r[2] is not None:
            remettre(r[2])
        rep = requests.models.Response()
        rep.status_code, rep._content, rep.url, rep.request = r[0], json.dumps(r[1]).encode(), request.url, request
        rep.headers["Content-Type"] = "application/json"
        return rep

    httpx.AsyncClient.send, httpx.Client.send, requests.Session.send = send_async, send_sync, send_requests
    _installe = True
    log.warning("Bac à sable actif (ENV=%s) : e-mails capturés%s, Brevo/Telegram/push simulés. ENVOIS_REELS=1 pour désactiver.",
                os.environ.get("ENV"), f" dans {os.environ['SMTP_CAPTURE_HOTE']}" if os.environ.get("SMTP_CAPTURE_HOTE") else "")
    return True
