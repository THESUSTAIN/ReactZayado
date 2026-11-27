# Service WhatsApp (whatsapp-web.js + Chromium) — adaptateur externe, appelé par l'API Zayado (secret partagé).
# Contexte de build = RACINE DU DÉPÔT :
#   docker build -f services_externes/whatsapp/service/Dockerfile -t zayado-whatsapp .
FROM node:20-bookworm-slim

ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ca-certificates \
    fonts-liberation \
    fonts-noto-color-emoji \
    dumb-init \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY services_externes/whatsapp/service/package*.json ./
RUN npm install --omit=dev
COPY services_externes/whatsapp/service/server.js ./server.js

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV WA_DATA_PATH=/data/.wwebjs_auth

# Railway monte le volume sur /data en appartenant à root : on reste root (Chromium tourne avec
# --no-sandbox, cf. server.js) et on crée le dossier de session AU DÉMARRAGE, après le montage.
RUN mkdir -p /data/.wwebjs_auth

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["sh", "-c", "mkdir -p \"$WA_DATA_PATH\" && exec node server.js"]
