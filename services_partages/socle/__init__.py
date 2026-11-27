"""Socle technique partagé du Modular Monolith (ADR-001 §3-§5).

Ce qui vit ici est purement technique : configuration, accès à la base, contexte de la requête,
temps et identifiants. Aucune règle métier.

Règles (vérifiées par tests/test_architecture.py) :
  • le socle n'importe JAMAIS `server` ni un module métier ;
  • les modules métier importent le socle directement (`from services_partages.socle.db import Base, get_db`)
    au lieu de le lire dans l'espace global de server.py (`g["Base"]`).
"""
