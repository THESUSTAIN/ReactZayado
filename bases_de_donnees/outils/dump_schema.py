"""Génère le schéma SQL canonique (propre) à partir des modèles SQLAlchemy de l'app.
Sortie : la liste exacte des tables/colonnes dont Zayado a besoin — rien de plus.

Usage (depuis la racine du dépôt) : python bases_de_donnees/outils/dump_schema.py
→ bases_de_donnees/schemas/zayado_schema_mysql.sql
"""
import os
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [RACINE, os.path.join(RACINE, "backend", "zayado-backend")]
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:////tmp/dump_schema.db")
os.environ.setdefault("JWT_SECRET", "dump-schema-" + "x" * 40)
from sqlalchemy.schema import CreateTable
from sqlalchemy.dialects import mysql
import server  # importe Base + tous les modèles

Base = server.Base
tables = Base.metadata.sorted_tables
lines = ["-- Schéma canonique Zayado (MySQL 8) — généré depuis les modèles de l'app.",
         "-- Import dans une base VIDE = base propre et à jour, sans colonnes d'ancien projet.",
         "SET FOREIGN_KEY_CHECKS=0;", ""]
for t in tables:
    ddl = str(CreateTable(t).compile(dialect=mysql.dialect())).strip()
    ddl = ddl.replace("CREATE TABLE", "CREATE TABLE IF NOT EXISTS")
    lines.append(ddl + " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n")
lines.append("SET FOREIGN_KEY_CHECKS=1;")
SORTIE = os.path.join(RACINE, "bases_de_donnees", "schemas", "zayado_schema_mysql.sql")
open(SORTIE, "w", encoding="utf-8").write("\n".join(lines))
print(f"TABLES ({len(tables)}):")
for t in tables:
    print(f"  - {t.name} ({len(t.columns)} colonnes)")
print("\nÉcrit ->", SORTIE)





