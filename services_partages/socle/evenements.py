"""Événements métier internes au processus (publication / abonnement), sans dépendance entre modules.

Un module publie un fait (« une commande a changé de statut ») ; les modules intéressés s'y abonnent.
Le module qui publie n'a pas à connaître les abonnés : c'est ce qui évite d'ajouter des lectures de
l'espace global `g` (garde-fou d'architecture, ADR-001).

    from services_partages.socle import evenements
    evenements.abonner("commande.statut", ma_fonction)          # async def ma_fonction(**donnees)
    await evenements.publier("commande.statut", db=db, commande=row, ancien="pending")

`publier` renvoie la liste des résultats des abonnés (utile pour agréger, ex. ventes d'un vendeur).
Une erreur dans un abonné est remontée à l'appelant : c'est lui qui décide (pas d'échec silencieux).
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable

_ABONNES: dict[str, list[Callable[..., Awaitable[Any]]]] = {}


def abonner(nom: str, fonction: Callable[..., Awaitable[Any]]) -> None:
    """Abonne une coroutine à un événement. Idempotent : un même abonné n'est inscrit qu'une fois."""
    liste = _ABONNES.setdefault(nom, [])
    if fonction not in liste:
        liste.append(fonction)


async def publier(nom: str, **donnees) -> list:
    return [await f(**donnees) for f in list(_ABONNES.get(nom, ()))]


def abonnes(nom: str) -> int:
    return len(_ABONNES.get(nom, ()))
