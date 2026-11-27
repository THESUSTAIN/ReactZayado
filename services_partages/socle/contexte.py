"""Contexte de la requête en cours : identifiant de travail et rôle.

Rempli par le middleware d'authentification (server.py, _AuthMiddleware) depuis le JWT.
En espace Pro, l'identifiant de travail est celui de l'organisation : c'est la frontière du
tenant. Un ContextVar par requête (sûr entre coroutines, contrairement à une variable globale).
"""
import contextvars

DEMO_USER_ID = "demo-user"

current_uid: "contextvars.ContextVar[str]" = contextvars.ContextVar("current_uid", default=DEMO_USER_ID)
current_role: "contextvars.ContextVar[str]" = contextvars.ContextVar("current_role", default="client")


def uid_courant() -> str:
    """Identifiant de travail de la requête en cours (utilisateur, ou organisation en espace Pro ;
    DEMO_USER_ID si non connecté)."""
    return current_uid.get()


def role_courant() -> str:
    """Rôle du token JWT de la requête en cours — "client" par défaut
    (anciens tokens émis avant l'ajout du rôle, ou mode démo)."""
    return current_role.get()
