# Vitrine marketplace Zayado (Next.js, template Martfury) — contexte de build : RACINE DU DÉPÔT.
#   docker build -f frontend/zayado-marketplace/Dockerfile .
# Variables d'exécution : PORT (8080 par défaut), BACKEND_URL (adresse interne de l'API, ex.
# http://${{Backend.RAILWAY_PRIVATE_DOMAIN}}:8001). Variables de build (NEXT_PUBLIC_*) : adresses publiques.
# Même méthode que zayado-frontend (Debian + yarn, long délai réseau) : npm ci se bloquait sous Docker Desktop
# (« Exit handler never called »). yarn.lock = versions testées (Next 15.5.21, React 19.2.8, antd 6.5.1).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY frontend/zayado-marketplace/package.json frontend/zayado-marketplace/yarn.lock ./
# Pas de « RUN --mount=type=cache » : Railway refuse un cache sans id « s/<id du service>-… » (id propre à chaque
# service, donc inutilisable dans un Dockerfile partagé entre local et Railway). Le cache de couches Docker suffit.
RUN yarn install --frozen-lockfile --non-interactive --network-timeout 600000 && yarn cache clean

FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL=https://marketplace.zayado.net
ARG NEXT_PUBLIC_URL_APP=https://app.zayado.net
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_URL_APP=$NEXT_PUBLIC_URL_APP \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/zayado-marketplace/ ./
RUN yarn build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
