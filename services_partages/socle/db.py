"""Accès à la base SQL : moteur, sessions, base déclarative des modèles et dépendance FastAPI."""
import os

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from services_partages.socle.config import DATABASE_URL


def _options_pool() -> dict:
    """Pool MySQL/MariaDB. DB_POOL_SIZE / DB_MAX_OVERFLOW limitent les connexions simultanées (base mutualisée
    Hostinger : limite par utilisateur) ; absentes = valeurs SQLAlchemy par défaut (5 / 10), comportement inchangé."""
    if DATABASE_URL.startswith("sqlite"):
        return {}
    options = {"pool_pre_ping": True, "pool_recycle": 280}
    for variable, cle in (("DB_POOL_SIZE", "pool_size"), ("DB_MAX_OVERFLOW", "max_overflow")):
        if (os.environ.get(variable) or "").strip().isdigit():
            options[cle] = int(os.environ[variable])
    return options


# MySQL distant : ferme les connexions inactives → on vérifie avant usage
engine = create_async_engine(DATABASE_URL, echo=False, future=True, **_options_pool())
async_session = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session
