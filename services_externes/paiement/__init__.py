"""Paiements Zayado : fournisseurs (Mollie, Stripe) derrière un contrat commun.

    from services_externes.paiement import paiements
    prest = await paiements.pour_nouveau(db)          # fournisseur actif, pour un nouveau paiement
    p = await prest.creer_paiement(montant=..., description=..., retour_url=..., metadata=...)
    paiements.enregistrer(commande, prest.nom, p.id)  # la commande garde son fournisseur
    paiements.pour(paiements.prestataire_de(commande)) # plus tard : le fournisseur d'origine

Les clés ne sont lues que par paiements.identifiants (PaymentCredentialsManager), selon USER_BD_PAIEMENT_KEYS.
Configuration et routes d'administration : backend/zayado-backend/paiements_ext.py.
"""
from .chiffrement import ChiffrementIndisponible
from .contrat import PaiementCree, PaiementLu, Prestataire
from .gestionnaire import PaymentProviderManager
from .identifiants import PaymentCredentialsManager

paiements = PaymentProviderManager()

__all__ = ["paiements", "PaymentProviderManager", "PaymentCredentialsManager", "Prestataire",
           "PaiementCree", "PaiementLu", "ChiffrementIndisponible"]
