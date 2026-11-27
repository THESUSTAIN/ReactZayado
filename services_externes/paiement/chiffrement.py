"""Chiffrement STRICT des clés de paiement enregistrées en base (Fernet, clé FERNET_KEY).

Différences volontaires avec server._chiffrer (connexions des utilisateurs) :
  • aucun repli en clair : sans FERNET_KEY valide, rien n'est chiffré ni déchiffré (exception) ;
  • aucune clé n'est jamais générée, remplacée ou écrite ici : FERNET_KEY est seulement LUE ;
  • les valeurs ne sont jamais journalisées ; seule une empreinte courte (SHA-256 tronqué) peut être montrée.
"""
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken


class ChiffrementIndisponible(Exception):
    """FERNET_KEY absente, invalide, ou différente de celle qui a chiffré les clés."""


def _fernet() -> Fernet:
    cle = (os.environ.get("FERNET_KEY") or "").strip()
    if not cle:
        raise ChiffrementIndisponible("FERNET_KEY absente : le chiffrement des clés de paiement n'est pas opérationnel.")
    try:
        return Fernet(cle.encode())
    except (ValueError, TypeError):
        raise ChiffrementIndisponible("FERNET_KEY invalide : le chiffrement des clés de paiement n'est pas opérationnel.") from None


def operationnel() -> tuple[bool, str]:
    """(True, "") si FERNET_KEY permet de chiffrer puis relire ; sinon (False, raison). Ne révèle rien de la clé."""
    try:
        f = _fernet()
        if f.decrypt(f.encrypt(b"verification")) != b"verification":
            return False, "FERNET_KEY ne relit pas ce qu'elle chiffre."
        return True, ""
    except ChiffrementIndisponible as e:
        return False, str(e)


def chiffrer(valeur: str) -> str:
    return _fernet().encrypt(valeur.encode()).decode()


def dechiffrer(jeton: str) -> str:
    try:
        return _fernet().decrypt(jeton.encode()).decode()
    except InvalidToken:
        raise ChiffrementIndisponible(
            "Clés de paiement illisibles avec la FERNET_KEY actuelle (clé changée depuis l'enregistrement ?).") from None


def empreinte(*valeurs: str) -> str:
    """Empreinte courte et non réversible, pour comparer deux jeux de clés sans les montrer."""
    if not any(valeurs):
        return ""
    return hashlib.sha256("\x1f".join(v or "" for v in valeurs).encode()).hexdigest()[:12]
