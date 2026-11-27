"""PaymentProviderManager — choix centralisé du fournisseur de paiement.

  • un seul fournisseur actif pour les NOUVEAUX paiements de Zayado (abonnements, produits et services,
    tunnel Zayado, rendez-vous reprise) ; Mollie par défaut tant que l'administration n'a rien choisi ;
  • une transaction garde le fournisseur qui l'a créée (colonne `prestataire`) : un paiement en attente,
    un abonnement en cours ou un webhook tardif sont toujours traités par CE fournisseur, même après un
    changement de fournisseur actif ;
  • le choix est enregistré côté serveur (table paiements_selection, une seule ligne : deux fournisseurs
    actifs en même temps sont impossibles), relu à chaque création de paiement ;
  • les tunnels des créateurs gardent le compte qu'ils ont connecté (Mollie Connect) : hors de ce choix.
"""
import logging
import os
import time
from typing import Awaitable, Callable, Optional

from .contrat import Prestataire
from .identifiants import PaymentCredentialsManager
from .mollie import MollieProvider
from .stripe import StripeProvider

log = logging.getLogger("zayado.paiements")

DEFAUT = "mollie"
# Colonne de commerce_orders qui porte l'identifiant du paiement chez chaque fournisseur
# (mollie_payment_id existait déjà : il est conservé tel quel pour les commandes Mollie).
COLONNE_ID = {"mollie": "mollie_payment_id", "stripe": "paiement_externe_id"}


class PaymentProviderManager:
    def __init__(self):
        self.identifiants = PaymentCredentialsManager()
        self._prestataires: dict[str, Prestataire] = {"mollie": MollieProvider(self), "stripe": StripeProvider(self)}
        self._actif: Optional[str] = None
        self._selection: dict = {}
        self._tests: dict = {}
        self._meta: dict = {}
        self._charge_ts = 0.0
        self._chargeur: Optional[Callable[..., Awaitable[dict]]] = None

    # ── Chargement de la configuration enregistrée (branché par paiements_ext) ──
    def brancher(self, chargeur: Callable[..., Awaitable[dict]]) -> None:
        self._chargeur = chargeur

    def appliquer(self, donnees: dict) -> None:
        actif = (donnees or {}).get("actif")
        self._actif = actif if actif in self._prestataires else None
        self._selection = dict((donnees or {}).get("selection") or {})
        cfg = (donnees or {}).get("config") or {}
        self.identifiants.charger_base({p: {"chiffre": c.get("chiffre"), "mode": c.get("mode")} for p, c in cfg.items()})
        self._tests = {p: dict(c.get("test") or {}) for p, c in cfg.items()}
        self._meta = {p: {"maj_ts": c.get("maj_ts"), "maj_par": c.get("maj_par")} for p, c in cfg.items()}
        self._charge_ts = time.monotonic()

    async def rafraichir(self, db=None, ttl: float = 10.0) -> None:
        if self._chargeur is None or (ttl and time.monotonic() - self._charge_ts < ttl):
            return
        try:
            self.appliquer(await self._chargeur(db))
        except Exception as e:  # noqa: BLE001 — base momentanément indisponible : on garde la dernière lecture
            log.warning("Configuration des paiements non relue (%s) : dernière configuration conservée.", type(e).__name__)

    # ── Fournisseurs ──
    @property
    def noms(self) -> tuple:
        return tuple(self._prestataires)

    def actif(self) -> str:
        return self._actif or DEFAUT

    def selection(self) -> dict:
        return {"prestataire": self.actif(), **{k: v for k, v in self._selection.items() if k != "prestataire"}}

    def pour(self, nom: Optional[str]) -> Prestataire:
        p = self._prestataires.get(nom or DEFAUT)
        if p is None:
            raise KeyError(f"Fournisseur de paiement inconnu : {nom}")
        return p

    async def pour_nouveau(self, db=None) -> Prestataire:
        """Fournisseur des nouveaux paiements : la sélection est relue en base à chaque appel."""
        await self.rafraichir(db, ttl=0)
        return self.pour(self.actif())

    def simulation(self) -> bool:
        """Développement local sans aucune clé pour le fournisseur actif : paiement simulé (jamais en production)."""
        return not self.pour(self.actif()).configure() and os.environ.get("ENV", "").lower() == "local"

    # ── Transactions ──
    @staticmethod
    def prestataire_de(row) -> str:
        return getattr(row, "prestataire", None) or DEFAUT

    def enregistrer(self, row, nom: str, paiement_id: str) -> None:
        row.prestataire = nom
        setattr(row, COLONNE_ID[nom], paiement_id)

    def id_paiement(self, row) -> Optional[str]:
        return getattr(row, COLONNE_ID[self.prestataire_de(row)], None)

    @staticmethod
    def colonne_id(modele, nom: str):
        return getattr(modele, COLONNE_ID[nom])

    # ── Activation ──
    def test(self, nom: str) -> dict:
        return dict(self._tests.get(nom) or {})

    def meta(self, nom: str) -> dict:
        return dict(self._meta.get(nom) or {})

    def raisons_refus(self, nom: str) -> list:
        """Pourquoi ce fournisseur ne peut pas devenir le fournisseur actif ([] : il le peut)."""
        if nom not in self._prestataires:
            return ["Fournisseur inconnu."]
        etat = self.identifiants.etat(nom)
        r = []
        if etat["erreur"]:
            r.append(etat["erreur"])
        elif not etat["complet"]:
            manquants = [c["libelle"] for c in etat["champs"] if c["requis"] and not c["configure"]]
            r.append("Configuration incomplète : " + ", ".join(manquants) + ".")
        r += etat["erreurs_format"]
        t = self.test(nom)
        if etat["complet"] and not r:
            if not t.get("ok"):
                r.append("Testez la connexion avec succès avant d'activer.")
            elif t.get("empreinte") != etat["empreinte"]:
                r.append("Les clés ont changé depuis le dernier test : testez à nouveau la connexion.")
        return r

    def etat_resume(self) -> dict:
        nom = self.actif()
        return {"prestataire": nom, "libelle": self.pour(nom).libelle, "source": self.identifiants.source(),
                "configure": self.pour(nom).configure()}
