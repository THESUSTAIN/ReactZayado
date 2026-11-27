# Zayado Administration (admin.zayado.net) — build Vite servi par nginx, qui relaie /api vers le backend.
# Contexte de build = RACINE DU DÉPÔT :  docker build -f frontend/zayado-admin/Dockerfile -t zayado-admin .
# Copie UNIQUEMENT cette application et les paquets sans interface (frontend/paquets) : aucune autre application.
FROM node:20-bookworm-slim AS build
WORKDIR /app/zayado-admin
COPY frontend/zayado-admin/package.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY frontend/paquets/ /app/paquets/
COPY frontend/zayado-admin/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/zayado-admin/nginx.conf /etc/nginx/templates/default.conf.template
COPY frontend/zayado-admin/docker-entrypoint.d/05-backend-default.envsh /docker-entrypoint.d/05-backend-default.envsh
COPY frontend/zayado-admin/docker-entrypoint.d/10-config.envsh /docker-entrypoint.d/10-config.envsh
RUN chmod +x /docker-entrypoint.d/*.envsh
COPY --from=build /app/zayado-admin/dist /usr/share/nginx/html
ENV PORT=80 NGINX_ENVSUBST_FILTER="PORT|BACKEND_URL|NGINX_RESOLVER"
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/" || exit 1
