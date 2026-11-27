"""Stockage des fichiers téléversés (mur d'Élan, carrousel de la page de connexion).

Deux emplacements, choisis par STOCKAGE_FICHIERS :
  - « emergent » (défaut, production actuelle) : stockage objet Emergent, clé EMERGENT_LLM_KEY ;
  - « local » : disque du conteneur (STOCKAGE_LOCAL_DIR, défaut /data/fichiers) — développement local,
    sans dépendance externe. Un volume Docker le rend persistant.
Les chemins enregistrés en base sont identiques dans les deux cas (ex. zayado/uploads/<uid>/<id>.jpg).
Fonctions synchrones (requests) : à appeler via asyncio.to_thread dans les routes.
"""
import mimetypes
import os

import requests


class StockageIndisponible(Exception):
    """Le fichier n'a pas pu être écrit ou lu (stockage injoignable, introuvable, chemin refusé)."""


def mode() -> str:
    return (os.environ.get("STOCKAGE_FICHIERS") or "emergent").strip().lower()


# ── Disque local ──
def _dossier_local() -> str:
    return os.path.abspath(os.environ.get("STOCKAGE_LOCAL_DIR") or "/data/fichiers")


def _chemin_local(chemin: str) -> str:
    racine = _dossier_local()
    complet = os.path.abspath(os.path.join(racine, chemin.lstrip("/")))
    if not complet.startswith(racine + os.sep):
        raise StockageIndisponible("chemin refusé")
    return complet


def _deposer_local(chemin: str, donnees: bytes) -> str:
    complet = _chemin_local(chemin)
    os.makedirs(os.path.dirname(complet), exist_ok=True)
    temporaire = complet + ".part"
    with open(temporaire, "wb") as f:
        f.write(donnees)
    os.replace(temporaire, complet)
    return chemin


def _lire_local(chemin: str) -> tuple:
    complet = _chemin_local(chemin)
    if not os.path.isfile(complet):
        raise StockageIndisponible("introuvable")
    with open(complet, "rb") as f:
        return f.read(), mimetypes.guess_type(complet)[0] or "application/octet-stream"


# ── Stockage objet Emergent (comportement de production inchangé) ──
def _url_emergent() -> str:
    base = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
    return base.rstrip("/") + "/objstore/api/v1/storage"


_cle_emergent = None


def _cle(force: bool = False) -> str:
    global _cle_emergent
    if _cle_emergent and not force:
        return _cle_emergent
    r = requests.post(f"{_url_emergent()}/init", json={"emergent_key": os.environ.get("EMERGENT_LLM_KEY")}, timeout=30)
    r.raise_for_status()
    _cle_emergent = r.json()["storage_key"]
    return _cle_emergent


def _deposer_emergent(chemin: str, donnees: bytes, content_type: str, timeout: int) -> str:
    def envoi(force):
        return requests.put(f"{_url_emergent()}/objects/{chemin}", data=donnees, timeout=timeout,
                            headers={"X-Storage-Key": _cle(force), "Content-Type": content_type})
    r = envoi(False)
    if r.status_code == 404:  # clé expirée en cours de session : on en redemande une
        r = envoi(True)
    r.raise_for_status()
    return (r.json() or {}).get("path", chemin)


def _lire_emergent(chemin: str, timeout: int) -> tuple:
    def lecture(force):
        return requests.get(f"{_url_emergent()}/objects/{chemin}", headers={"X-Storage-Key": _cle(force)}, timeout=timeout)
    r = lecture(False)
    if r.status_code == 404:
        r = lecture(True)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")


def initialiser() -> None:
    """Prépare le stockage au démarrage (Emergent : obtention de la clé). Ne lève jamais."""
    if mode() == "emergent":
        try:
            _cle()
        except Exception:  # noqa: BLE001 — nouvel essai au premier usage
            pass


def deposer(chemin: str, donnees: bytes, content_type: str = "application/octet-stream", timeout: int = 120) -> str:
    """Écrit le fichier et renvoie le chemin définitif à enregistrer en base."""
    try:
        if mode() == "local":
            return _deposer_local(chemin, donnees)
        return _deposer_emergent(chemin, donnees, content_type, timeout)
    except StockageIndisponible:
        raise
    except Exception as e:  # noqa: BLE001
        raise StockageIndisponible(type(e).__name__) from e


def lire(chemin: str, timeout: int = 60) -> tuple:
    """Renvoie (contenu, type MIME)."""
    try:
        if mode() == "local":
            return _lire_local(chemin)
        return _lire_emergent(chemin, timeout)
    except StockageIndisponible:
        raise
    except Exception as e:  # noqa: BLE001
        raise StockageIndisponible(type(e).__name__) from e
