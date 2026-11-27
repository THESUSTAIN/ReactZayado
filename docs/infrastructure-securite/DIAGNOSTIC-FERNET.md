# Diagnostic FERNET_KEY — procédure en lecture seule

Statut : **script prêt, non exécuté en production** (Claude n'a aucun accès à Railway ni à la base Hostinger).
Script : `infrastructure_securite/securite/diagnostic_fernet.py` — tests : `backend/zayado-backend/tests/test_diagnostic_fernet.py` (6/6 OK).

## Ce que le script garantit

| Exigence | Mise en œuvre |
|---|---|
| Lecture seule MariaDB | `SET SESSION TRANSACTION READ ONLY` + `START TRANSACTION READ ONLY` ; toute requête autre que `SELECT` est refusée par le script avant envoi ; fin par `ROLLBACK` |
| Aucune modification | aucune écriture, aucun DDL, aucun appel aux migrations ni au démarrage de l'application |
| Aucun secret affiché | ni valeur chiffrée/déchiffrée, ni clé, ni `DATABASE_URL`, ni message d'exception (seul le type d'erreur) |
| Clé inchangée | la clé est seulement lue dans `FERNET_KEY` ; aucune génération |
| Aucun export | sortie = compteurs par champ + empreinte courte de la clé |
| Aucun redémarrage / déploiement | exécuté comme commande ponctuelle, à côté de l'application |

Champs contrôlés : `user_connections.credentials_enc`, `user_connections.credentials` (ancienne colonne en clair),
`ent_membres.secu_chiffre`, documents `mollie_connect` (access / refresh) et `tunnel_paiement_reglages` (iban).

Classement : **déchiffrables**, **non déchiffrables** (jeton Fernet valide mais autre clé → alerte),
**en clair** (valeur stockée sans chiffrement, conséquence du repli de `_chiffrer`), **non vérifiables** (format inconnu, colonne absente), vides (ignorés).

Code retour : `0` tout déchiffrable · `2` au moins une valeur non déchiffrable · `1` diagnostic impossible.

## Exécution (par vous)

Option A — dans le conteneur Railway en cours (aucun redéploiement) : l'image en production est antérieure au script,
on l'envoie donc par l'entrée standard :

```bash
railway link            # choisir le projet et l'environnement production
railway ssh --service <service-backend> -- python3 - < infrastructure_securite/securite/diagnostic_fernet.py
```

Option B — depuis votre poste avec les variables Railway injectées (nécessite que la base Hostinger accepte votre IP dans « MySQL distant ») :

```bash
railway run python infrastructure_securite/securite/diagnostic_fernet.py
```

Ajoutez `--json` pour un rapport machine. Ne collez jamais la sortie de `railway variables`.

## Vérifier que la clé du futur hébergement est identique

1. Sur Railway : `... diagnostic_fernet.py --empreinte-seulement` → empreinte SHA‑256 tronquée (16 caractères, non réversible).
2. Recopiez `FERNET_KEY` depuis l'interface Railway vers votre gestionnaire de mots de passe (copie de secours hors ligne).
3. Sur le serveur Hostinger, une fois le `.env` rempli : `... diagnostic_fernet.py --comparer <empreinte>` → `IDENTIQUE` attendu (code 0), sinon code 2.
4. Relancer le diagnostic complet sur Hostinger avant la bascule : les compteurs doivent être strictement égaux à ceux de Railway.

## Tableau de résultats à remplir

| Champ | Déchiffrables | Non déchiffrables | En clair | Non vérifiables |
|---|---|---|---|---|
| user_connections.credentials_enc | | | | |
| user_connections.credentials (ancien) | | | | |
| ent_membres.secu_chiffre | | | | |
| mollie_connect (access/refresh) | | | | |
| tunnel_paiement_reglages (iban) | | | | |
| Empreinte clé Railway | | | | |

Règle : si une seule valeur est **non déchiffrable**, ou si la clé est absente, la migration et tout chantier paiement restent suspendus.
Les valeurs **en clair** ne bloquent pas la migration ; leur rechiffrement sera une opération séparée, soumise à validation.
