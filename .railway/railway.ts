/**
 * Railway — Infrastructure as Code du projet Zayado (remplace les railway.json, plus lus après le 2026-12-01).
 *
 * NON APPLIQUÉ. Prévisualiser seulement :   railway config plan --out railway-plan.json
 * Appliquer exige l'autorisation du propriétaire du projet (nouvelle plateforme, cf. docs/infrastructure-securite).
 *
 * Contexte de build = racine du dépôt pour tous les services (racine vide) ; le Dockerfile de chaque service
 * est désigné par la variable documentée RAILWAY_DOCKERFILE_PATH. Réseau privé : <service>.railway.internal.
 *
 * Non couverts par la référence IaC publiée (à régler dans le tableau de bord, puis vérifier avec `plan`) :
 *   - planification du service `sauvegardes` (cron « 15 2 * * * », UTC) ;
 *   - chemins surveillés (watch paths) par service ;
 *   - politique de redémarrage (ON_FAILURE, 10 tentatives) — les Dockerfiles portent un HEALTHCHECK.
 */
import { defineRailway, github, group, mysql, project, redis, service, volume } from "railway/iac";

const DEPOT = "THESUSTAIN/ReactZayado";

export default defineRailway((ctx) => {
  const prod = ctx.environment === "production";
  const source = github(DEPOT, { branch: "main" }); // staging : brancher une branche dédiée quand elle existera

  // Base Zayado. En production : restaurée depuis la dernière sauvegarde de l'ancien projet (plan de bascule).
  const db = mysql("MySQL");
  // Cache / verrous / file de travaux : branché à la phase 9 (une seule instance d'API d'ici là).
  const cache = redis("Redis");

  const urlBase =
    "mysql+aiomysql://${{MySQL.MYSQLUSER}}:${{MySQL.MYSQLPASSWORD}}@${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/${{MySQL.MYSQLDATABASE}}";

  const api = service("zayado-api", {
    source,
    preDeploy: "python -m bases_de_donnees.migrer",
    healthcheck: "/api/",
    healthcheckTimeout: 120,
    replicas: 1, // caches et limite de connexion en mémoire : 1 instance tant que Redis n'est pas branché
    env: {
      RAILWAY_DOCKERFILE_PATH: "backend/zayado-backend/Dockerfile",
      PORT: "8001",
      ENV: prod ? "production" : "staging",
      DATABASE_URL: urlBase,
      WA_SERVICE_URL: "http://${{whatsapp.RAILWAY_PRIVATE_DOMAIN}}:3000",
      // Rôle « api » : aucune tâche de fond (elles tournent dans zayado-worker).
      RUN_CRONS: "0",
      RAPPELS_ABONNEMENT: "0",
      VISION_WEEKLY_EMAIL: "0",
      // Secrets (JWT_SECRET, FERNET_KEY, MOLLIE_*, BREVO_*, SHOPIFY_*…) : saisis dans Railway, jamais ici.
    },
  });

  const worker = service("zayado-worker", {
    source,
    healthcheck: "/api/",
    healthcheckTimeout: 120,
    replicas: 1, // UNE seule instance : sinon chaque tâche de fond s'exécute en double
    env: {
      RAILWAY_DOCKERFILE_PATH: "backend/zayado-backend/Dockerfile",
      PORT: "8002",
      ENV: prod ? "production" : "staging",
      DATABASE_URL: urlBase,
      WA_SERVICE_URL: "http://${{whatsapp.RAILWAY_PRIVATE_DOMAIN}}:3000",
      RUN_CRONS: "1",
      RAPPELS_ABONNEMENT: "1",
      VISION_WEEKLY_EMAIL: "1",
    },
  });

  const frontend = service("zayado-frontend", {
    source,
    healthcheck: "/",
    healthcheckTimeout: 60,
    env: {
      RAILWAY_DOCKERFILE_PATH: "frontend/zayado-frontend/Dockerfile",
      BACKEND_URL: "http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001",
    },
    // VisionAct garde app.zayado.net (PWA, abonnements push et sessions liés à ce domaine).
    domains: prod ? ["app.zayado.net"] : [],
  });

  // Administration (admin.zayado.net) — application indépendante, même backend (docs/architecture/SEPARATION-FRONTENDS.md).
  // Domaine NON attribué tant que la recette n'est pas validée : tester sur le domaine Railway provisoire, avec
  // URL_ESPACE_ADMIN=<ce domaine provisoire> sur zayado-api (sans BASCULE_ESPACES : rien ne change pour les
  // utilisateurs). Après validation : domains: ["admin.zayado.net"], URL_ESPACE_ADMIN=https://admin.zayado.net,
  // puis BASCULE_ESPACES=admin sur zayado-api (app.zayado.net/admin renvoie alors vers admin.zayado.net).
  const admin = service("zayado-admin", {
    source,
    healthcheck: "/",
    healthcheckTimeout: 60,
    env: {
      RAILWAY_DOCKERFILE_PATH: "frontend/zayado-admin/Dockerfile",
      BACKEND_URL: "http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001",
      URL_ESPACE_APP: "https://app.zayado.net",
    },
    domains: [],
  });

  // Entreprise (entreprise.zayado.net) — « Ton entreprise » + version Entreprise des fonctionnalités Pro. Même règle :
  // aucun domaine avant validation ; test sur le domaine provisoire avec URL_ESPACE_ENTREPRISE sur zayado-api ;
  // après validation : domains: ["entreprise.zayado.net"], puis « entreprise » dans BASCULE_ESPACES.
  const entreprise = service("zayado-entreprise", {
    source,
    healthcheck: "/",
    healthcheckTimeout: 60,
    env: {
      RAILWAY_DOCKERFILE_PATH: "frontend/zayado-entreprise/Dockerfile",
      BACKEND_URL: "http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001",
      URL_ESPACE_APP: "https://app.zayado.net",
    },
    domains: [],
  });

  // Marketplace (marketplace.zayado.net) — vitrine Next.js 15 en sortie « standalone » (node server.js), même backend.
  // /api/* est relayé à l'exécution vers BACKEND_URL (réseau privé) : aucun CORS, cookies sur le domaine de la vitrine.
  // NEXT_PUBLIC_* sont figées AU BUILD (ARG du Dockerfile) : les changer impose de reconstruire.
  // Pas de volume : les médias sont téléversés par l'API (stockage de l'API), la vitrine n'écrit rien sur disque.
  // 1 instance : le cache Next du Page Builder (revalidateTag après publication) est local à chaque instance.
  // Domaine NON attribué avant recette (domaine Railway provisoire, avec MARKETPLACE_URL=<ce domaine> sur l'API).
  const marketplace = service("zayado-marketplace", {
    source,
    healthcheck: "/",
    healthcheckTimeout: 60,
    replicas: 1,
    env: {
      RAILWAY_DOCKERFILE_PATH: "frontend/zayado-marketplace/Dockerfile",
      PORT: "8080",
      BACKEND_URL: "http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001",
      NEXT_PUBLIC_SITE_URL: "https://marketplace.zayado.net",
      NEXT_PUBLIC_URL_APP: "https://app.zayado.net",
    },
    domains: [],
  });

  const sessionWhatsapp = volume("whatsapp-session", { sizeMB: 1024 });
  const whatsapp = service("whatsapp", {
    source,
    healthcheck: "/health",
    healthcheckTimeout: 120,
    volumeMounts: { "/data": sessionWhatsapp },
    env: {
      RAILWAY_DOCKERFILE_PATH: "services_externes/whatsapp/service/Dockerfile",
      PORT: "3000",
      BACKEND_URL: "http://${{zayado-api.RAILWAY_PRIVATE_DOMAIN}}:8001",
      // WA_SERVICE_SECRET : même valeur que sur zayado-api, saisie dans Railway.
    },
  });

  const sauvegardes = service("sauvegardes", {
    source,
    start: "python3 -m bases_de_donnees.sauvegardes.sauvegarde sauvegarder",
    env: {
      RAILWAY_DOCKERFILE_PATH: "bases_de_donnees/sauvegardes/Dockerfile",
      MYSQL_HOST: "${{MySQL.MYSQLHOST}}",
      MYSQL_PORT: "${{MySQL.MYSQLPORT}}",
      MYSQL_USER: "${{MySQL.MYSQLUSER}}",
      MYSQL_PASSWORD: "${{MySQL.MYSQLPASSWORD}}",
      MYSQL_DATABASE: "${{MySQL.MYSQLDATABASE}}",
      S3_PREFIXE: prod ? "production/mysql" : "staging/mysql",
      // S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY : saisis dans Railway.
    },
  });

  return project("zayado-plateforme", {
    resources: [
      group("Données", [db, cache, sauvegardes]),
      group("Zayado", [api, worker, frontend, admin, entreprise, marketplace]),
      group("Services externes", [whatsapp]),
      sessionWhatsapp,
    ],
  });
});
