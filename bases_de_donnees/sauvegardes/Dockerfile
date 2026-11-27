# Sauvegardes de la base MariaDB (production : base Hostinger existante) → disque du serveur et/ou S3.
# Contexte = racine du dépôt :
#   docker build -f bases_de_donnees/sauvegardes/Dockerfile -t zayado-sauvegardes .
# Image officielle MariaDB 11.8 : mariadb-dump et mariadb de la même famille que le serveur Hostinger
# (l'ancien client MySQL 8.4 exigeait --set-gtid-purged, inconnu de MariaDB). Seul le client est utilisé.
FROM mariadb:11.8
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/srv
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-boto3 \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /sauvegardes && chown 999:999 /sauvegardes
WORKDIR /srv
COPY bases_de_donnees/sauvegardes/ bases_de_donnees/sauvegardes/
# Utilisateur « mysql » (uid 999) de l'image officielle : pas de droits root.
USER 999
# Pas le point d'entrée de l'image (qui démarrerait un serveur) : seulement le client.
ENTRYPOINT []
CMD ["python3", "-m", "bases_de_donnees.sauvegardes.sauvegarde", "planifier"]
