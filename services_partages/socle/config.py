"""Configuration de base lue dans l'environnement (et backend/zayado-backend/.env en local)."""
import os

from dotenv import load_dotenv

RACINE_DEPOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BACKEND_DIR = os.path.join(RACINE_DEPOT, "backend", "zayado-backend")
# Même fichier que server.py (backend/zayado-backend/.env, jamais versionné) ; load_dotenv n'écrase jamais une variable
# déjà définie : en conteneur, seules les variables d'environnement du service comptent.
load_dotenv(os.path.join(BACKEND_DIR, ".env"))

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite+aiosqlite:////app/backend/kairos.db")
