"""Client IA Mammouth AI (API compatible OpenAI).

Remplace emergentintegrations pour tout le texte (Copilote, Radar, SWOT,
Agent Business…). Même interface que l'ancien client, pour ne rien changer
aux appels existants :

    client = MammouthChat(cle, systeme)
    texte = await client.send_message(UserMessage(text="..."))
    async for ev in client.stream_message(UserMessage(text="...")):
        TextDelta(content) … puis StreamDone()

Variables d'environnement :
    MAMMOTH_API_KEY  (ou MAMMOUTH_API_KEY)  — obligatoire
    MAMMOTH_BASE_URL  défaut https://api.mammouth.ai/v1
    MAMMOTH_MODEL     défaut claude-sonnet-4-5
"""
import json
import logging
import os
import time
import uuid
from dataclasses import dataclass

import httpx

MAMMOTH_BASE_URL = os.environ.get("MAMMOTH_BASE_URL", "https://api.mammouth.ai/v1").rstrip("/")
MAMMOTH_MODEL = os.environ.get("MAMMOTH_MODEL", "claude-sonnet-4-5")


def cle_mammouth() -> str:
    return os.environ.get("MAMMOTH_API_KEY") or os.environ.get("MAMMOUTH_API_KEY") or ""


@dataclass
class UserMessage:
    text: str


@dataclass
class TextDelta:
    content: str


@dataclass
class StreamDone:
    pass


class MammouthErreur(RuntimeError):
    pass


# ─── État réel de l'IA (audit du 10/12/2026, GÉN-19) ─────────────────────────
# Avant : le diagnostic ne regardait que la PRÉSENCE de la clé. Une clé révoquée, un crédit épuisé ou un
# modèle retiré laissaient « IA OK » alors que chaque réponse partait en repli local. On garde ici le
# résultat du dernier vrai appel (jamais la clé ni le contenu des messages).
ETAT_IA = {"dernier_succes": 0.0, "derniere_erreur": 0.0, "statut_http": None, "cause": "", "fournisseur": ""}

_CAUSES = {
    401: "Clé refusée : MAMMOTH_API_KEY invalide, expirée ou révoquée.",
    402: "Crédit épuisé chez le fournisseur d'IA : recharger le compte Mammouth.",
    403: "Accès refusé par le fournisseur d'IA (clé sans droit sur ce modèle, ou compte suspendu).",
    404: "Modèle ou adresse introuvable : vérifier MAMMOTH_MODEL et MAMMOTH_BASE_URL.",
    429: "Limite d'utilisation atteinte chez le fournisseur d'IA (quota ou trop de requêtes).",
}


def cause_lisible(statut) -> str:
    if statut in _CAUSES:
        return _CAUSES[statut]
    if isinstance(statut, int) and statut >= 500:
        return f"Le fournisseur d'IA est en panne (erreur {statut}). Réessayer plus tard."
    if statut == "reseau":
        return "Fournisseur d'IA injoignable (réseau, délai dépassé ou adresse MAMMOTH_BASE_URL erronée)."
    if statut == "emergent":
        return "Le fournisseur d'IA de repli (EMERGENT_LLM_KEY) a échoué."
    if statut == "sans_cle":
        return "Aucune clé d'IA configurée (MAMMOTH_API_KEY ou EMERGENT_LLM_KEY)."
    return f"Réponse inattendue du fournisseur d'IA ({statut})."


def noter_succes(fournisseur: str = "mammouth") -> None:
    ETAT_IA.update(dernier_succes=time.time(), fournisseur=fournisseur)


def noter_erreur(statut, fournisseur: str = "mammouth") -> None:
    ETAT_IA.update(derniere_erreur=time.time(), statut_http=statut, cause=cause_lisible(statut), fournisseur=fournisseur)
    logging.getLogger("kairos.ia").error("IA INDISPONIBLE (%s) : %s", fournisseur, ETAT_IA["cause"])


def ia_en_panne() -> bool:
    """Vrai si le dernier vrai appel à l'IA a échoué (et qu'aucun succès n'est venu depuis)."""
    return ETAT_IA["derniere_erreur"] > ETAT_IA["dernier_succes"]


