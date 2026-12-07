"""Espace administrateur de la Marketplace (frontend/zayado-marketplace, /espace-admin) — API dédiées.

Accès : administrateur Marketplace UNIQUEMENT (administrateur central ET autorisation Marketplace explicite,
relus en base à chaque appel : voir marketplace_acces_ext.admin_marketplace). L'interface masque l'espace aux
autres comptes, mais c'est ce contrôle serveur qui fait foi.

Étape 1 (unification des espaces) : synthèse chiffrée du tableau de bord, en lecture seule.
Étape 2 (gestionnaire d'entités) : comptes (création, suspension), boutiques (fiche, modification, produits et
commandes), commandes (détail, statut des lignes, remboursement enregistré), portefeuilles (historique des ventes et
des retraits) et rendez-vous (liste, statut, annulation, agenda du vendeur). Toute action est journalisée dans
marketplace_journal (auteur, cible, motif). Les écrans existants (utilisateurs, décisions vendeur, accès client,
rôle admin, finances et reversements) sont réutilisés tels quels par l'interface.
"""

import logging
import os
import re
from datetime import datetime, timedelta
from typing import Optional

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import Integer, cast, column, func, or_, select, table
from sqlalchemy.ext.asyncio import AsyncSession

from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import (MarketplaceJournal, MarketplaceProfil, admin_marketplace, assurer_profil,
                                   est_admin_central, journaliser, statut_vendeur)
from marketplace_offre_ext import MarketplaceBoutique, _boutique_json, _site_sur
from marketplace_rdv_ext import (MarketplaceAbsence, MarketplaceDisponibilite, MarketplaceRendezVous, fuseau,
                                 rdv_json)

log = logging.getLogger("zayado.marketplace.admin")
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ETAPES_ADMIN = ("a_preparer", "expediee", "livree", "annulee")
STATUTS_PAYES = ("a_preparer", "expediee", "livree")

_PRODUITS = table("vendor_products", column("id"), column("statut"), column("type_offre"))
_PRODUITS_FICHE = table("vendor_products", column("id"), column("user_id"), column("titre"), column("prix"), column("stock"),
                        column("statut"), column("type_offre"), column("boutique_id"), column("maj_le"))
_BOUTIQUES = table("marketplace_boutiques", column("id"), column("statut"))
_LIGNES = table("marketplace_lignes", column("commande_id"), column("statut"), column("total"), column("frais_port"),
                column("payee_le"))
_REVERSEMENTS = table("vendeur_reversements", column("id"), column("user_id"), column("montant"), column("statut"),
                      column("iban_masque"), column("note"), column("demande_le"), column("traite_le"))


def _vitrine() -> str:
    """Adresse publique de la vitrine (même règle que marketplace_commandes_ext.url_vitrine)."""
    return (os.environ.get("MARKETPLACE_URL") or "https://marketplace.zayado.net").rstrip("/")


def _iso(d) -> Optional[str]:
    return d.isoformat() if hasattr(d, "isoformat") else (str(d) if d else None)


def _euros(v) -> float:
    try:
        return round(float(v or 0), 2)
    except (TypeError, ValueError):
        return 0.0


class CompteIn(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    vendeur: bool = False
    motif: str = Field(default="", max_length=500)


class SuspensionIn(BaseModel):
    suspendu: bool
    motif: str = Field(default="", max_length=255)


class BoutiqueIn(BaseModel):
    nom: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=5000)
    email_contact: str = Field(default="", max_length=255)
    telephone: str = Field(default="", max_length=40)
    site: str = Field(default="", max_length=255)
    logo: str = Field(default="", max_length=500)


class EtapeIn(BaseModel):
    etape: str
    motif: str = Field(default="", max_length=500)


class RemboursementIn(BaseModel):
    lignes: list[str] = Field(default_factory=list, max_length=200)   # vide = toutes les lignes payées
    motif: str = Field(min_length=3, max_length=500)


class StatutRdvIn(BaseModel):
    statut: str
    motif: str = Field(default="", max_length=500)
_RDV = table("marketplace_rendez_vous", column("id"), column("statut"), column("debut"))


