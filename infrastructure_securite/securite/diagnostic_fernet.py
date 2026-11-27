"""Diagnostic FERNET_KEY — STRICTEMENT EN LECTURE SEULE. N'affiche, n'exporte et ne modifie aucun secret.

Ce qu'il fait :
  1. vérifie que FERNET_KEY est présente et bien formée, et calcule son EMPREINTE (SHA-256 tronqué,
     ne permet pas de retrouver la clé) pour comparer l'hébergement actuel et le futur ;
  2. se connecte à MariaDB (DATABASE_URL) en session et transaction READ ONLY, n'exécute que des SELECT
     prédéfinis (verrou dans le code), puis ROLLBACK ;
  3. classe chaque valeur chiffrée connue : déchiffrable / non déchiffrable / en clair / vide / non vérifiable.
     Les valeurs déchiffrées restent en mémoire le temps du test et ne sont jamais affichées.

Usage :
  python diagnostic_fernet.py                       rapport complet (clé + base)
  python diagnostic_fernet.py --empreinte-seulement  empreinte de la clé, sans base
  python diagnostic_fernet.py --comparer <empreinte> compare la clé présente à une empreinte relevée ailleurs
  python diagnostic_fernet.py --json                 rapport complet au format JSON
Code de sortie : 0 = tout déchiffrable · 2 = au moins une valeur non déchiffrable · 1 = diagnostic impossible.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from urllib.parse import unquote, urlparse

VERSION = "1.0"
CATEGORIES = ("dechiffrable", "non_dechiffrable", "en_clair", "vide", "non_verifiable")

# Champs chiffrés par FERNET_KEY dans le code (docs/backend-zayado/PAIEMENTS-DIAGNOSTIC.md §10.1).
CHAMPS_TABLES = [
    # (table, colonne de regroupement ou None, colonne chiffrée)
    ("user_connections", "provider", "credentials_enc"),
    ("user_connections", "provider", "credentials"),   # ancienne colonne : détecte des identifiants restés en clair
    ("ent_membres", None, "secu_chiffre"),
]
CHAMPS_DOCUMENTS = [
    # (collection de la table `documents`, clés JSON chiffrées)
    ("mollie_connect", ("access", "refresh")),
    ("tunnel_paiement_reglages", ("iban",)),
]


# ───────────────────────── clé ─────────────────────────
def empreinte(cle: str) -> str:
    """Empreinte non réversible de la clé : 16 premiers caractères hexadécimaux de son SHA-256."""
    return hashlib.sha256(cle.strip().encode()).hexdigest()[:16]


def charger_fernet(cle: str | None):
    """(objet Fernet ou None, état). L'état ne contient jamais la valeur de la clé."""
    if not cle or not cle.strip():
        return None, "absente"
    try:
        from cryptography.fernet import Fernet
        return Fernet(cle.strip().encode()), "valide"
    except Exception:  # noqa: BLE001 — on ne relaie pas le message (il pourrait citer la valeur)
        return None, "mal_formee"


def ressemble_fernet(v: str) -> bool:
    """Format d'un jeton Fernet : base64 urlsafe, octet de version 0x80, au moins 57 octets."""
    if not v.startswith("gAAAAA"):
        return False
    try:
        brut = base64.urlsafe_b64decode(v + "=" * (-len(v) % 4))
    except Exception:  # noqa: BLE001
        return False
    return len(brut) >= 57 and brut[0] == 0x80


def classer(valeur, fernet) -> str:
    if valeur is None:
        return "vide"
    if isinstance(valeur, (bytes, bytearray)):
        valeur = valeur.decode("utf-8", "replace")
    v = str(valeur).strip()
    if not v:
        return "vide"
    if not ressemble_fernet(v):
        return "en_clair"
    if fernet is None:
        return "non_verifiable"
    try:
        fernet.decrypt(v.encode())  # résultat volontairement jeté, jamais affiché ni stocké
        return "dechiffrable"
    except Exception:  # noqa: BLE001 — InvalidToken : autre clé ou valeur altérée
        return "non_dechiffrable"


def compteur() -> dict:
    return {c: 0 for c in CATEGORIES}


# ───────────────────────── base (lecture seule) ─────────────────────────
class LectureSeule:
    """Connexion MariaDB en lecture seule : session et transaction READ ONLY, SELECT uniquement, ROLLBACK final."""

    AUTORISEES = ("SELECT ", "SET SESSION TRANSACTION READ ONLY", "START TRANSACTION READ ONLY")

    def __init__(self, connexion):
        self.cx = connexion
        self.cur = connexion.cursor()
        self._exec("SET SESSION TRANSACTION READ ONLY")
        self._exec("START TRANSACTION READ ONLY")

    def _exec(self, sql: str, params=None):
        if not sql.lstrip().upper().startswith(self.AUTORISEES):
            raise PermissionError("Requête refusée : ce diagnostic n'exécute que des lectures.")
        self.cur.execute(sql, params)

    def lire(self, sql: str, params=None) -> list:
        self._exec(sql, params)
        return list(self.cur.fetchall())

    def fermer(self):
        try:
            self.cx.rollback()
        finally:
            self.cx.close()


def ouvrir_base(url: str):
    import pymysql
    u = urlparse(url.replace("mysql+aiomysql://", "mysql://").replace("mysql+pymysql://", "mysql://")
                 .replace("mariadb+aiomysql://", "mysql://").replace("mariadb://", "mysql://"))
    if u.scheme != "mysql":
        raise RuntimeError("DATABASE_URL n'est pas une base MySQL/MariaDB.")
    cx = pymysql.connect(host=u.hostname, port=u.port or 3306, user=unquote(u.username or ""),
                         password=unquote(u.password or ""), database=(u.path or "/").lstrip("/"),
                         charset="utf8mb4", connect_timeout=15, read_timeout=120, autocommit=False)
    return LectureSeule(cx)


