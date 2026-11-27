"""Contrat commun des fournisseurs de paiement (Mollie, Stripe).

Les modules métier (commerce, tunnel Zayado, rendez-vous reprise) ne parlent qu'à ce contrat : ils ne
connaissent ni les URL, ni les clés, ni le format des fournisseurs. Les statuts sont normalisés :
paid, authorized, pending, failed, canceled, expired.
"""
import re
from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Optional

STATUTS = ("paid", "authorized", "pending", "failed", "canceled", "expired")


@dataclass
class PaiementCree:
    id: str
    checkout_url: Optional[str] = None
    statut: str = "pending"


@dataclass
class PaiementLu:
    id: str
    statut: str
    montant: Optional[str] = None          # « 27.00 »
    devise: Optional[str] = None           # « EUR »
    metadata: dict = field(default_factory=dict)
    abonnement_id: Optional[str] = None    # paiement créé par un abonnement (renouvellement)
    client_id: Optional[str] = None
    recurrent: bool = False                # renouvellement d'abonnement (et non 1er paiement)


_CLE = re.compile(r"\b(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9*]+|\bwhsec_[A-Za-z0-9*]+|\b(?:test|live|access)_[A-Za-z0-9]{8,}")


def masquer(texte: str) -> str:
    """Retire toute clé (même partiellement masquée par le fournisseur) d'un message d'erreur ou de journal."""
    return _CLE.sub("[clé masquée]", texte or "")


def centimes(montant: str) -> int:
    return int((Decimal(str(montant).replace(",", ".")) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def euros(cents) -> Optional[str]:
    if cents is None:
        return None
    return f"{Decimal(int(cents)) / 100:.2f}"


class Prestataire:
    """Interface commune. Chaque méthode lève HTTPException (503 non configuré, 502 refus du fournisseur)."""

    nom = ""
    libelle = ""
    champs: tuple = ()          # champs d'identifiants, dans l'ordre d'affichage
    requis: tuple = ()          # champs obligatoires pour une configuration complète

    def __init__(self, gestionnaire):
        self._g = gestionnaire

    def configure(self) -> bool:
        return self._g.identifiants.disponibles(self.nom)

    async def creer_client(self, nom: str, email: str, metadata: Optional[dict] = None) -> str:
        raise NotImplementedError

    async def creer_paiement(self, *, montant: str, description: str, retour_url: str, metadata: dict,
                             devise: str = "EUR", client_id: Optional[str] = None, premier: bool = False,
                             carte: bool = False, cle_idempotence: Optional[str] = None) -> PaiementCree:
        raise NotImplementedError

    async def lire_paiement(self, paiement_id: str) -> Optional[PaiementLu]:
        raise NotImplementedError

    async def creer_abonnement(self, *, client_id: str, montant: str, intervalle: str, debut: date,
                               description: str, metadata: dict) -> str:
        raise NotImplementedError

    async def annuler_abonnement(self, client_id: str, abonnement_id: str) -> None:
        raise NotImplementedError

    async def debiter_moyen_enregistre(self, *, client_id: str, montant: str, description: str, metadata: dict,
                                       retour_url: str, cle_idempotence: Optional[str] = None) -> PaiementCree:
        """Paiement en un clic avec le moyen enregistré au 1er paiement ; sinon page de paiement classique."""
        raise NotImplementedError

    async def tester(self, identifiants=None) -> dict:
        """{"ok": bool, "message": str, "mode": "test" | "production"} — n'expose jamais les clés."""
        raise NotImplementedError
