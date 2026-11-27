"""Sauvegarde et restauration de la base MariaDB / MySQL — disque du serveur et/ou stockage objet S3.

    python -m bases_de_donnees.sauvegardes.sauvegarde sauvegarder
    python -m bases_de_donnees.sauvegardes.sauvegarde lister
    python -m bases_de_donnees.sauvegardes.sauvegarde tester            ← test de restauration complet (base jetable)
    python -m bases_de_donnees.sauvegardes.sauvegarde planifier         ← boucle quotidienne (conteneur Docker)
    python -m bases_de_donnees.sauvegardes.sauvegarde restaurer <clé> <base_cible>   ← vers le serveur de restauration
    python -m bases_de_donnees.sauvegardes.sauvegarde restaurer-production <clé>      ← DANGER, voir plus bas

Base sauvegardée : MYSQL_HOST, MYSQL_PORT (3306), MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE ; à défaut, lus
  dans DATABASE_URL (mysql+aiomysql://utilisateur:mot_de_passe@hôte:port/base), la variable de l'application.
  En production Hostinger : la base mutualisée EXISTANTE, avec son utilisateur applicatif (pas de root).
Destinations (au moins une) :
  SAUVEGARDES_DIR   dossier local (volume Docker), ex. /sauvegardes ;
  S3_BUCKET (+ S3_ENDPOINT vide = AWS, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY) : copie hors serveur, recommandée.
  S3_PREFIXE (sauvegardes/mysql), RETENTION_JOURS (30), HEURE_SAUVEGARDE (02:15, UTC).
Serveur de restauration (test hebdomadaire, jamais la base de production) :
  RESTAURATION_HOST, RESTAURATION_PORT, RESTAURATION_USER, RESTAURATION_PASSWORD — par défaut, ceux de MYSQL_*.
  Une base mutualisée ne permet pas de créer de base jetable : en production, un serveur MariaDB dédié au test.

Chaque sauvegarde = un dump `--single-transaction` compressé + un manifeste JSON (tables et nombre de lignes
relevés juste avant le dump). Le test restaure le dernier dump dans une base jetable et vérifie : toutes les
tables du manifeste présentes, et les lignes de chaque table au moins égales au manifeste moins 1 %.
Client : mariadb / mariadb-dump si présents (MariaDB), sinon mysql / mysqldump. Mot de passe via MYSQL_PWD
(jamais sur la ligne de commande, visible dans `ps`). Compatible Python 3.9+.
"""
from __future__ import annotations

import datetime as dt
import gzip
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.parse import unquote, urlsplit

FORMAT_CLE = "%Y%m%dT%H%M%SZ"


def depuis_database_url(url: str) -> dict:
    """Champs MYSQL_* tirés d'une URL SQLAlchemy (mysql+aiomysql://u:p@h:3306/base?…)."""
    if not url or not url.split(":", 1)[0].startswith(("mysql", "mariadb")):
        return {}
    p = urlsplit(url)
    return {k: v for k, v in {"MYSQL_HOST": p.hostname, "MYSQL_PORT": str(p.port) if p.port else None,
                              "MYSQL_USER": unquote(p.username or ""), "MYSQL_PASSWORD": unquote(p.password or ""),
                              "MYSQL_DATABASE": p.path.lstrip("/")}.items() if v}


def _env(nom: str, defaut: str | None = None) -> str:
    v = os.environ.get(nom) or depuis_database_url(os.environ.get("DATABASE_URL", "")).get(nom) or defaut
    if v is None or v == "":
        raise SystemExit(f"Variable manquante : {nom}")
    return v


def cle_sauvegarde(instant: dt.datetime, prefixe: str) -> str:
    return f"{prefixe.rstrip('/')}/{instant.strftime(FORMAT_CLE)}.sql.gz"


