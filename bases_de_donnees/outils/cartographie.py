"""Génère docs/bases-de-donnees/INVENTAIRE-TABLES.md depuis le code (jamais à la main).

Usage (depuis la racine du dépôt) : python bases_de_donnees/outils/cartographie.py
Source de vérité : modules_registre.py (contexte de chaque module, application de chaque contexte,
propriétaire des tables du noyau) + les modèles SQLAlchemy réellement déclarés + les collections
de la table `documents` utilisées par routers/ et lib/.
"""
import collections
import glob
import os
import re
import sys

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:////tmp/cartographie.db")
os.environ.setdefault("JWT_SECRET", "cartographie-" + "x" * 40)
RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [RACINE, os.path.join(RACINE, "backend", "zayado-backend")]
import server  # noqa: E402,F401 — installe les modules : toutes les tables sont déclarées
import modules_registre as R  # noqa: E402
from services_partages.socle.db import Base  # noqa: E402

ctx_module = {m.module: m.contexte for m in R.MODULES}
par_app = collections.defaultdict(lambda: collections.defaultdict(list))
for mp in sorted(Base.registry.mappers, key=lambda m: m.local_table.name):
    table, module = mp.local_table.name, mp.class_.__module__
    ctx = R.CONTEXTE_DES_TABLES_DU_NOYAU[table] if module == "server" else ctx_module[module]
    par_app[R.APPLICATION_DU_CONTEXTE[ctx]][ctx].append((table, f"{module}.py", mp.class_.__name__))

collections_doc = collections.defaultdict(set)
for f in glob.glob(os.path.join(RACINE, "backend", "zayado-backend", "routers", "*.py")) + glob.glob(os.path.join(RACINE, "backend", "zayado-backend", "lib", "*.py")):
    with open(f, encoding="utf-8") as fh:
        for nom in re.findall(r"\bdb\.([a-z_]+)\.(?:find|insert|update|delete|count|replace)", fh.read()):
            collections_doc[nom].add(os.path.basename(f)[:-3])
noms_sql = set(Base.metadata.tables)

L = ["# 04 — Bases de données : inventaire des tables par application", "",
     "> Fichier **généré** par `bases_de_donnees/outils/cartographie.py` : ne pas modifier à la main.",
     "> Le propriétaire de chaque table vient de `backend/zayado-backend/modules_registre.py` ; le garde-fou",
     "> `tests/test_architecture.py` échoue si une table n'a pas de propriétaire.", "",
     "Aujourd'hui **une seule base** sert Zayado et VisionAct : MySQL en production (`DATABASE_URL` sur Railway),",
     "SQLite en local (`backend/zayado-backend/kairos.db`) et en test. Les tables sont rangées ci-dessous par application",
     "propriétaire : c'est le découpage de la future séparation de la base VisionAct (ADR-001 §9).", ""]
total = sum(len(t) for c in par_app.values() for t in c.values())
L += [f"**{total} tables SQLAlchemy** + la table générique `documents` ({len(collections_doc)} collections).", ""]
for app in ("zayado", "visionact", "services_partages", "services_externes"):
    ctxs = par_app.get(app, {})
    n = sum(len(t) for t in ctxs.values())
    L += [f"## {R.APPLICATIONS[app]} — {n} tables", ""]
    for ctx in sorted(ctxs):
        L += [f"### `{ctx}` — {R.CONTEXTES[ctx]}", "", "| Table | Déclarée dans | Modèle |", "|---|---|---|"]
        L += [f"| `{t}` | `{f}` | `{c}` |" for t, f, c in ctxs[ctx]]
        L.append("")
L += ["## Table `documents` (stockage des routeurs `/api/copilote` — VisionAct)", "",
      "Une seule table SQL (`lib/db.py`) où chaque ligne porte une `collection`. Propriétaire : **VisionAct**",
      "(routeurs `routers/`), sauf les collections des tunnels et des paiements de tunnels, qui appartiennent au même",
      "VisionAct (tunnels créés par les utilisateurs).", "", "| Collection | Utilisée par | Homonyme d'une table SQL |", "|---|---|---|"]
L += [f"| `{c}` | {', '.join(sorted(u))} | {'**oui** — deux sources de vérité possibles' if c in noms_sql else ''} |"
      for c, u in sorted(collections_doc.items())]
L.append("")
sortie = os.path.join(RACINE, "docs", "bases-de-donnees", "INVENTAIRE-TABLES.md")
with open(sortie, "w", encoding="utf-8", newline="\r\n") as f:
    f.write("\n".join(L))
print(sortie, total, "tables")
