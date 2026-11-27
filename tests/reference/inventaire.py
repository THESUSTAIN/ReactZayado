"""Inventaire de référence de ReactZayado : ce qui ne doit JAMAIS disparaître pendant la migration.

Produit, à partir du code réellement chargé (et non de la documentation) :
  routes.json        653 routes : méthodes, chemin, module, accès (public / connecté / rôles)
  tables.json        107 tables : colonnes (type, nullabilité, clé), index, contexte et application propriétaires
  modules.json       modules métier : contexte, application, symboles publiés
  integrations.json  variables d'environnement lues par le backend, le frontend et le service WhatsApp

Usage (depuis la racine du dépôt) :
  python tests/reference/inventaire.py --verifier      compare au référentiel (code de sortie 1 si écart)
  python tests/reference/inventaire.py --mettre-a-jour  ÉCRASE le référentiel (seulement pour un changement voulu et documenté)
"""
import json
import os
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
REFERENCE = Path(__file__).resolve().parent
BACKEND = RACINE / "backend" / "zayado-backend"


def _charger_backend():
    os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:////tmp/inventaire_reference.db")
    os.environ.setdefault("JWT_SECRET", "inventaire-" + "x" * 40)
    for p in (str(RACINE), str(BACKEND)):
        if p not in sys.path:
            sys.path.insert(0, p)
    import server  # noqa: F401 — installe tous les modules
    return server


def _roles(route) -> list:
    """Rôles exigés par les dépendances de la route (exiger_role(...) ou garde admin d'un routeur)."""
    trouves, pile = set(), [route.dependant]
    while pile:
        d = pile.pop()
        appel = getattr(d, "call", None)
        if appel is not None:
            nom = getattr(appel, "__qualname__", "")
            if "exiger_role" in nom and getattr(appel, "__closure__", None):
                for cellule in appel.__closure__:
                    v = cellule.cell_contents
                    if isinstance(v, tuple) and all(isinstance(x, str) for x in v):
                        trouves.update(v)
            elif nom.endswith("_admin") or nom == "_admin":
                trouves.add("admin")
        pile.extend(getattr(d, "dependencies", []))
    return sorted(trouves)


def construire() -> dict:
    srv = _charger_backend()
    import modules_registre as R

    routes = []
    for r in srv.app.routes:
        chemin = getattr(r, "path", "")
        methodes = sorted(getattr(r, "methods", []) or [])
        acces = "public" if (not chemin.startswith("/api") or srv._route_publique(chemin)) else "connecte"
        entree = {"methodes": methodes, "chemin": chemin, "acces": acces}
        if hasattr(r, "dependant"):
            entree["module"] = getattr(r.endpoint, "__module__", "")
            roles = _roles(r)
            if roles:
                entree["roles"] = roles
        routes.append(entree)
    routes.sort(key=lambda x: (x["chemin"], ",".join(x["methodes"])))

    base = srv.Base
    ctx_module = {m.module: m.contexte for m in R.MODULES}
    proprio = {}
    for mp in base.registry.mappers:
        mod = mp.class_.__module__
        ctx = R.CONTEXTE_DES_TABLES_DU_NOYAU.get(mp.local_table.name) if mod == "server" else ctx_module.get(mod)
        proprio[mp.local_table.name] = (ctx, R.APPLICATION_DU_CONTEXTE.get(ctx))
    tables = {}
    for nom, t in sorted(base.metadata.tables.items()):
        ctx, app = proprio.get(nom, (None, None))
        tables[nom] = {
            "contexte": ctx, "application": app,
            "colonnes": {c.name: {"type": str(c.type), "nullable": bool(c.nullable), "cle": bool(c.primary_key)}
                         for c in t.columns},
            "index": sorted(i.name or "" for i in t.indexes),
        }
    from lib.db import metadata as meta_docs
    for nom, t in meta_docs.tables.items():
        tables[nom] = {"contexte": "pilotage_perso", "application": "visionact",
                       "colonnes": {c.name: {"type": str(c.type), "nullable": bool(c.nullable), "cle": bool(c.primary_key)}
                                    for c in t.columns},
                       "index": sorted(i.name or "" for i in t.indexes)}

    modules = {m.module: {"contexte": m.contexte, "application": R.APPLICATION_DU_CONTEXTE[m.contexte],
                          "publie": list(R.SYMBOLES_PUBLIES.get(m.module, ()))} for m in R.MODULES}

    motifs = {
        "backend": (BACKEND, "*.py", r"os\.(?:environ(?:\.get)?\(|environ\[|getenv\()\s*[\"']([A-Z][A-Z0-9_]{2,})"),
        "frontend": (RACINE / "frontend" / "zayado-frontend" / "src", "*.*", r"(?:import\.meta\.env|process\.env)\.([A-Z][A-Z0-9_]{2,})"),
        "whatsapp": (None, None, r"process\.env\.([A-Z][A-Z0-9_]{2,})"),
    }
    integrations = {}
    for cle, (dossier, glob, motif) in motifs.items():
        noms = set()
        if cle == "backend":
            # Tout le code Python servi par les backends, où qu'il ait été déplacé (architecture cible).
            for racine in ("backend", "services_partages", "services_externes", "visionact", "bases_de_donnees"):
                for f in (RACINE / racine).rglob("*.py") if (RACINE / racine).exists() else ():
                    if "tests" not in f.relative_to(RACINE).parts and "node_modules" not in f.parts:
                        noms.update(re.findall(motif, f.read_text(encoding="utf-8", errors="ignore")))
        elif dossier is None:
            for f in RACINE.glob("**/server.js"):
                if "node_modules" not in f.parts and "whatsapp" in str(f).lower():
                    noms.update(re.findall(motif, f.read_text(encoding="utf-8")))
        else:
            for f in dossier.rglob(glob):
                if "node_modules" in f.parts or "tests" in f.parts or f.suffix not in (".py", ".ts", ".tsx", ".js", ".jsx"):
                    continue
                noms.update(re.findall(motif, f.read_text(encoding="utf-8", errors="ignore")))
        integrations[cle] = sorted(noms)
    return {"routes": routes, "tables": tables, "modules": modules, "integrations": integrations}