def cles_a_supprimer(cles: list[str], maintenant: dt.datetime, retention_jours: int) -> list[str]:
    """Clés de dumps (et de leurs manifestes) plus vieilles que la rétention. Garde toujours la plus récente."""
    dumps = sorted(k for k in cles if k.endswith(".sql.gz"))
    perimees = []
    for k in dumps[:-1]:
        try:
            date = dt.datetime.strptime(k.rsplit("/", 1)[-1][: -len(".sql.gz")], FORMAT_CLE).replace(tzinfo=dt.timezone.utc)
        except ValueError:
            continue
        if maintenant - date > dt.timedelta(days=retention_jours):
            perimees += [k, k.replace(".sql.gz", ".json")]
    return [k for k in perimees if k in cles]


def ecarts_restauration(manifeste: dict, compte_restaure: dict, tolerance: float = 0.01) -> list[str]:
    ecarts = [f"table absente après restauration : {t}" for t in manifeste if t not in compte_restaure]
    for t, n in manifeste.items():
        if t in compte_restaure and compte_restaure[t] < int(n * (1 - tolerance)):
            ecarts.append(f"{t} : {compte_restaure[t]} lignes restaurées pour {n} attendues")
    return ecarts


# ── Clients SQL ──
def outils() -> tuple[str, list[str]]:
    """(client, commande de dump) : MariaDB en priorité (base de production Hostinger)."""
    if shutil.which("mariadb-dump") and shutil.which("mariadb"):
        return "mariadb", ["mariadb-dump"]
    return "mysql", ["mysqldump", "--set-gtid-purged=OFF"]


def _connexion(prefixe: str = "MYSQL") -> tuple[list[str], dict]:
    url = depuis_database_url(os.environ.get("DATABASE_URL", ""))

    def val(nom, defaut=None):
        principal = os.environ.get(f"MYSQL_{nom}") or url.get(f"MYSQL_{nom}")
        return (os.environ.get(f"{prefixe}_{nom}") if prefixe != "MYSQL" else None) or principal or defaut
    hote, utilisateur, mdp = val("HOST"), val("USER"), val("PASSWORD")
    if not (hote and utilisateur and mdp):
        raise SystemExit(f"Variables manquantes : {prefixe}_HOST, {prefixe}_USER, {prefixe}_PASSWORD")
    # Serveur distinct (RESTAURATION_HOST défini) : son port à lui, 3306 par défaut — jamais celui de la production.
    port = (os.environ.get(f"{prefixe}_PORT") or "3306") if prefixe != "MYSQL" and os.environ.get(f"{prefixe}_HOST") else val("PORT", "3306")
    return ["-h", hote, "-P", port, "-u", utilisateur], {**os.environ, "MYSQL_PWD": mdp}


def _requete(sql: str, base: str = "", prefixe: str = "MYSQL") -> list[list[str]]:
    args, env = _connexion(prefixe)
    r = subprocess.run([outils()[0], *args, "-N", "-B", *([base] if base else []), "-e", sql],
                       env=env, capture_output=True, text=True)
    if r.returncode != 0:  # message du client SQL (jamais de mot de passe : il passe par MYSQL_PWD)
        raise SystemExit(f"Requête refusée ({prefixe}) : {r.stderr.strip()[:300]}")
    return [ligne.split("\t") for ligne in r.stdout.splitlines() if ligne]


def compter_lignes(base: str, prefixe: str = "MYSQL") -> dict:
    tables = [r[0] for r in _requete("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'", base, prefixe)]
    return {t: int(_requete(f"SELECT COUNT(*) FROM `{t}`", base, prefixe)[0][0]) for t in tables}


