"""Migrations de schéma — commande de pré-déploiement (une seule exécution par déploiement).

    python -m bases_de_donnees.migrer        (depuis la racine du dépôt, ou /srv dans l'image)

Exécute exactement ce que le démarrage de l'API faisait jusqu'ici, sans rien de plus :
  1. création des tables absentes (Base.metadata.create_all) — jamais de suppression ;
  2. réparation idempotente du schéma (`_reparer_schema_sync`, désactivable par AUTO_MIGRATION=0) ;
  3. ajout des colonnes récentes (`_migrer_colonnes`, ALTER TABLE … ADD COLUMN idempotents) ;
  4. table `documents` des routeurs /api/copilote (`lib.db.ensure_tables`).
Puis vérifie que toutes les tables attendues existent. Code de sortie 1 sinon.

Pourquoi une commande à part : en production, plusieurs instances démarrent en même temps ; les
migrations doivent passer UNE fois, avant le trafic (pré-déploiement Railway, ou service « migrations »
de Docker Compose). Le démarrage de l'API les rejoue aussi, sans effet puisque tout est idempotent.
Étape suivante (ADR-001, lot 9) : migrations versionnées Alembic dans bases_de_donnees/migrations/.
"""
import asyncio
import os
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for _p in (RACINE, os.path.join(RACINE, "backend", "zayado-backend")):
    if _p not in sys.path:
        sys.path.insert(0, _p)


async def migrer() -> dict:
    import server
    from lib.db import ensure_tables, metadata as meta_documents
    from sqlalchemy import inspect

    async with server.engine.begin() as conn:
        await conn.run_sync(server.Base.metadata.create_all)
    if os.environ.get("AUTO_MIGRATION", "1") != "0":
        async with server.engine.begin() as conn:
            await conn.run_sync(server._reparer_schema_sync)
    await server._migrer_colonnes()
    await ensure_tables()

    attendues = set(server.Base.metadata.tables) | set(meta_documents.tables)
    async with server.engine.connect() as conn:
        presentes = set(await conn.run_sync(lambda c: inspect(c).get_table_names()))
    return {"attendues": len(attendues), "presentes": len(attendues & presentes),
            "manquantes": sorted(attendues - presentes)}


def main() -> int:
    r = asyncio.run(migrer())
    print(f"Migrations : {r['presentes']}/{r['attendues']} tables présentes.", flush=True)
    if r["manquantes"]:
        print("Tables manquantes :", ", ".join(r["manquantes"]), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
