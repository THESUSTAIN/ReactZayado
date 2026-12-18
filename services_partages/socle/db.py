"""Accès à la base SQL : moteur, sessions, base déclarative des modèles et dépendance FastAPI."""
import os

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from services_partages.socle.config import DATABASE_URL


# Valeurs par défaut pour MySQL/MariaDB (audit du 10/12/2026, GÉN-01 / TEC-09 : pannes en 500).
# La base mutualisée Hostinger limite le nombre de NOUVELLES connexions par heure (500 constatées le 08/12 et
# le 10/12). Avec les réglages SQLAlchemy par défaut (5 connexions + 10 « débordements » ouverts puis refermés
# à chaque pic, recyclage forcé toutes les 280 s), chaque page qui lance ~19 appels pouvait ouvrir 10 connexions
# neuves : quelques dizaines de pages par heure suffisaient à atteindre la limite, puis tout tombait en 500.
#   · pas de débordement : au-delà du pool, une requête ATTEND une connexion libre au lieu d'en ouvrir une ;
#   · LIFO : en trafic faible, les mêmes connexions servent et restent vivantes (les autres ne sont rouvertes
#     que si on en a besoin) ;
#   · recyclage 30 min au lieu de 280 s ; une connexion coupée par le serveur est détectée par pool_pre_ping.
# Tout reste réglable par service (api / worker) dans Railway, sans toucher au code.
POOL_MYSQL_DEFAUT = {"pool_size": 10, "max_overflow": 0, "pool_timeout": 20, "pool_recycle": 1800}


def _entier_env(variable: str):
    valeur = (os.environ.get(variable) or "").strip()
    return int(valeur) if valeur.isdigit() else None


def _options_pool() -> dict:
    """Pool MySQL/MariaDB. DB_POOL_SIZE, DB_MAX_OVERFLOW, DB_POOL_TIMEOUT (s) et DB_POOL_RECYCLE (s) remplacent
    les valeurs par défaut ci-dessus. SQLite (local, tests) : réglages SQLAlchemy inchangés."""
    if DATABASE_URL.startswith("sqlite"):
        return {}
    options = {"pool_pre_ping": True, "pool_use_lifo": True, **POOL_MYSQL_DEFAUT}
    for variable, cle in (("DB_POOL_SIZE", "pool_size"), ("DB_MAX_OVERFLOW", "max_overflow"),
                          ("DB_POOL_TIMEOUT", "pool_timeout"), ("DB_POOL_RECYCLE", "pool_recycle")):
        valeur = _entier_env(variable)
        if valeur is not None:
            options[cle] = valeur
    options["pool_size"] = max(1, options["pool_size"])
    return options


def base_saturee(erreur: BaseException) -> bool:
    """Vrai si l'erreur vient de la base indisponible ou saturée (limite de connexions, pool épuisé,
    serveur injoignable) : l'API répond alors 503 « réessayez » au lieu d'une erreur 500 opaque."""
    from sqlalchemy.exc import OperationalError, TimeoutError as PoolTimeout, InterfaceError
    if isinstance(erreur, PoolTimeout):
        return True
    if isinstance(erreur, (OperationalError, InterfaceError)):
        texte = str(getattr(erreur, "orig", erreur)).lower()
        codes = ("1040", "1203", "1226", "2002", "2003", "2006", "2013")  # trop de connexions, limite/heure, serveur perdu
        return any(c in texte for c in codes) or "too many connections" in texte or "max_connections" in texte \
            or "can't connect" in texte or "lost connection" in texte or "gone away" in texte
    return False


# MySQL distant : ferme les connexions inactives → on vérifie avant usage
engine = create_async_engine(DATABASE_URL, echo=False, future=True, **_options_pool())
async_session = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session