# ── Destinations : disque local et/ou S3 ──
class Destinations:
    def __init__(self):
        self.dossier = (os.environ.get("SAUVEGARDES_DIR") or "").strip()
        self.bucket = (os.environ.get("S3_BUCKET") or "").strip()
        if not (self.dossier or self.bucket):
            raise SystemExit("Aucune destination : définir SAUVEGARDES_DIR et/ou S3_BUCKET")
        self._s3 = None

    def s3(self):
        if self._s3 is None:
            import boto3
            self._s3 = boto3.client("s3", endpoint_url=os.environ.get("S3_ENDPOINT") or None,
                                    region_name=os.environ.get("S3_REGION") or None,
                                    aws_access_key_id=_env("S3_ACCESS_KEY"), aws_secret_access_key=_env("S3_SECRET_KEY"))
        return self._s3

    def _local(self, cle: str) -> str:
        return os.path.join(self.dossier, *cle.split("/"))

    def deposer(self, cle: str, chemin: str) -> None:
        if self.dossier:
            cible = self._local(cle)
            os.makedirs(os.path.dirname(cible), exist_ok=True)
            shutil.copyfile(chemin, cible + ".part")
            os.replace(cible + ".part", cible)
        if self.bucket:
            self.s3().upload_file(chemin, self.bucket, cle)

    def deposer_json(self, cle: str, donnees: dict) -> None:
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(donnees, f)
        try:
            self.deposer(cle, f.name)
        finally:
            os.unlink(f.name)

    def lister(self, prefixe: str) -> list[str]:
        cles = set()
        if self.dossier and os.path.isdir(self._local(prefixe)):
            racine = self._local(prefixe)
            cles |= {f"{prefixe.rstrip('/')}/{n}" for n in os.listdir(racine) if not n.endswith(".part")}
        if self.bucket:
            pages = self.s3().get_paginator("list_objects_v2").paginate(Bucket=self.bucket, Prefix=prefixe)
            cles |= {o["Key"] for p in pages for o in p.get("Contents", [])}
        return sorted(cles)

    def recuperer(self, cle: str, chemin: str) -> None:
        if self.dossier and os.path.isfile(self._local(cle)):
            shutil.copyfile(self._local(cle), chemin)
        elif self.bucket:
            self.s3().download_file(self.bucket, cle, chemin)
        else:
            raise SystemExit(f"Sauvegarde introuvable : {cle}")

    def lire_json(self, cle: str) -> dict:
        with tempfile.TemporaryDirectory() as d:
            self.recuperer(cle, os.path.join(d, "m.json"))
            with open(os.path.join(d, "m.json"), encoding="utf-8") as f:
                return json.load(f)

    def supprimer(self, cle: str) -> None:
        if self.dossier and os.path.isfile(self._local(cle)):
            os.unlink(self._local(cle))
        if self.bucket:
            self.s3().delete_object(Bucket=self.bucket, Key=cle)


def _prefixe() -> str:
    return os.environ.get("S3_PREFIXE", "sauvegardes/mysql")


