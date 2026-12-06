"""Fonctionnalités activables par variable d'environnement (lues à chaque appel : aucun redémarrage à prévoir en test).

MARKETPLACE_ACTIVE_Shopify (true/false, false si absente ou vide) : à false, tout ce qui concerne Shopify est
inaccessible côté serveur (routes Shopify en 404, aucune publication ni synchronisation) et masqué dans les
interfaces (GET /api/fonctionnalites). Les produits des vendeurs se publient alors sur la seule Marketplace Zayado.
"""
import os

VARIABLE_SHOPIFY = "MARKETPLACE_ACTIVE_Shopify"


def shopify_actif() -> bool:
    return (os.environ.get("MARKETPLACE_ACTIVE_Shopify") or "").strip().lower() in ("true", "1", "oui", "yes")


def publiques() -> dict:
    """Ce que les interfaces ont besoin de savoir (aucun secret)."""
    return {"shopify": shopify_actif()}