class MammouthChat:
    def __init__(self, api_key: str, system_message: str = "", model: str = "", max_tokens: int = 4096):
        self.api_key = api_key
        self.system_message = system_message or ""
        self.model = model or MAMMOTH_MODEL
        self.max_tokens = max_tokens

    def _corps(self, message, stream: bool) -> dict:
        texte = message.text if hasattr(message, "text") else str(message)
        messages = []
        if self.system_message:
            messages.append({"role": "system", "content": self.system_message})
        messages.append({"role": "user", "content": texte})
        return {"model": self.model, "messages": messages, "max_tokens": self.max_tokens, "stream": stream}

    def _entetes(self) -> dict:
        return {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}

    async def send_message(self, message) -> str:
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as http:
                r = await http.post(f"{MAMMOTH_BASE_URL}/chat/completions", headers=self._entetes(),
                                    json=self._corps(message, stream=False))
        except httpx.HTTPError as e:
            noter_erreur("reseau")
            raise MammouthErreur(f"Mammouth AI injoignable : {type(e).__name__}") from e
        if r.status_code != 200:
            noter_erreur(r.status_code)
            raise MammouthErreur(f"Mammouth AI a répondu {r.status_code} : {r.text[:200]}")
        noter_succes()
        data = r.json()
        return (data.get("choices") or [{}])[0].get("message", {}).get("content", "") or ""

    async def stream_message(self, message):
        try:
            async for ev in self._flux(message):
                yield ev
        except httpx.HTTPError as e:
            noter_erreur("reseau")
            raise MammouthErreur(f"Mammouth AI injoignable : {type(e).__name__}") from e

    async def _flux(self, message):
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=10.0)) as http:
            async with http.stream("POST", f"{MAMMOTH_BASE_URL}/chat/completions", headers=self._entetes(),
                                   json=self._corps(message, stream=True)) as r:
                if r.status_code != 200:
                    corps = (await r.aread())[:200]
                    noter_erreur(r.status_code)
                    raise MammouthErreur(f"Mammouth AI a répondu {r.status_code} : {corps!r}")
                noter_succes()
                async for ligne in r.aiter_lines():
                    if not ligne.startswith("data: "):
                        continue
                    donnees = ligne[6:].strip()
                    if donnees == "[DONE]":
                        break
                    try:
                        morceau = json.loads(donnees)
                    except json.JSONDecodeError:
                        continue
                    contenu = (morceau.get("choices") or [{}])[0].get("delta", {}).get("content")
                    if contenu:
                        yield TextDelta(contenu)
        yield StreamDone()


# ─── Repli IA via la clé universelle Emergent (emergentintegrations) ────────
# Utilisé quand MAMMOTH_API_KEY est absente mais EMERGENT_LLM_KEY présente.
# Additif : en production avec Mammouth configuré, rien ne change.
EMERGENT_LLM_PROVIDER = os.environ.get("EMERGENT_LLM_PROVIDER", "anthropic")
EMERGENT_LLM_MODEL = os.environ.get("EMERGENT_LLM_MODEL", "claude-sonnet-5-5")


def cle_emergent() -> str:
    return os.environ.get("EMERGENT_LLM_KEY", "")


class EmergentChat:
    """Même interface que MammouthChat, propulsé par la clé universelle Emergent
    (emergentintegrations : OpenAI / Anthropic / Gemini). Permet au Copilote, au
    Radar, à l'Agent Business, etc. de réellement assister sans clé Mammouth."""

    def __init__(self, api_key: str = "", system_message: str = "", session_id: str = "",
                 model: str = "", max_tokens: int = 4096):
        self.api_key = api_key or cle_emergent()
        self.system_message = system_message or ""
        self.session_id = session_id or f"zayado-{uuid.uuid4().hex}"
        self.provider = EMERGENT_LLM_PROVIDER
        self.model = model or EMERGENT_LLM_MODEL
        self.max_tokens = max_tokens

    def _chat(self):
        from emergentintegrations.llm.chat import LlmChat
        return LlmChat(
            api_key=self.api_key,
            session_id=self.session_id,
            system_message=self.system_message,
        ).with_model(self.provider, self.model)

    async def send_message(self, message) -> str:
        from emergentintegrations.llm.chat import UserMessage as EUser
        texte = message.text if hasattr(message, "text") else str(message)
        try:
            rep = (await self._chat().send_message(EUser(text=texte))) or ""
            noter_succes("emergent")
            return rep
        except Exception as e:  # noqa: BLE001
            noter_erreur("emergent", "emergent")
            raise MammouthErreur(f"Emergent LLM a échoué : {e}") from e

    async def stream_message(self, message):
        from emergentintegrations.llm.chat import (
            UserMessage as EUser, TextDelta as ETD, StreamDone as ESD,
        )
        texte = message.text if hasattr(message, "text") else str(message)
        try:
            async for ev in self._chat().stream_message(EUser(text=texte)):
                if isinstance(ev, ETD):
                    yield TextDelta(ev.content)
                elif isinstance(ev, ESD):
                    break
        except Exception as e:  # noqa: BLE001
            noter_erreur("emergent", "emergent")
            raise MammouthErreur(f"Emergent LLM (stream) a échoué : {e}") from e
        noter_succes("emergent")
        yield StreamDone()