# ── Actions ──
def sauvegarder() -> str:
    base, prefixe, dest = _env("MYSQL_DATABASE"), _prefixe(), Destinations()
    cle = cle_sauvegarde(dt.datetime.now(dt.timezone.utc), prefixe)
    manifeste = compter_lignes(base)
    args, env = _connexion()
    with tempfile.TemporaryDirectory() as d:
        chemin = os.path.join(d, "dump.sql.gz")
        with gzip.open(chemin, "wb") as sortie:
            p = subprocess.Popen([*outils()[1], *args, "--single-transaction", "--routines", "--triggers",
                                  "--no-tablespaces", base], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            shutil.copyfileobj(p.stdout, sortie)
            if p.wait() != 0:
                raise SystemExit(f"Le dump de la base a échoué : {p.stderr.read().decode(errors='replace').strip()[:300]}")
        dest.deposer(cle, chemin)
        dest.deposer_json(cle.replace(".sql.gz", ".json"), {"base": base, "tables": manifeste})
    for k in cles_a_supprimer(dest.lister(prefixe), dt.datetime.now(dt.timezone.utc), int(os.environ.get("RETENTION_JOURS", "30"))):
        dest.supprimer(k)
    print(f"Sauvegarde OK : {cle} ({len(manifeste)} tables)", flush=True)
    return cle


def lister() -> list[str]:
    return [k for k in Destinations().lister(_prefixe()) if k.endswith(".sql.gz")]


def _injecter(cle: str, base: str, prefixe_connexion: str) -> None:
    args, env = _connexion(prefixe_connexion)
    with tempfile.TemporaryDirectory() as d:
        chemin = os.path.join(d, "dump.sql.gz")
        Destinations().recuperer(cle, chemin)
        with gzip.open(chemin, "rb") as entree:
            p = subprocess.Popen([outils()[0], *args, base], env=env, stdin=subprocess.PIPE)
            shutil.copyfileobj(entree, p.stdin)
            p.stdin.close()
            if p.wait() != 0:
                raise SystemExit("Restauration échouée")


def restaurer(cle: str, base_cible: str) -> None:
    """Restaure dans une base du serveur de RESTAURATION (créée si besoin) — jamais la base de production."""
    if base_cible == _env("MYSQL_DATABASE") and _connexion("RESTAURATION")[0] == _connexion()[0]:
        raise SystemExit("Cible = base de production : utiliser « restaurer-production » (procédure encadrée)")
    _requete(f"CREATE DATABASE IF NOT EXISTS `{base_cible}` CHARACTER SET utf8mb4", prefixe="RESTAURATION")
    _injecter(cle, base_cible, "RESTAURATION")
    print(f"Restauré : {cle} → {base_cible} (serveur de restauration)", flush=True)


def restaurer_production(cle: str) -> None:
    """Réinjecte un dump dans la base de production. Exige CONFIRMER_RESTAURATION_PRODUCTION=oui."""
    if os.environ.get("CONFIRMER_RESTAURATION_PRODUCTION") != "oui":
        raise SystemExit("Restauration sur la base de production refusée sans CONFIRMER_RESTAURATION_PRODUCTION=oui")
    _injecter(cle, _env("MYSQL_DATABASE"), "MYSQL")
    print(f"Restauré en production : {cle}", flush=True)


def tester() -> int:
    cles = lister()
    if not cles:
        print("Aucune sauvegarde à tester", flush=True)
        return 1
    cle, base_test = cles[-1], "zayado_test_restauration"
    manifeste = Destinations().lire_json(cle.replace(".sql.gz", ".json"))["tables"]
    _requete(f"DROP DATABASE IF EXISTS `{base_test}`", prefixe="RESTAURATION")
    try:
        restaurer(cle, base_test)
        ecarts = ecarts_restauration(manifeste, compter_lignes(base_test, "RESTAURATION"))
    finally:
        _requete(f"DROP DATABASE IF EXISTS `{base_test}`", prefixe="RESTAURATION")
    print("\n".join(ecarts) if ecarts else f"Test de restauration OK : {cle}, {len(manifeste)} tables", flush=True)
    return 1 if ecarts else 0


def prochaine_execution(maintenant: dt.datetime, heure: str) -> dt.datetime:
    h, m = (int(x) for x in heure.split(":"))
    prochaine = maintenant.replace(hour=h, minute=m, second=0, microsecond=0)
    return prochaine if prochaine > maintenant else prochaine + dt.timedelta(days=1)


def planifier() -> None:
    while True:
        maintenant = dt.datetime.now(dt.timezone.utc)
        prochaine = prochaine_execution(maintenant, os.environ.get("HEURE_SAUVEGARDE", "02:15"))
        time.sleep((prochaine - maintenant).total_seconds())
        try:
            sauvegarder()
            if prochaine.weekday() == 6:
                tester()
        except BaseException as e:  # noqa: BLE001 — la boucle ne doit jamais s'arrêter
            print(f"ÉCHEC sauvegarde : {type(e).__name__} {e}", flush=True)


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else "sauvegarder"
    if action == "sauvegarder":
        sauvegarder()
    elif action == "lister":
        print("\n".join(lister()))
    elif action == "restaurer":
        restaurer(sys.argv[2], sys.argv[3])
    elif action == "restaurer-production":
        restaurer_production(sys.argv[2])
    elif action == "tester":
        sys.exit(tester())
    elif action == "planifier":
        planifier()
    else:
        raise SystemExit(__doc__)
