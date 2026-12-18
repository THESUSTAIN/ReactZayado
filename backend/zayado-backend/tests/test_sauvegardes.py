"""Logique des sauvegardes (rétention, noms, destinations, garde-fous de restauration).
La chaîne complète mariadb-dump → disque/S3 → restauration est testée par `sauvegarde.py tester`
sur le serveur de restauration (hebdomadaire) ; ici, les règles qui décident de ce qu'on garde ou refuse."""
import datetime as dt
import gzip
import os

import pytest

from bases_de_donnees.sauvegardes import sauvegarde as s

UTC = dt.timezone.utc


def test_nom_de_sauvegarde_triable():
    assert s.cle_sauvegarde(dt.datetime(2026, 11, 18, 2, 15, tzinfo=UTC), "sauvegardes/mysql/") == \
        "sauvegardes/mysql/20261118T021500Z.sql.gz"


def test_retention_garde_la_plus_recente_et_supprime_le_manifeste():
    cles = ["p/20260901T021500Z.sql.gz", "p/20260901T021500Z.json",
            "p/20261110T021500Z.sql.gz", "p/20261110T021500Z.json", "p/20261117T021500Z.sql.gz"]
    a_supprimer = s.cles_a_supprimer(cles, dt.datetime(2026, 11, 18, tzinfo=UTC), 30)
    assert a_supprimer == ["p/20260901T021500Z.sql.gz", "p/20260901T021500Z.json"]
    # même très ancienne, la seule sauvegarde n'est jamais supprimée
    assert s.cles_a_supprimer(["p/20200101T000000Z.sql.gz"], dt.datetime(2026, 11, 18, tzinfo=UTC), 30) == []


def test_verification_de_restauration():
    manifeste = {"users": 1000, "abonnements": 200, "leads": 0}
    assert s.ecarts_restauration(manifeste, {"users": 1001, "abonnements": 200, "leads": 0}) == []
    ecarts = s.ecarts_restauration(manifeste, {"users": 500, "leads": 0})
    assert "table absente après restauration : abonnements" in ecarts
    assert any(e.startswith("users : 500 lignes") for e in ecarts)


def test_client_mariadb_prioritaire(monkeypatch):
    monkeypatch.setattr(s.shutil, "which", lambda nom: f"/usr/bin/{nom}")
    assert s.outils() == ("mariadb", ["mariadb-dump"])
    monkeypatch.setattr(s.shutil, "which", lambda nom: None if nom.startswith("mariadb") else f"/usr/bin/{nom}")
    assert s.outils() == ("mysql", ["mysqldump", "--set-gtid-purged=OFF"])


def test_destination_locale_aller_retour_et_retention(monkeypatch, tmp_path):
    monkeypatch.setenv("SAUVEGARDES_DIR", str(tmp_path))
    monkeypatch.delenv("S3_BUCKET", raising=False)
    d = s.Destinations()
    source = tmp_path / "dump.sql.gz"
    with gzip.open(source, "wb") as f:
        f.write(b"CREATE TABLE t (id int);")
    d.deposer("p/20261118T021500Z.sql.gz", str(source))
    d.deposer_json("p/20261118T021500Z.json", {"tables": {"t": 0}})
    assert d.lister("p") == ["p/20261118T021500Z.json", "p/20261118T021500Z.sql.gz"]
    assert d.lire_json("p/20261118T021500Z.json") == {"tables": {"t": 0}}
    d.supprimer("p/20261118T021500Z.json")
    assert d.lister("p") == ["p/20261118T021500Z.sql.gz"]


def test_sans_destination_refus(monkeypatch):
    monkeypatch.delenv("SAUVEGARDES_DIR", raising=False)
    monkeypatch.delenv("S3_BUCKET", raising=False)
    with pytest.raises(SystemExit):
        s.Destinations()


def test_restauration_jamais_sur_la_base_de_production(monkeypatch):
    for k in list(os.environ):
        if k.startswith("RESTAURATION_"):
            monkeypatch.delenv(k)
    monkeypatch.setenv("MYSQL_HOST", "srv.hstgr.io")
    monkeypatch.setenv("MYSQL_USER", "u1")
    monkeypatch.setenv("MYSQL_PASSWORD", "x")
    monkeypatch.setenv("MYSQL_DATABASE", "u1_zayado")
    with pytest.raises(SystemExit, match="restaurer-production"):
        s.restaurer("p/x.sql.gz", "u1_zayado")
    monkeypatch.delenv("CONFIRMER_RESTAURATION_PRODUCTION", raising=False)
    with pytest.raises(SystemExit, match="CONFIRMER_RESTAURATION_PRODUCTION"):
        s.restaurer_production("p/x.sql.gz")


def test_connexion_de_restauration_distincte(monkeypatch):
    monkeypatch.setenv("MYSQL_HOST", "srv.hstgr.io")
    monkeypatch.setenv("MYSQL_USER", "u1")
    monkeypatch.setenv("MYSQL_PASSWORD", "secret-prod")
    monkeypatch.setenv("RESTAURATION_HOST", "restauration")
    monkeypatch.setenv("RESTAURATION_USER", "root")
    monkeypatch.setenv("RESTAURATION_PASSWORD", "secret-test")
    args, env = s._connexion("RESTAURATION")
    assert args == ["-h", "restauration", "-P", "3306", "-u", "root"] and env["MYSQL_PWD"] == "secret-test"
    assert "secret" not in " ".join(args)


def test_prochaine_execution():
    t = dt.datetime(2026, 11, 18, 3, 0, tzinfo=UTC)
    assert s.prochaine_execution(t, "02:15") == dt.datetime(2026, 11, 19, 2, 15, tzinfo=UTC)
    assert s.prochaine_execution(t, "04:00") == dt.datetime(2026, 11, 18, 4, 0, tzinfo=UTC)


def test_connexion_depuis_database_url(monkeypatch):
    for k in ("MYSQL_HOST", "MYSQL_PORT", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("DATABASE_URL", "mysql+aiomysql://u143%40x:p%40ss@srv1.hstgr.io:3306/u143_zayado?charset=utf8mb4")
    args, env = s._connexion()
    assert args == ["-h", "srv1.hstgr.io", "-P", "3306", "-u", "u143@x"] and env["MYSQL_PWD"] == "p@2026-12-07_marketplace_cms_contenus_cms_pages.sql"
    assert s._env("MYSQL_DATABASE") == "u143_zayado"
    assert s.depuis_database_url("sqlite+aiosqlite:///x.db") == {}


def test_garde_fou_production_avec_database_url_seule(monkeypatch):
    """La production ne définit que DATABASE_URL : le garde-fou doit la reconnaître."""
    for k in list(os.environ):
        if k.startswith(("RESTAURATION_", "MYSQL_")):
            monkeypatch.delenv(k)
    monkeypatch.setenv("DATABASE_URL", "mysql+aiomysql://u1:x@srv.hstgr.io:3306/u1_zayado")
    with pytest.raises(SystemExit, match="restaurer-production"):
        s.restaurer("p/x.sql.gz", "u1_zayado")
