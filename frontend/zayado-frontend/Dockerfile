# Frontend Zayado — build Vite + TypeScript, servi par nginx (qui proxyfie /api vers l'API privée).
# Contexte de build = RACINE DU DÉPÔT :  docker build -f frontend/zayado-frontend/Dockerfile -t zayado-frontend .
FROM node:20-bookworm-slim AS build
WORKDIR /app
# Plugins de prévisualisation Emergent : jamais dans le build de production.
ENV DISABLE_VISUAL_EDITS=true DISABLE_EMERGENT_OVERLAY=true DISABLE_HOT_RELOAD=true
COPY frontend/zayado-frontend/package.json frontend/zayado-frontend/yarn.lock* ./
RUN yarn install --network-timeout 600000
COPY frontend/zayado-frontend/ ./
RUN yarn build

FROM nginx:1.27-alpine
# nginx.conf utilise ${PORT}, ${BACKEND_URL}, ${NGINX_RESOLVER} (envsubst de l'image officielle).
COPY frontend/zayado-frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY frontend/zayado-frontend/docker-entrypoint.d/05-backend-default.envsh /docker-entrypoint.d/05-backend-default.envsh
RUN chmod +x /docker-entrypoint.d/05-backend-default.envsh
COPY --from=build /app/dist /usr/share/nginx/html
ENV PORT=80 NGINX_ENVSUBST_FILTER="PORT|BACKEND_URL|NGINX_RESOLVER"
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/" || exit 1