def install_marketplace_admin(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    MarketplaceLigne, CommerceOrder = g["MarketplaceLigne"], g["CommerceOrder"]
    creer_compte = g["_trouver_ou_creer_compte"]
    notifier = g.get("notifier")

    async def _prevenir(db, uid, role, titre, corps, lien, cle):
        if notifier and uid:
            try:
                await notifier(db, uid, role, titre, corps, lien, tag=cle, cle=cle)
            except Exception as e:  # noqa: BLE001 — la notification ne bloque jamais l'action d'administration
                log.warning("Notification non envoyée : %s", e)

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
                                   .where(_LIGNES.c.payee_le.is_not(None), _LIGNES.c.statut != "remboursee"))).all()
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

    # ══════════ Comptes : création et suspension ══════════
    @api.post("/admin/marketplace/utilisateurs")
    async def admin_mp_creer_compte(body: CompteIn, db: AsyncSession = Depends(get_db)):
        """Crée un compte Zayado (sans mot de passe : la personne se connecte par lien magique ou Google) avec son
        profil CLIENT, et le profil VENDEUR actif si demandé. Un e-mail déjà inscrit est refusé (le rechercher)."""
        auteur = await exiger_admin_mp(db)
        email = body.email.strip().lower()
        if not _EMAIL.match(email):
            raise HTTPException(422, "Adresse e-mail invalide.")
        if (await db.execute(select(User.id).where(User.email == email))).scalar_one_or_none():
            raise HTTPException(409, "Un compte Zayado existe déjà avec cette adresse : recherchez-le dans la liste.")
        u = await creer_compte(db, email)
        p = await assurer_profil(db, u, origine="admin")
        await journaliser(db, auteur.id, "compte.cree", u.id, body.motif.strip() or email)
        if body.vendeur:
            p.vendeur_statut, p.vendeur_decide_le, p.vendeur_decide_par = "actif", utcnow(), auteur.id
            p.vendeur_motif, p.maj_le = body.motif.strip() or None, utcnow()
            await journaliser(db, auteur.id, "vendeur.attribuer", u.id, body.motif.strip())
        await db.commit()
        log.info("Marketplace : compte %s créé par %s", u.id, auteur.id)
        return {"ok": True, "user_id": u.id}

    @api.put("/admin/marketplace/utilisateurs/{uid}/compte")
    async def admin_mp_suspendre_compte(uid: str, body: SuspensionIn, db: AsyncSession = Depends(get_db)):
        """Suspend ou rétablit le COMPTE Zayado (connexion refusée partout). Motif obligatoire pour suspendre.
        Jamais sur son propre compte ni sur un administrateur Zayado (lui retirer d'abord ce rôle dans Zayado Admin)."""
        auteur = await exiger_admin_mp(db)
        cible = await db.get(User, uid)
        if cible is None:
            raise HTTPException(404, "Compte introuvable.")
        if cible.id == auteur.id:
            raise HTTPException(409, "Vous ne pouvez pas suspendre votre propre compte.")
        if body.suspendu and est_admin_central(cible):
            raise HTTPException(409, "Compte administrateur Zayado : retirez d'abord ce rôle dans Zayado Admin.")
        if body.suspendu and not body.motif.strip():
            raise HTTPException(422, "Un motif est obligatoire pour suspendre un compte.")
        if bool(getattr(cible, "bloque", False)) != body.suspendu:
            cible.bloque = body.suspendu
            cible.bloque_le = utcnow() if body.suspendu else None
            cible.bloque_motif = body.motif.strip()[:255] if body.suspendu else None
            await journaliser(db, auteur.id, "compte.suspendu" if body.suspendu else "compte.retabli", uid, body.motif.strip())
        await db.commit()
        return {"ok": True, "bloque": bool(cible.bloque)}

    # ══════════ Boutiques : fiche, modification, produits et commandes associés ══════════
    async def _boutique(db, bid: str) -> MarketplaceBoutique:
        b = await db.get(MarketplaceBoutique, bid)
        if b is None:
            raise HTTPException(404, "Boutique introuvable.")
        return b

    def _de_la_boutique(colonne_boutique, colonne_vendeur, b: MarketplaceBoutique):
        """Lignes ou fiches rattachées à la boutique (la principale reçoit aussi celles sans boutique précise)."""
        cond = colonne_boutique == b.id
        if b.principale:
            cond = or_(cond, (colonne_boutique.is_(None)) & (colonne_vendeur == b.vendeur_id))
        return cond

    @api.get("/admin/marketplace/boutiques/{bid}")
    async def admin_mp_boutique(bid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        b = await _boutique(db, bid)
        vendeur = await db.get(User, b.vendeur_id)
        p = await db.get(MarketplaceProfil, b.vendeur_id)
        P = _PRODUITS_FICHE.c
        produits = (await db.execute(select(_PRODUITS_FICHE).where(_de_la_boutique(P.boutique_id, P.user_id, b))
                                     .order_by(P.maj_le.desc()).limit(300))).all()
        L = MarketplaceLigne
        lignes = (await db.execute(select(L).where(_de_la_boutique(L.boutique_id, L.vendeur_id, b), L.payee_le.is_not(None))
                                   .order_by(L.payee_le.desc()).limit(500))).scalars().all()
        commandes: dict = {}
        for l in lignes:
            c = commandes.setdefault(l.commande_id, {"id": l.commande_id, "numero": l.commande_id.split("-")[0].upper(),
                                                     "payee_le": _iso(l.payee_le), "montant": 0.0, "articles": 0, "statuts": set()})
            if l.statut != "remboursee":    # remboursé : la commande reste listée, sans compter dans le chiffre
                c["montant"] = round(c["montant"] + _euros(l.total) + _euros(l.frais_port), 2)
            c["articles"] += l.quantite or 0
            c["statuts"].add(l.statut)
        journal = (await db.execute(select(MarketplaceJournal).where(MarketplaceJournal.cible_id == b.vendeur_id,
                                                                     MarketplaceJournal.action.like("boutique.%"))
                                    .order_by(MarketplaceJournal.cree_le.desc()).limit(50))).scalars().all()
        return {
            "boutique": {**_boutique_json(b, prive=True), "vendeur_id": b.vendeur_id},
            "vendeur": {"id": b.vendeur_id, "email": vendeur.email if vendeur else "",
                        "statut": statut_vendeur(vendeur, p) if vendeur else "aucun"},
            "produits": [{"id": r.id, "titre": r.titre, "prix": r.prix, "stock": r.stock, "statut": r.statut,
                          "type": r.type_offre or "produit", "maj_le": _iso(r.maj_le)} for r in produits],
            "commandes": [{**c, "statuts": sorted(c["statuts"])} for c in commandes.values()],
            "chiffre_affaires": round(sum(c["montant"] for c in commandes.values()), 2),
            "journal": [{"action": j.action, "detail": j.detail, "le": _iso(j.cree_le)} for j in journal],
        }

    @api.put("/admin/marketplace/boutiques/{bid}")
    async def admin_mp_boutique_modifier(bid: str, body: BoutiqueIn, db: AsyncSession = Depends(get_db)):
        auteur = await exiger_admin_mp(db)
        b = await _boutique(db, bid)
        email = body.email_contact.strip()
        if email and not _EMAIL.match(email):
            raise HTTPException(422, "E-mail de contact invalide.")
        site = body.site.strip()
        if site and not _site_sur(site):
            raise HTTPException(422, "Adresse du site invalide (https://…).")
        avant = {k: getattr(b, k) or "" for k in ("nom", "description", "email_contact", "telephone", "site", "logo")}
        apres = {"nom": body.nom.strip(), "description": body.description.strip(), "email_contact": email,
                 "telephone": body.telephone.strip(), "site": site, "logo": body.logo.strip()}
        modifies = [k for k in apres if apres[k] != avant[k]]
        for k in modifies:
            setattr(b, k, apres[k])
        if modifies:
            b.maj_le = utcnow()
            await journaliser(db, auteur.id, "boutique.modifiee", b.vendeur_id, f"{b.nom} : {', '.join(modifies)}")
        await db.commit()
        return {"ok": True, "boutique": _boutique_json(b, prive=True), "modifies": modifies}

    # ══════════ Commandes : détail, statut des lignes, remboursement ══════════
    async def _commande(db, cid: str):
        o = await db.get(CommerceOrder, cid)
        if o is None or o.kind != "marketplace":
            raise HTTPException(404, "Commande introuvable.")
        return o

    def _ligne_json(l, emails: dict) -> dict:
        return {"id": l.id, "titre": l.titre, "image": l.image, "type": l.type_offre or "produit",
                "boutique": l.boutique, "boutique_id": l.boutique_id, "vendeur_id": l.vendeur_id,
                "vendeur_email": emails.get(l.vendeur_id, ""), "prix_unitaire": _euros(l.prix_unitaire),
                "quantite": l.quantite, "total": _euros(l.total), "frais_port": _euros(l.frais_port),
                "commission_taux": l.commission_taux, "statut": l.statut, "transporteur": l.transporteur,
                "numero_suivi": l.numero_suivi, "rendez_vous_id": l.rendez_vous_id, "payee_le": _iso(l.payee_le),
                "maj_le": _iso(l.maj_le)}

    async def _detail_commande(db, o) -> dict:
        lignes = (await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.commande_id == o.id))).scalars().all()
        emails = {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_(
            {l.vendeur_id for l in lignes} | {o.user_id or ""})))).scalars()}
        rdv = {}
        ids_rdv = [l.rendez_vous_id for l in lignes if l.rendez_vous_id]
        if ids_rdv:
            rdv = {r.id: rdv_json(r) for r in (await db.execute(select(MarketplaceRendezVous)
                                                                .where(MarketplaceRendezVous.id.in_(ids_rdv)))).scalars()}
        journal = (await db.execute(select(MarketplaceJournal).where(MarketplaceJournal.cible_id == o.id)
                                    .order_by(MarketplaceJournal.cree_le.desc()).limit(50))).scalars().all()
        auteurs = {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_({j.auteur_id for j in journal}))))
                   .scalars()} if journal else {}
        meta = o.metadata_json or {}
        return {
            "id": o.id, "numero": o.id.split("-")[0].upper(), "statut": o.status, "montant": _euros(o.amount),
            "devise": o.currency, "email": o.email, "acheteur_id": o.user_id, "creee_le": _iso(o.created_at),
            "maj_le": _iso(o.updated_at), "adresse": meta.get("adresse"), "sous_total": meta.get("sous_total"),
            "frais_port": meta.get("frais_port"), "simulation": bool(meta.get("simulation")),
            "paiement": {"prestataire": o.prestataire or "mollie", "reference": o.paiement_externe_id or o.mollie_payment_id,
                         "statut": o.status},
            "lignes": [_ligne_json(l, emails) for l in lignes],
            "rendez_vous": list(rdv.values()),
            "journal": [{"action": j.action, "auteur": auteurs.get(j.auteur_id, j.auteur_id), "detail": j.detail,
                         "le": _iso(j.cree_le)} for j in journal],
        }

    @api.get("/admin/marketplace/commandes/{cid}")
    async def admin_mp_commande(cid: str, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        return await _detail_commande(db, await _commande(db, cid))

    @api.put("/admin/marketplace/commandes/{cid}/lignes/{lid}")
    async def admin_mp_ligne_etape(cid: str, lid: str, body: EtapeIn, db: AsyncSession = Depends(get_db)):
        """Corrige l'étape d'une ligne payée (préparation, expédition, livraison, annulation). Motif journalisé."""
        auteur = await exiger_admin_mp(db)
        if body.etape not in ETAPES_ADMIN:
            raise HTTPException(422, "Étape inconnue.")
        o = await _commande(db, cid)
        l = await db.get(MarketplaceLigne, lid)
        if l is None or l.commande_id != o.id:
            raise HTTPException(404, "Ligne introuvable.")
        if l.payee_le is None or l.statut == "remboursee":
            raise HTTPException(409, "Seule une ligne payée et non remboursée peut changer d'étape.")
        if body.etape == "annulee" and not body.motif.strip():
            raise HTTPException(422, "Un motif est obligatoire pour annuler une ligne.")
        if l.statut != body.etape:
            ancien = l.statut
            l.statut, l.maj_le = body.etape, utcnow()
            await journaliser(db, auteur.id, "commande.etape", o.id,
                              f"{l.titre} : {ancien} → {body.etape}" + (f" · {body.motif.strip()}" if body.motif.strip() else ""))
        await db.commit()
        return await _detail_commande(db, o)

    @api.post("/admin/marketplace/commandes/{cid}/rembourser")
    async def admin_mp_rembourser(cid: str, body: RemboursementIn, db: AsyncSession = Depends(get_db)):
        """Enregistre un remboursement (lignes choisies, ou toutes) : lignes « remboursée », retirées des ventes du
        vendeur, rendez-vous associés annulés, commande « refunded » / « partially_refunded ». Le virement retour se fait
        chez le prestataire de paiement : la réponse le rappelle."""
        auteur = await exiger_admin_mp(db)
        o = await _commande(db, cid)
        if o.status not in ("paid", "partially_refunded"):
            raise HTTPException(409, "Seule une commande payée peut être remboursée.")
        lignes = (await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.commande_id == o.id))).scalars().all()
        payees = [l for l in lignes if l.payee_le is not None and l.statut != "remboursee"]
        choisies = [l for l in payees if not body.lignes or l.id in set(body.lignes)]
        if not choisies:
            raise HTTPException(409, "Aucune ligne payée à rembourser.")
        montant = round(sum(_euros(l.total) + _euros(l.frais_port) for l in choisies), 2)
        maintenant = utcnow()
        for l in choisies:
            l.statut, l.maj_le = "remboursee", maintenant
            if l.rendez_vous_id:
                r = await db.get(MarketplaceRendezVous, l.rendez_vous_id)
                if r is not None and r.statut in ("en_attente", "confirme"):
                    r.statut, r.annule_par, r.motif_annulation, r.maj_le = "annule", "admin", body.motif.strip(), maintenant
        reste = [l for l in payees if l not in choisies]
        o.status, o.updated_at = ("partially_refunded" if reste else "refunded"), maintenant
        await journaliser(db, auteur.id, "commande.remboursement", o.id,
                          f"{montant:.2f} € · {len(choisies)} ligne(s) · {body.motif.strip()}")
        numero = o.id.split("-")[0].upper()
        await _prevenir(db, o.user_id, "commande", f"Commande {numero} remboursée",
                        f"{montant:.2f} € · {body.motif.strip()}", f"{_vitrine()}/account/orders/{o.id}", f"mp-remb-{o.id}-{len(reste)}")
        for vid in {l.vendeur_id for l in choisies}:
            await _prevenir(db, vid, "vendeur", f"Commande {numero} remboursée par Zayado", body.motif.strip(),
                            f"{_vitrine()}/espace-vendeur?onglet=commandes", f"mp-remb-v-{o.id}-{vid}-{len(reste)}")
        await db.commit()
        detail = await _detail_commande(db, o)
        detail["remboursement"] = {"montant": montant, "prestataire": o.prestataire or "mollie",
                                   "rappel": "Effectuez le virement retour depuis le tableau de bord du prestataire de paiement."}
        return detail

    # ══════════ Portefeuilles : historique des ventes et des retraits d'un vendeur ══════════
    @api.get("/admin/marketplace/portefeuilles/{uid}")
    async def admin_mp_portefeuille(uid: str, db: AsyncSession = Depends(get_db)):
        """Mouvements du vendeur : ventes Marketplace payées (montant, commission figée, net) et demandes de retrait.
        Les totaux (solde, commission) restent ceux de GET /admin/vendeurs/finances, qui fait foi."""
        await exiger_admin_mp(db)
        vendeur = await db.get(User, uid)
        if vendeur is None:
            raise HTTPException(404, "Compte introuvable.")
        L = MarketplaceLigne
        lignes = (await db.execute(select(L).where(L.vendeur_id == uid, L.payee_le.is_not(None))
                                   .order_by(L.payee_le.desc()).limit(500))).scalars().all()
        mouvements = []
        for l in lignes:
            montant = round(_euros(l.total) + _euros(l.frais_port), 2)
            taux = float(l.commission_taux or 15)
            commission = round(montant * taux / 100, 2)
            rembourse = l.statut == "remboursee"
            mouvements.append({"type": "vente", "le": _iso(l.payee_le), "commande_id": l.commande_id,
                               "numero": l.commande_id.split("-")[0].upper(), "libelle": l.titre, "boutique": l.boutique,
                               "montant": montant, "commission_taux": taux, "commission": 0.0 if rembourse else commission,
                               "net": 0.0 if rembourse else round(montant - commission, 2), "statut": l.statut})
        R = _REVERSEMENTS.c
        retraits = (await db.execute(select(_REVERSEMENTS).where(R.user_id == uid).order_by(R.demande_le.desc()).limit(200))).all()
        return {
            "vendeur": {"id": uid, "email": vendeur.email},
            "ventes": mouvements,
            "retraits": [{"id": r.id, "montant": _euros(r.montant), "statut": r.statut, "iban_masque": r.iban_masque,
                          "note": r.note, "demande_le": _iso(r.demande_le), "traite_le": _iso(r.traite_le)} for r in retraits],
            "totaux": {"ventes": round(sum(m["montant"] for m in mouvements if m["statut"] != "remboursee"), 2),
                       "commissions": round(sum(m["commission"] for m in mouvements), 2),
                       "rembourse": round(sum(m["montant"] for m in mouvements if m["statut"] == "remboursee"), 2)},
        }

    # ══════════ Rendez-vous : liste, statut, annulation, agenda du vendeur ══════════
    @api.get("/admin/marketplace/rendez-vous")
    async def admin_mp_rdv(statut: str = Query("", max_length=20), periode: str = Query("a_venir", max_length=10),
                           vendeur_id: str = Query("", max_length=36), page: int = 1, db: AsyncSession = Depends(get_db)):
        await exiger_admin_mp(db)
        R = MarketplaceRendezVous
        req = select(R)
        if statut:
            req = req.where(R.statut == statut)
        maintenant = utcnow()
        if periode == "a_venir":
            req = req.where(R.debut >= maintenant).order_by(R.debut)
        elif periode == "passes":
            req = req.where(R.debut < maintenant).order_by(R.debut.desc())
        else:
            req = req.order_by(R.debut.desc())
        if vendeur_id:
            req = req.where(R.vendeur_id == vendeur_id)
        total = (await db.execute(select(func.count()).select_from(req.subquery()))).scalar_one()
        page = max(1, min(page, 1000))
        rows = (await db.execute(req.offset((page - 1) * 50).limit(50))).scalars().all()
        emails = {u.id: u.email for u in (await db.execute(select(User).where(User.id.in_(
            {r.vendeur_id for r in rows} | {r.client_id for r in rows})))).scalars()} if rows else {}
        return {"items": [{**rdv_json(r, "vendeur"), "vendeur_id": r.vendeur_id, "vendeur_email": emails.get(r.vendeur_id, ""),
                           "client_email": emails.get(r.client_id, ""), "cree_le": _iso(r.cree_le), "maj_le": _iso(r.maj_le)}
                          for r in rows],
                "total": total, "page": page, "par_page": 50}

    TRANSITIONS_RDV = {"annule": ("en_attente", "confirme"), "realise": ("confirme",)}

    @api.post("/admin/marketplace/rendez-vous/{rid}/statut")
    async def admin_mp_rdv_statut(rid: str, body: StatutRdvIn, db: AsyncSession = Depends(get_db)):
        auteur = await exiger_admin_mp(db)
        if body.statut not in TRANSITIONS_RDV:
            raise HTTPException(422, "Statut inconnu.")
        r = await db.get(MarketplaceRendezVous, rid)
        if r is None:
            raise HTTPException(404, "Rendez-vous introuvable.")
        if r.statut not in TRANSITIONS_RDV[body.statut]:
            raise HTTPException(409, f"Changement impossible depuis le statut « {r.statut} ».")
        if body.statut == "annule" and not body.motif.strip():
            raise HTTPException(422, "Un motif est obligatoire : il est envoyé au client et au vendeur.")
        r.statut, r.maj_le = body.statut, utcnow()
        if body.statut == "annule":
            r.annule_par, r.motif_annulation = "admin", body.motif.strip()
            quand = rdv_json(r)["debut_local"]
            await _prevenir(db, r.client_id, "commande", "Rendez-vous annulé par Zayado", f"{r.titre} · {quand} · {r.motif_annulation}",
                            f"{_vitrine()}/account/appointments", f"mp-rdv-admin-{r.id}")
            await _prevenir(db, r.vendeur_id, "vendeur", "Rendez-vous annulé par Zayado", f"{r.titre} · {quand} · {r.motif_annulation}",
                            f"{_vitrine()}/espace-vendeur?onglet=agenda", f"mp-rdv-admin-v-{r.id}")
        await journaliser(db, auteur.id, f"rdv.{body.statut}", r.id, f"{r.titre} · {body.motif.strip()}".strip(" ·"))
        await db.commit()
        return rdv_json(r, "vendeur")

    @api.get("/admin/marketplace/vendeurs/{uid}/agenda")
    async def admin_mp_agenda(uid: str, db: AsyncSession = Depends(get_db)):
        """Disponibilités hebdomadaires et absences du vendeur (lecture : le vendeur les règle dans son espace)."""
        await exiger_admin_mp(db)
        plages = (await db.execute(select(MarketplaceDisponibilite).where(MarketplaceDisponibilite.vendeur_id == uid)
                                   .order_by(MarketplaceDisponibilite.jour, MarketplaceDisponibilite.debut))).scalars().all()
        absences = (await db.execute(select(MarketplaceAbsence).where(MarketplaceAbsence.vendeur_id == uid,
                                                                      MarketplaceAbsence.fin >= utcnow())
                                     .order_by(MarketplaceAbsence.debut))).scalars().all()
        return {"fuseau": str(fuseau()),
                "disponibilites": [{"jour": x.jour, "debut": x.debut, "fin": x.fin} for x in plages],
                "absences": [{"id": a.id, "debut": _iso(a.debut), "fin": _iso(a.fin), "motif": a.motif} for a in absences]}
