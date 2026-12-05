# Tester l'application en local avec Docker Desktop (Windows)

Base locale : copie de l'export Hostinger `bases_de_donnees/schemas/archives/u143413726_zayado_ai.sql`
(MariaDB 11.8, 27/09/2026, 277 tables dont 46 de l'application). Au premier démarrage, la commande de
migration crée les 62 tables plus récentes (vides) et ajoute les colonnes manquantes. **Elle ne supprime
rien.**

> ⚠️ **Données réelles.** L'export contient de vrais comptes et de vraies adresses e-mail. Il est ignoré
> par Git et exclu des images Docker. En local : aucune clé de fournisseur de production (voir étape 2),
> et tâches de fond coupées (par défaut).

## Démarrage en une commande (recommandé)

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1
```

Le script crée le `.env` s'il manque, **teste réellement les ports sur votre PC** (Windows et Hyper-V réservent
des plages de ports, ce qui donne l'erreur « socket interdit par ses autorisations ») et en choisit d'autres si
besoin (`PORT_APP`, `PORT_API` dans le `.env`). Il importe ensuite l'export au premier démarrage, attend que
l'application réponde et l'ouvre dans le navigateur. Options : `-Reconstruire` (images), `-SansImport` (base vide).

Les étapes ci-dessous détaillent la même chose à la main.

## 0. Prérequis

- Docker Desktop (moteur WSL 2), 8 Go de mémoire conseillés, environ 6 Go de disque libre.
- Ports libres : **3306** (base), **8001** (API), **8080** (application), **8025** (e-mails). Arrêtez XAMPP, WAMP ou un MySQL local.

## 1. Ouvrir un terminal dans le dépôt

```powershell
cd C:\Users\dialr\PERSO\DOCKER\ReactZayado
```

## 2. Créer le fichier `.env` local (jamais versionné)

Créez `infrastructure_securite\docker\.env` avec **seulement** ce contenu :

```ini
ENV=dev
REQUIRE_AUTH=1
JWT_SECRET=<64 caractères aléatoires>
# Optionnel : compte administrateur local (créé, ou promu si l'e-mail existe dans l'export)
ADMIN_EMAIL=votre.email@exemple.fr
ADMIN_PASSWORD=<mot de passe local>
# Optionnel : IA réelle (le Copilote répond sinon en mode repli)
MAMMOTH_API_KEY=
# Laisser à 0 avec une copie de la base réelle
TACHES_DE_FOND_LOCALES=0
```

Générer `JWT_SECRET` :

```powershell
[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
```

**Bac à sable local (automatique, `ENV=dev`)** : même si une clé Brevo, Telegram ou VAPID se trouve dans le
`.env` ou dans la copie de la base, **aucun e-mail, message Telegram ni notification push ne part** :
- les e-mails (Brevo et relais Emergent) sont remis à **Mailpit**, consultable sur http://localhost:8025 ;
- les autres écritures Brevo (contacts, campagnes), Telegram et push reçoivent une réponse simulée ;
- l'IA, Mollie en mode test et les autres services ne sont pas touchés.
`ENVOIS_REELS=1` désactive ce garde-fou : jamais avec une copie de la base réelle.

**Fichiers téléversés** (mur d'Élan, carrousel de connexion) : enregistrés sur le disque local (volume
`fichiers_locaux`), sans clé Emergent. Pour utiliser le stockage de production : `STOCKAGE_FICHIERS=emergent`.
Les images de l'export restent sur le stockage Emergent : sans clé, elles ne s'affichent pas en local.

**Ne mettez quand même PAS en local** :
- les clés Mollie *live* : seulement une clé `test_...` pour tester le paiement. Mollie doit joindre l'adresse
  de webhook, construite sur `PUBLIC_FRONTEND_URL` : pour un paiement de bout en bout, exposer l'application par
  un tunnel HTTPS (ex. `cloudflared tunnel --url http://localhost:8080`) et mettre cette adresse dans
  `PUBLIC_FRONTEND_URL` et `CORS_ORIGINS` du `.env` ;
- `BACKEND_PUBLIC_URL` : l'appel Telegram est simulé, mais les retours OAuth viseraient cette adresse ;
- la `FERNET_KEY` de production : inutile en local, et la copie la plus sûre reste celle du gestionnaire de mots de passe.

## 3. Construire et démarrer, avec import de l'export

```powershell
docker compose -f infrastructure_securite/docker/compose.dev.yml -f infrastructure_securite/docker/compose.dump-local.yml up --build
```

Premier démarrage, dans cet ordre (5 à 20 minutes) :
1. construction des images `zayado-api` et `zayado-frontend` ;
2. `mysql` (MariaDB 11.8) importe l'export (31 Mo, 1 à 5 minutes) puis devient « healthy » ;
3. `migrations` affiche **`119/119 tables présentes`** puis s'arrête (code 0) ;
4. `zayado-api` démarre, puis `zayado-frontend`.

L'import n'a lieu qu'**une fois** : les démarrages suivants réutilisent la base (volume `mysql_donnees`).

## 4. Vérifier

| Quoi | Où | Attendu |
|---|---|---|
| Application | http://localhost:8080 | page de connexion |
| API | http://localhost:8001/api/ | réponse JSON |
| Nouvelle application Entreprise | http://localhost:8092 | Ton entreprise + version Entreprise des fonctionnalités Pro ; l'ancienne reste sur l'application `/entreprise` |
| Nouvelle administration | http://localhost:8091 | connexion commune puis console (compte admin) ; l'ancienne reste sur l'application `/admin` |
| E-mails envoyés | http://localhost:8025 | boîte Mailpit (inscription, mot de passe oublié, invitations…) |
| Migrations | `docker compose -f infrastructure_securite/docker/compose.dev.yml logs migrations` | `119/119 tables présentes` |
| État | `docker compose -f infrastructure_securite/docker/compose.dev.yml ps` | `mysql`, `zayado-api`, `zayado-frontend` : *healthy* |

Connexion : avec un compte de l'export (mêmes mots de passe qu'en septembre), ou avec `ADMIN_EMAIL` /
`ADMIN_PASSWORD` (étape 2), qui ont aussi accès à `/admin`.

Base de données : client SQL (HeidiSQL, DBeaver) sur `127.0.0.1:3306`, base `zayado`, utilisateur
`zayado` / `zayado-dev` (ou `root` / `root-dev`).

## 5. Travailler au quotidien

```powershell
# Démarrer (sans reconstruire) / arrêter
docker compose -f infrastructure_securite/docker/compose.dev.yml -f infrastructure_securite/docker/compose.dump-local.yml up -d
docker compose -f infrastructure_securite/docker/compose.dev.yml down

# Journaux en direct de l'API
docker compose -f infrastructure_securite/docker/compose.dev.yml logs -f zayado-api

# Repartir de zéro et RÉIMPORTER l'export (efface la base locale)
docker compose -f infrastructure_securite/docker/compose.dev.yml -f infrastructure_securite/docker/compose.dump-local.yml down -v
docker compose -f infrastructure_securite/docker/compose.dev.yml -f infrastructure_securite/docker/compose.dump-local.yml up --build
```

- Le code du backend est monté dans le conteneur. Si une modification n'est pas prise en compte
  (la détection de fichiers marche mal sous Windows) : `docker compose ... restart zayado-api`.
- Le frontend est construit dans l'image : après une modification, `up --build zayado-frontend`.
  Pour du rechargement instantané, voir le dernier point ci-dessous.

## 6. Problèmes connus

| Symptôme | Cause | Solution |
|---|---|---|
| `mysql` reste *starting* plusieurs minutes | import de l'export en cours | attendre (`logs -f mysql`) |
| `port is already allocated` | 3306, 8001 ou 8080 déjà pris | arrêter le service local qui l'occupe |
| `bind: Une tentative d'accès à un socket de manière interdite…` | port **réservé par Windows** (Hyper-V/WSL) | `PORT_APP=8090` (ou un autre port) dans le `.env`, ou lancer `demarrer-local.ps1`, qui choisit seul. Plages réservées : `netsh interface ipv4 show excludedportrange protocol=tcp` |
| Échec de `yarn build` dans l'image frontend | pas de `yarn.lock` : des versions récentes de dépendances peuvent casser la compilation | lancer le frontend hors Docker : `cd frontend/zayado-frontend`, `yarn install`, `yarn dev`, puis http://localhost:3000 (Vite redirige `/api` vers l'API sur le port 8001) |
| nginx : `05-backend-default.envsh: not found` | fins de ligne Windows (CRLF) dans le script | `git add --renormalize .` (le `.gitattributes` impose LF), puis reconstruire |
| Erreur d'import SQL (collation) | conteneur MySQL au lieu de MariaDB | vérifier que `mysql` utilise l'image `mariadb:11.8` |
| WhatsApp | service non démarré par défaut | `--profile whatsapp` (Chromium, lourd) |
