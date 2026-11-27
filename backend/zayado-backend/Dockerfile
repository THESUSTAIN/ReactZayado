# API Zayado — FastAPI (Modular Monolith). Même image pour le rôle « api » et le rôle « worker ».
# Contexte de build = RACINE DU DÉPÔT : l'image embarque backend/zayado-backend/, services_partages/, services_externes/paiement/ et bases_de_donnees/.
#   docker build -f backend/zayado-backend/Dockerfile -t zayado-api .
# Aucun secret dans l'image : toutes les clés arrivent par les variables d'environnement du conteneur.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/srv:/srv/backend/zayado-backend \
    PORT=8001

WORKDIR /srv

# Dépendances d'abord (couche mise en cache tant que requirements.txt ne change pas).
COPY backend/zayado-backend/requirements.txt backend/zayado-backend/requirements.txt
RUN pip install -r backend/zayado-backend/requirements.txt \
      --extra-index-url https://d33sy5i8bnduwe.cloudfront.net/simple/

COPY services_partages/ services_partages/
# Connecteurs Python des fournisseurs (paiements Mollie / Stripe). Pas services_externes/whatsapp (service Node à part).
COPY services_externes/paiement/ services_externes/paiement/
COPY bases_de_donnees/ bases_de_donnees/
COPY backend/zayado-backend/ backend/zayado-backend/

# Utilisateur sans privilège. Disque : seulement /data/fichiers, et seulement si STOCKAGE_FICHIERS=local
# (développement) ; en production le stockage reste distant (Emergent). Le dossier appartient à l'utilisateur
# pour qu'un volume Docker monté là hérite de ses droits.
RUN useradd --create-home --uid 10001 zayado && mkdir -p /data/fichiers && chown -R zayado /srv /data
USER 10001
WORKDIR /srv/backend/zayado-backend

EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/api/' % os.environ.get('PORT','8001'), timeout=4)"

# Écoute IPv4 + IPv6 sur le même port (réseau privé Railway en IPv6, healthcheck en IPv4).
CMD ["python", "demarrer.py"]
