# Zayado Entreprise (entreprise.zayado.net) — build Vite servi par nginx, qui relaie /api vers le backend.
# Contexte de build = RACINE DU DÉPÔT :  docker build -f frontend/zayado-entreprise/Dockerfile -t zayado-entreprise .
# Copie UNIQUEMENT cette application et les paquets sans interface (frontend/paquets) : aucune autre application.
FROM node:20-bookworm-slim AS build
WORKDIR /app/zayado-entreprise
COPY frontend/zayado-entreprise/package.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY frontend/paquets/ /app/paquets/
COPY frontend/zayado-entreprise/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/zayado-entreprise/nginx.conf /etc/nginx/templates/default.conf.template
COPY frontend/zayado-entreprise/docker-entrypoint.d/05-backend-default.envsh /docker-entrypoint.d/05-backend-default.envsh
COPY frontend/zayado-entreprise/docker-entrypoint.d/10-config.envsh /docker-entrypoint.d/10-config.envsh
RUN chmod +x /docker-entrypoint.d/*.envsh
COPY --from=build /app/zayado-entreprise/dist /usr/share/nginx/html
ENV PORT=80 NGINX_ENVSUBST_FILTER="PORT|BACKEND_URL|NGINX_RESOLVER"
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/" || exit 1
