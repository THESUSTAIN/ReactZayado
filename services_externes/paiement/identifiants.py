"""PaymentCredentialsManager — SEUL endroit qui lit les clés des fournisseurs de paiement.

Source des clés, fixée par la variable d'environnement USER_BD_PAIEMENT_KEYS (jamais par le frontend) :
  • absente ou « false » → « railway » : MOLLIE_API_KEY, STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY,
    STRIPE_WEBHOOK_SECRET (+ MOLLIE_PROFILE_ID / MOLLIE_TESTMODE pour un jeton d'organisation Mollie) ;
  • « true » → « base » : clés saisies dans Admin › Paramètres › Configuration des paiements, chiffrées
    avec FERNET_KEY (table paiements_config), déchiffrées en mémoire au moment de l'appel au fournisseur.

Aucun repli d'une source vers l'autre : si la source choisie est incomplète ou illisible, le paiement est
refusé (503) et l'administration l'affiche. Aucun module ne lit ces variables ni cette table directement.
"""
import os
from dataclasses import dataclass, field

from . import chiffrement

VARIABLE_SOURCE = "USER_BD_PAIEMENT_KEYS"

CHAMPS = {
    "mollie": ("api_key", "profile_id"),
    "stripe": ("secret_key", "publishable_key", "webhook_secret"),
}
REQUIS = {
    "mollie": ("api_key",),
    "stripe": ("secret_key", "publishable_key", "webhook_secret"),
}
VARIABLES = {
    "mollie": {"api_key": "MOLLIE_API_KEY", "profile_id": "MOLLIE_PROFILE_ID"},
    "stripe": {"secret_key": "STRIPE_SECRET_KEY", "publishable_key": "STRIPE_PUBLISHABLE_KEY",
               "webhook_secret": "STRIPE_WEBHOOK_SECRET"},
}
LIBELLES = {
    "api_key": "Clé API", "profile_id": "Identifiant de profil (jeton d'organisation uniquement)",
    "secret_key": "Secret Key", "publishable_key": "Publishable Key", "webhook_secret": "Webhook Signing Secret",
}


@dataclass(frozen=True)
class Identifiants:
    prestataire: str
    source: str
    mode: str                                   # « test » ou « production » (déduit des clés)
    _valeurs: dict = field(repr=False, default_factory=dict)

    def get(self, champ: str) -> str:
        return self._valeurs.get(champ, "") or ""

    def complet(self) -> bool:
        return all(self.get(c) for c in REQUIS[self.prestataire])

    def empreinte(self) -> str:
        # Ne dépend que des clés (pas de la source) : mêmes clés sur Railway et en base → même empreinte.
        return chiffrement.empreinte(self.prestataire, *(self.get(c) for c in REQUIS[self.prestataire]))


def mode_des_cles(prestataire: str, valeurs: dict, mode_declare: str = "") -> str:
    if prestataire == "mollie":
        cle = valeurs.get("api_key", "")
        if cle.startswith("live_"):
            return "production"
        if cle.startswith("test_"):
            return "test"
        return mode_declare or ("test" if os.environ.get("MOLLIE_TESTMODE") == "1" else "production")
    cle = valeurs.get("secret_key", "")
    return "production" if "_live_" in cle else "test"


def erreurs_format(prestataire: str, valeurs: dict, mode_declare: str = "") -> list:
    """Contrôles sans appel réseau : préfixes attendus et cohérence test / production."""
    e = []
    if prestataire == "mollie":
        cle = valeurs.get("api_key", "")
        if cle and not cle.startswith(("test_", "live_", "access_")):
            e.append("La clé API Mollie doit commencer par test_, live_ ou access_.")
        if cle.startswith("access_") and not valeurs.get("profile_id"):
            e.append("Un jeton d'organisation Mollie (access_) exige l'identifiant de profil.")
    else:
        sk, pk, wh = valeurs.get("secret_key", ""), valeurs.get("publishable_key", ""), valeurs.get("webhook_secret", "")
        if sk and not sk.startswith(("sk_test_", "sk_live_", "rk_test_", "rk_live_")):
            e.append("La Secret Key Stripe doit commencer par sk_test_, sk_live_ (ou rk_ pour une clé restreinte).")
        if pk and not pk.startswith(("pk_test_", "pk_live_")):
            e.append("La Publishable Key Stripe doit commencer par pk_test_ ou pk_live_.")
        if wh and not wh.startswith("whsec_"):
            e.append("Le Webhook Signing Secret Stripe doit commencer par whsec_.")
        if sk and pk and (("_live_" in sk) != ("_live_" in pk)):
            e.append("Secret Key et Publishable Key ne sont pas du même mode (test / production).")
    if mode_declare and valeurs and any(valeurs.get(c) for c in REQUIS[prestataire]):
        deduit = mode_des_cles(prestataire, valeurs, mode_declare)
        if deduit != mode_declare:
            e.append(f"Les clés saisies sont des clés de {deduit}, pas de {mode_declare}.")
    return e


