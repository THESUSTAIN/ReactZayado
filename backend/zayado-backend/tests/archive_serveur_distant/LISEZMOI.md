# Anciens tests (archivés)

Ces tests appelaient un serveur en ligne (ancienne URL de préproduction « kairos »,
comptes de démo sara@zayado.fr, test.analyse@zayado.local…). Ils échouaient hors de
cet environnement (71 faux négatifs). Ils sont gardés pour mémoire mais ne sont plus
lancés par défaut.

Pour les relancer contre un serveur réel :
`ZAYADO_LIVE_TESTS=1 ZAYADO_BACKEND_URL=https://… pytest tests/archive_serveur_distant`

La suite à jour est dans `backend/tests/` (tests autonomes, sans serveur ni réseau).

## Ajout du 2026-11-17 (ADR-001, lot 2)

Quatre fichiers déplacés depuis `tests/`. Ils appelaient un serveur en ligne (`localhost:8001` ou
`ZAYADO_BACKEND_URL`) et échouaient donc toujours dans la suite autonome (17 échecs habituels) :
`test_leads_aimants.py`, `test_tscheck_pilotage_imports.py`, `test_tscheck_radar_entreprise_validation.py`,
`test_tscheck_copilote_bienvenue.py`.
À réécrire en tests autonomes (TestClient) pour couvrir à nouveau `/api/leads`, les imports bancaires
du Pilotage, la fiche entreprise du Radar et la bienvenue du Copilote.