FICHIERS = {"routes": "routes.json", "tables": "tables.json", "modules": "modules.json", "integrations": "integrations.json"}


def comparer(actuel: dict) -> list:
    ecarts = []
    for cle, fichier in FICHIERS.items():
        ref = json.loads((REFERENCE / fichier).read_text(encoding="utf-8"))
        if cle == "routes":
            cle_r = lambda x: (x["chemin"], tuple(x["methodes"]))  # noqa: E731
            a, b = {cle_r(x): x for x in ref}, {cle_r(x): x for x in actuel[cle]}
            ecarts += [f"route disparue : {' '.join(k[1])} {k[0]}" for k in a.keys() - b.keys()]
            ecarts += [f"route ajoutée : {' '.join(k[1])} {k[0]}" for k in b.keys() - a.keys()]
            for k in a.keys() & b.keys():
                for champ in ("acces", "roles"):
                    if a[k].get(champ) != b[k].get(champ):
                        ecarts.append(f"permission modifiée ({champ}) : {k[0]} {a[k].get(champ)} → {b[k].get(champ)}")
        elif cle == "tables":
            ecarts += [f"table disparue : {t}" for t in ref.keys() - actuel[cle].keys()]
            ecarts += [f"table ajoutée : {t}" for t in actuel[cle].keys() - ref.keys()]
            for t in ref.keys() & actuel[cle].keys():
                if ref[t]["colonnes"] != actuel[cle][t]["colonnes"]:
                    ecarts.append(f"colonnes modifiées : {t}")
                if ref[t]["index"] != actuel[cle][t]["index"]:
                    ecarts.append(f"index modifiés : {t}")
        elif cle == "modules":
            ecarts += [f"module disparu : {m}" for m in ref.keys() - actuel[cle].keys()]
            for m in ref.keys() & actuel[cle].keys():
                if set(ref[m]["publie"]) - set(actuel[cle][m]["publie"]):
                    ecarts.append(f"symboles publiés perdus par {m} : {sorted(set(ref[m]['publie']) - set(actuel[cle][m]['publie']))}")
        else:
            for appli, noms in ref.items():
                perdus = set(noms) - set(actuel[cle].get(appli, []))
                if perdus:
                    ecarts.append(f"intégration plus lue ({appli}) : {sorted(perdus)}")
    return ecarts


def ecrire(actuel: dict) -> None:
    for cle, fichier in FICHIERS.items():
        (REFERENCE / fichier).write_text(json.dumps(actuel[cle], ensure_ascii=False, indent=1, sort_keys=True) + "\n",
                                         encoding="utf-8", newline="\n")


if __name__ == "__main__":
    inv = construire()
    print(f"{len(inv['routes'])} routes, {len(inv['tables'])} tables (dont `documents`), {len(inv['modules'])} modules")
    if "--mettre-a-jour" in sys.argv:
        ecrire(inv)
        print("Référentiel écrit dans", REFERENCE)
    else:
        e = comparer(inv)
        print("\n".join(e) if e else "Identique au référentiel.")
        sys.exit(1 if e else 0)