class PaymentCredentialsManager:
    def __init__(self):
        # Copie en mémoire des lignes paiements_config : valeurs CHIFFRÉES uniquement (jamais en clair).
        self._base: dict = {}

    # ── Source ──
    @staticmethod
    def source() -> str:
        v = (os.environ.get("USER_BD_PAIEMENT_KEYS") or "").strip().lower()
        return "base" if v in ("true", "1", "oui", "yes") else "railway"

    def charger_base(self, lignes: dict) -> None:
        """lignes : {prestataire: {"chiffre": {champ: jeton}, "mode": str}} (fourni par paiements_ext)."""
        self._base = {p: {"chiffre": dict((l or {}).get("chiffre") or {}), "mode": (l or {}).get("mode") or ""}
                      for p, l in (lignes or {}).items()}

    def chiffre_en_base(self, prestataire: str) -> dict:
        return dict((self._base.get(prestataire) or {}).get("chiffre") or {})

    # ── Lecture ──
    def _railway(self, prestataire: str) -> Identifiants:
        # Lectures littérales (une par variable) : l'inventaire de référence les retrouve.
        lues = ({"api_key": os.environ.get("MOLLIE_API_KEY"), "profile_id": os.environ.get("MOLLIE_PROFILE_ID")}
                if prestataire == "mollie" else
                {"secret_key": os.environ.get("STRIPE_SECRET_KEY"), "publishable_key": os.environ.get("STRIPE_PUBLISHABLE_KEY"),
                 "webhook_secret": os.environ.get("STRIPE_WEBHOOK_SECRET")})
        valeurs = {c: (v or "").strip() for c, v in lues.items()}
        return Identifiants(prestataire, "railway", mode_des_cles(prestataire, valeurs), valeurs)

    def _en_base(self, prestataire: str) -> Identifiants:
        ligne = self._base.get(prestataire) or {}
        valeurs = {c: chiffrement.dechiffrer(j) for c, j in (ligne.get("chiffre") or {}).items() if j}
        return Identifiants(prestataire, "base", mode_des_cles(prestataire, valeurs, ligne.get("mode") or ""), valeurs)

    def identifiants(self, prestataire: str, source: str | None = None) -> Identifiants:
        """Identifiants déchiffrés, à passer directement au client du fournisseur. Lève ChiffrementIndisponible."""
        if prestataire not in CHAMPS:
            raise KeyError(prestataire)
        return self._en_base(prestataire) if (source or self.source()) == "base" else self._railway(prestataire)

    def disponibles(self, prestataire: str) -> bool:
        try:
            return self.identifiants(prestataire).complet()
        except chiffrement.ChiffrementIndisponible:
            return False

    def valeur(self, prestataire: str, champ: str) -> str:
        """Pour les rares appels hors contrat (ex. paiements des tunnels créateurs) : "" si indisponible."""
        try:
            return self.identifiants(prestataire).get(champ)
        except chiffrement.ChiffrementIndisponible:
            return ""

    # ── État affichable (jamais de valeur) ──
    def etat(self, prestataire: str) -> dict:
        src = self.source()
        erreur = ""
        try:
            ident = self.identifiants(prestataire)
        except chiffrement.ChiffrementIndisponible as e:
            ident, erreur = None, str(e)
        champs = [{"id": c, "libelle": LIBELLES[c], "requis": c in REQUIS[prestataire],
                   "configure": bool(ident and ident.get(c)),
                   **({"variable": VARIABLES[prestataire][c]} if src == "railway" else {})}
                  for c in CHAMPS[prestataire]]
        empreintes = {"railway": self._railway(prestataire).empreinte() or None}
        try:
            empreintes["base"] = self._en_base(prestataire).empreinte() or None
        except chiffrement.ChiffrementIndisponible:
            empreintes["base"] = None
        return {"source": src, "champs": champs, "complet": bool(ident and ident.complet()),
                "configure": bool(ident and any(ident.get(c) for c in REQUIS[prestataire])),
                "mode": ident.mode if ident and ident.complet() else None,
                "empreinte": ident.empreinte() if ident and ident.complet() else None,
                "empreintes": empreintes, "erreur": erreur,
                "erreurs_format": erreurs_format(prestataire, {c: ident.get(c) for c in CHAMPS[prestataire]}) if ident else []}

    # ── Écriture (mode base uniquement) ──
    def preparer_ecriture(self, prestataire: str, nouvelles: dict, mode: str) -> tuple[dict, Identifiants]:
        """Fusionne les champs saisis (vide = inchangé) avec l'existant, valide, puis CHIFFRE.
        Renvoie ({champ: jeton}, identifiants candidats en mémoire pour un test). Lève ValueError / ChiffrementIndisponible."""
        if self.source() != "base":
            raise PermissionError("Source « railway » : les clés se modifient dans les variables Railway, pas ici.")
        ok, raison = chiffrement.operationnel()
        if not ok:
            raise chiffrement.ChiffrementIndisponible(raison)
        if mode not in ("test", "production"):
            raise ValueError("Mode attendu : test ou production.")
        inconnus = set(nouvelles) - set(CHAMPS[prestataire])
        if inconnus:
            raise ValueError(f"Champ inconnu : {', '.join(sorted(inconnus))}.")
        actuelles = {c: chiffrement.dechiffrer(j) for c, j in self.chiffre_en_base(prestataire).items() if j}
        fusion = {**actuelles, **{c: str(v).strip() for c, v in nouvelles.items() if isinstance(v, str) and v.strip()}}
        e = erreurs_format(prestataire, fusion, mode)
        if e:
            raise ValueError(" ".join(e))
        candidats = Identifiants(prestataire, "base", mode_des_cles(prestataire, fusion, mode), fusion)
        return {c: chiffrement.chiffrer(v) for c, v in fusion.items() if v}, candidats
