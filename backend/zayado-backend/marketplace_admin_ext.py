"""Espace administrateur de la Marketplace (frontend/zayado-marketplace, /espace-admin) — API dédiées.

Accès : administrateur Marketplace UNIQUEMENT (administrateur central ET autorisation Marketplace explicite,
relus en base à chaque appel : voir marketplace_acces_ext.admin_marketplace). L'interface masque l'espace aux
autres comptes, mais c'est ce contrôle serveur qui fait foi.

Étape 1 (unification des espaces) : synthèse chiffrée du tableau de bord, en lecture seule. Les tables des
autres modules sont désignées par leur nom (aucune dépendance de code vers eux), comme dans marketplace_acces_ext.
"""

from datetime import timedelta

from fastapi import Depends, HTTPException
from sqlalchemy import Integer, cast, column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import MarketplaceProfil, admin_marketplace

_PRODUITS = table("vendor_products", column("id"), column("statut"), column("type_offre"))
_BOUTIQUES = table("marketplace_boutiques", column("id"), column("statut"))
_LIGNES = table("marketplace_lignes", column("commande_id"), column("statut"), column("total"), column("frais_port"),
                column("payee_le"))
_RDV = table("marketplace_rendez_vous", column("id"), column("statut"), column("debut"))


def install_marketplace_admin(g: dict) -> None:
    api = g["api"]
    User = g["User"]

    async def exiger_admin_mp(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous avec votre compte Zayado.")
        u = await db.get(User, uid)
        if u is None:
            raise HTTPException(401, "Session invalide.")
        if getattr(u, "bloque", False):
            raise HTTPException(403, "Votre compte est suspendu.")
        if not await admin_marketplace(db, u):
            raise HTTPException(403, "Réservé aux administrateurs de la Marketplace.")
        return u

    async def _compter(db: AsyncSession, req) -> dict:
        return {k or "": int(n) for k, n in (await db.execute(req)).all()}

    @api.get("/admin/marketplace/synthese")
    async def admin_mp_synthese(db: AsyncSession = Depends(get_db)):
        """Chiffres du tableau de bord de l'espace admin (comptes, offre, commandes payées, rendez-vous à venir)."""
        await exiger_admin_mp(db)
        P = MarketplaceProfil
        profils = (await db.execute(select(
            func.count(),
            func.sum(cast(P.client_actif, Integer)),
            func.sum(cast(P.admin, Integer)),
        ))).one()
        vendeurs = await _compter(db, select(P.vendeur_statut, func.count()).group_by(P.vendeur_statut))
        produits = (await db.execute(select(_PRODUITS.c.type_offre, _PRODUITS.c.statut, func.count())
                                     .group_by(_PRODUITS.c.type_offre, _PRODUITS.c.statut))).all()
        offre = {"produit": {}, "service": {}}
        for type_offre, statut, n in produits:
            offre["service" if type_offre == "service" else "produit"][statut or "brouillon"] = int(n)
        boutiques = await _compter(db, select(_BOUTIQUES.c.statut, func.count()).group_by(_BOUTIQUES.c.statut))
        payees = (await db.execute(select(_LIGNES.c.commande_id, _LIGNES.c.total, _LIGNES.c.frais_port)
                                   .where(_LIGNES.c.payee_le.is_not(None)))).all()
        chiffre = sum(float(t or 0) + float(f or 0) for _, t, f in payees)
        a_preparer = (await db.execute(select(func.count(func.distinct(_LIGNES.c.commande_id)))
                                       .where(_LIGNES.c.statut == "a_preparer"))).scalar() or 0
        maintenant = utcnow()
        rdv_a_venir = (await db.execute(select(func.count()).select_from(_RDV)
                                        .where(_RDV.c.statut == "confirme", _RDV.c.debut >= maintenant,
                                               _RDV.c.debut < maintenant + timedelta(days=30)))).scalar() or 0
        return {
            "comptes": {"total": int(profils[0] or 0), "clients": int(profils[1] or 0), "admins": int(profils[2] or 0)},
            "vendeurs": {s: vendeurs.get(s, 0) for s in ("actif", "demande", "suspendu", "revoque", "refuse")},
            "offre": offre,
            "boutiques": boutiques,
            "commandes": {"payees": len({c for c, _, _ in payees}), "a_preparer": int(a_preparer),
                          "chiffre_affaires": f"{chiffre:.2f}"},
            "rendez_vous": {"a_venir_30j": int(rdv_a_venir)},
        }