def tables_existantes(base: LectureSeule) -> set:
    return {r[0] for r in base.lire(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")}


def analyser(base: LectureSeule, fernet) -> dict:
    presentes = tables_existantes(base)
    champs = {}
    for table, groupe, colonne in CHAMPS_TABLES:
        if table not in presentes:
            champs[f"{table}.{colonne}"] = {"table_absente": True}
            continue
        cols = {r[0] for r in base.lire(
            "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s",
            (table,))}
        if colonne not in cols:
            champs[f"{table}.{colonne}"] = {"colonne_absente": True}
            continue
        sel = f"SELECT `{groupe}`, `{colonne}` FROM `{table}`" if groupe else f"SELECT NULL, `{colonne}` FROM `{table}`"
        par_groupe: dict = {}
        for g, v in base.lire(sel):
            cle = f"{table}.{colonne}" + (f"[{g}]" if groupe else "")
            par_groupe.setdefault(cle, compteur())[classer(v, fernet)] += 1
        champs.update(par_groupe or {f"{table}.{colonne}": compteur()})
    if "documents" in presentes:
        for collection, cles in CHAMPS_DOCUMENTS:
            res = {f"documents[{collection}].{k}": compteur() for k in cles}
            for (data,) in base.lire("SELECT data FROM documents WHERE collection = %s", (collection,)):
                try:
                    doc = json.loads(data) if isinstance(data, (str, bytes, bytearray)) else (data or {})
                except Exception:  # noqa: BLE001
                    for k in cles:
                        res[f"documents[{collection}].{k}"]["non_verifiable"] += 1
                    continue
                for k in cles:
                    res[f"documents[{collection}].{k}"][classer(doc.get(k), fernet)] += 1
            champs.update(res)
    else:
        for collection, cles in CHAMPS_DOCUMENTS:
            for k in cles:
                champs[f"documents[{collection}].{k}"] = {"table_absente": True}
    return champs


def totaux(champs: dict) -> dict:
    t = compteur()
    for c in champs.values():
        for k in CATEGORIES:
            t[k] += c.get(k, 0)
    return t


def rapport(cle: str | None, url: str | None) -> dict:
    fernet, etat = charger_fernet(cle)
    r = {"version": VERSION, "date": datetime.now(timezone.utc).isoformat(timespec="seconds"),
         "cle": {"etat": etat, "empreinte": empreinte(cle) if etat == "valide" else None},
         "base": {"etat": "non_analysee"}, "champs": {}, "totaux": compteur()}
    if not url:
        r["base"]["etat"] = "DATABASE_URL absente"
        return r
    base = None
    try:
        base = ouvrir_base(url)
        r["champs"] = analyser(base, fernet)
        r["totaux"] = totaux(r["champs"])
        r["base"]["etat"] = "analysee (lecture seule)"
    except Exception as e:  # noqa: BLE001 — type d'erreur seulement : un message pilote pourrait citer l'URL
        r["base"]["etat"] = f"connexion ou lecture impossible ({type(e).__name__})"
    finally:
        if base is not None:
            base.fermer()
    return r


def afficher(r: dict) -> None:
    print(f"Diagnostic FERNET_KEY v{r['version']} — {r['date']}  (lecture seule, aucune valeur affichée)")
    print(f"Clé      : {r['cle']['etat']}" + (f" · empreinte {r['cle']['empreinte']}" if r["cle"]["empreinte"] else ""))
    print(f"Base     : {r['base']['etat']}")
    if r["champs"]:
        larg = max(len(k) for k in r["champs"])
        print(f"\n{'Champ'.ljust(larg)}  déchiffrables  NON déchiffrables  en clair  vides  non vérifiables")
        for k, c in sorted(r["champs"].items()):
            if "table_absente" in c or "colonne_absente" in c:
                print(f"{k.ljust(larg)}  ({'table absente' if 'table_absente' in c else 'colonne absente'})")
                continue
            print(f"{k.ljust(larg)}  {c['dechiffrable']:>13}  {c['non_dechiffrable']:>17}  {c['en_clair']:>8}  "
                  f"{c['vide']:>5}  {c['non_verifiable']:>15}")
        t = r["totaux"]
        print(f"\nTOTAL : {t['dechiffrable']} déchiffrables · {t['non_dechiffrable']} NON déchiffrables · "
              f"{t['en_clair']} en clair · {t['vide']} vides · {t['non_verifiable']} non vérifiables")


def main(argv: list[str]) -> int:
    cle = os.environ.get("FERNET_KEY")
    if "--empreinte-seulement" in argv or "--comparer" in argv:
        _, etat = charger_fernet(cle)
        if etat != "valide":
            print(f"Clé : {etat}")
            return 1
        e = empreinte(cle)
        if "--comparer" in argv:
            attendue = argv[argv.index("--comparer") + 1].strip().lower() if len(argv) > argv.index("--comparer") + 1 else ""
            print("Clé IDENTIQUE à l'empreinte fournie." if e == attendue else "Clé DIFFÉRENTE de l'empreinte fournie.")
            return 0 if e == attendue else 2
        print(f"Empreinte de FERNET_KEY : {e}")
        return 0
    r = rapport(cle, os.environ.get("DATABASE_URL"))
    if "--json" in argv:
        print(json.dumps(r, ensure_ascii=False, indent=1))
    else:
        afficher(r)
    if r["base"]["etat"] != "analysee (lecture seule)" or r["cle"]["etat"] != "valide":
        return 1
    return 2 if r["totaux"]["non_dechiffrable"] else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
