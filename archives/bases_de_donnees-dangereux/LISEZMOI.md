# Scripts SQL dangereux archivés (2026-11-18)

| Fichier | Pourquoi archivé |
|---|---|
| `nettoyage_hostinger.sql` (ex-`backend/`) | Écrit en octobre 2026 pour une base de **43** tables applicatives : il génère des `DROP TABLE` pour toute table absente de cette liste. L application en compte aujourd hui **107** : exécuté maintenant, il proposerait de supprimer 64 tables en service. **Ne jamais l exécuter.** Schéma à jour : `bases_de_donnees/schemas/zayado_schema_mysql.sql`. |
