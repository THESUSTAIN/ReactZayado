# 04 — Bases de données

| Base | Où | Usage |
|---|---|---|
| **MySQL production** | Railway, variable `DATABASE_URL` du service backend | Zayado + VisionAct (une seule base aujourd'hui) |
| SQLite locale | `backend/kairos.db` (non suivie par Git) | Développement (repli si `DATABASE_URL` absente) |
| SQLite temporaire | créée par `backend/tests/conftest.py` | Tests |

- Connexion : `backend/socle/db.py` (moteur, sessions, base déclarative).
- Schéma : `create_all` au démarrage + réparations idempotentes (`server.py`, `_reparer_schema_sync`,
  `_migrer_colonnes`). Pas d'outil de migration versionné : c'est le lot 9 de l'ADR-001 (Alembic).
- **Inventaire par application** : [INVENTAIRE-TABLES.md](INVENTAIRE-TABLES.md), généré par
  `outils_dev/cartographie.py`.

À surveiller :
- La table `documents` des routeurs `/api/copilote` contient des collections qui portent le même nom
  que des tables SQL (`radar_signaux`, `radar_prospects`, `vision_checkins`). Il faut choisir une seule
  source de vérité avant de séparer la base VisionAct.
- Aucune sauvegarde n'est organisée depuis le dépôt (voir 07).
