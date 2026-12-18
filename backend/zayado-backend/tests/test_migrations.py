"""Migrations de schéma : depuis une base VIDE, et rejouées (idempotence).

La commande `python -m bases_de_donnees.migrer` est celle du pré-déploiement : elle doit créer les
108 tables (107 + `documents`) sur une base neuve et pouvoir être relancée sans erreur ni effet.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

RACINE = Path(__file__).resolve().parents[3]


def _lancer(db: str):
    env = {**os.environ, "DATABASE_URL": f"sqlite+aiosqlite:///{db}", "JWT_SECRET": "migrations-" + "x" * 40,
           "PYTHONPATH": f"{RACINE}{os.pathsep}{RACINE / 'backend' / 'zayado-backend'}"}
    return subprocess.run([sys.executable, "-m", "bases_de_donnees.migrer"], cwd=RACINE, env=env,
                          capture_output=True, text=True, timeout=180)


def test_migrations_sur_base_vide_puis_rejouees():
    db = os.path.join(tempfile.mkdtemp(prefix="zayado-migrations-"), "vide.db")
    premier = _lancer(db)
    assert premier.returncode == 0, premier.stdout + premier.stderr
    # 143 = 134 + 8 tables du CMS de /espace-admin + cms_redirections (2026-12-07)
    # 145 = 143 + builder_documents et builder_versions (Page Builder, 2026-12-08)
    # 147 = 145 + vision_board_historique et maintenance_applications (2026-12-18, corrections de l'audit du 10/12)
    assert "147/147 tables présentes" in premier.stdout
    second = _lancer(db)
    assert second.returncode == 0, second.stdout + second.stderr
    assert "147/147 tables présentes" in second.stdout
