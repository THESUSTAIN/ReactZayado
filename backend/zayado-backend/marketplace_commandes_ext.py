"""Commandes de la marketplace Zayado (vitrine Martfury) : panier multi-vendeurs, paiement, suivi.

Parcours :
  1. POST /api/marketplace/commandes (acheteur connecté) — le SERVEUR relit chaque produit (en ligne, vendeur
     non suspendu, stock suffisant), recalcule les prix et les frais de port : rien ne vient du navigateur.
     Une commande commerce_orders (kind « marketplace ») porte LE paiement ; une ligne marketplace_lignes par
     produit garde le vendeur, le prix payé et, au paiement, le taux de commission figé.
  2. Paiement chez le fournisseur actif (Mollie ou Stripe, services_externes.paiement) ; le webhook existant
     (commerce_ext.traiter_paiement) met la commande à jour et publie « commande.statut ».
  3. À « paid » : stock décrémenté, lignes « à préparer », cloche + e-mail à chaque vendeur, e-mail à l'acheteur.
     Les ventes payées entrent dans le bilan et les reversements du vendeur (événement « vendeur.ventes »).
  4. Le vendeur renseigne l'expédition (transporteur, numéro) ; l'acheteur suit sa commande.

Frais de port : MARKETPLACE_FRAIS_PORT (€, par boutique présente dans la commande, défaut 0),
MARKETPLACE_FRANCO (€, livraison offerte par boutique à partir de ce montant, vide = jamais).
Adresse de retour après paiement : MARKETPLACE_URL (adresse publique de la vitrine).
Développement local sans clé de paiement : paiement simulé (ENV=local, ou ENV=dev avec MARKETPLACE_PAIEMENT_SIMULE=1),
jamais en production.
"""
from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import DateTime, Integer, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from services_externes.paiement import paiements
from services_partages.socle import evenements
from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, get_db
from services_partages.socle.temps import utcnow

from marketplace_acces_ext import MarketplaceProfil, admin_marketplace, assurer_profil, vendeur_actif
from verification_email_ext import exiger_email_verifie
from marketplace_ext import prix_numerique
from marketplace_offre_ext import boutique_du_produit, boutiques_publiques, normaliser_type
from marketplace_rdv_ext import rdv_paiement, rdv_pour_commande

log = logging.getLogger("zayado.marketplace")

KIND = "marketplace"
LIGNES_MAX = 50
QUANTITE_MAX = 99
ETAPES = ("a_preparer", "expediee", "livree")
STATUTS_COMMANDE = {"pending": "En attente de paiement", "open": "En attente de paiement", "paid": "Payée",
                    "failed": "Paiement refusé", "canceled": "Paiement annulé", "expired": "Paiement expiré",
                    "a_verifier": "Paiement à vérifier par Zayado",
                    "refunded": "Remboursée", "partially_refunded": "Remboursée en partie"}
TAUX_COMMISSION_DEFAUT = 15.0  # identique à vendeur_dokan_ext.TAUX_DEFAUT (taux par défaut de la plateforme)


def _montant(v: float) -> str:
    return f"{round(v + 1e-9, 2):.2f}"


def _env_euros(nom: str) -> Optional[float]:
    brut = (os.environ.get(nom) or "").strip()
    if not brut:
        return None
    n = prix_numerique(brut)
    return n if n is not None else None


def frais_de_port(sous_total_boutique: float) -> float:
    frais = _env_euros("MARKETPLACE_FRAIS_PORT") or 0.0
    franco = _env_euros("MARKETPLACE_FRANCO")
    return 0.0 if franco is not None and sous_total_boutique >= franco else frais


def paiement_simule() -> bool:
    """Paiement simulé : jamais en production. ENV=local sans clé (règle commune à Zayado), ou ENV=dev avec
    MARKETPLACE_PAIEMENT_SIMULE=1 et aucune clé pour le fournisseur actif (Docker local, compose.dev.yml)."""
    if paiements.simulation():
        return True
    return (os.environ.get("MARKETPLACE_PAIEMENT_SIMULE", "").strip() == "1"
            and os.environ.get("ENV", "").strip().lower() in ("local", "dev")
            and not paiements.pour(paiements.actif()).configure())


def url_vitrine() -> str:
    return (os.environ.get("MARKETPLACE_URL") or "https://marketplace.zayado.net").rstrip("/")


class LigneIn(BaseModel):
    produit_id: str = Field(min_length=1, max_length=36)
    quantite: int = Field(ge=1, le=QUANTITE_MAX)
    rendez_vous_id: Optional[str] = Field(default=None, max_length=36)   # service réservable : créneau choisi


class AdresseIn(BaseModel):
    nom: str = Field(min_length=2, max_length=120)
    adresse: str = Field(min_length=3, max_length=200)
    complement: str = Field(default="", max_length=200)
    code_postal: str = Field(min_length=2, max_length=12)
    ville: str = Field(min_length=1, max_length=120)
    pays: str = Field(default="France", min_length=2, max_length=60)
    telephone: str = Field(default="", max_length=30)

    @field_validator("*", mode="before")
    @classmethod
    def _nettoyer(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v


class CommandeIn(BaseModel):
    lignes: list[LigneIn] = Field(min_length=1, max_length=LIGNES_MAX)
    adresse: AdresseIn
    cgv_acceptees: bool = False


class SuiviIn(BaseModel):
    etape: str
    transporteur: str = Field(default="", max_length=80)
    numero: str = Field(default="", max_length=120)


def install_marketplace_commandes(g: dict) -> None:
    api = g["api"]
    User, VendorProduct, VendorProfile = g["User"], g["VendorProduct"], g["VendorProfile"]
    CommerceOrder = g["CommerceOrder"]
    traiter_paiement = g["traiter_paiement"]

    class MarketplaceLigne(Base):
        """Une ligne = un produit d'une commande marketplace, chez un vendeur (sous-commande par vendeur)."""
        __tablename__ = "marketplace_lignes"
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
        commande_id: Mapped[str] = mapped_column(String(36), index=True)          # commerce_orders.id
        acheteur_id: Mapped[str] = mapped_column(String(36), index=True)
        vendeur_id: Mapped[str] = mapped_column(String(36), index=True)
        produit_id: Mapped[str] = mapped_column(String(36), index=True)
        boutique: Mapped[str] = mapped_column(String(160), default="")
        boutique_slug: Mapped[str] = mapped_column(String(180), default="")
        titre: Mapped[str] = mapped_column(String(255), default="")
        image: Mapped[str] = mapped_column(Text, default="")
        prix_unitaire: Mapped[str] = mapped_column(String(20), default="0.00")
        quantite: Mapped[int] = mapped_column(Integer, default=1)
        total: Mapped[str] = mapped_column(String(20), default="0.00")
        frais_port: Mapped[str] = mapped_column(String(20), default="0.00")      # porté par la 1re ligne de la boutique
        commission_taux: Mapped[str] = mapped_column(String(10), nullable=True)  # figé au paiement
        statut: Mapped[str] = mapped_column(String(20), default="attente_paiement", index=True)
        transporteur: Mapped[str] = mapped_column(String(80), default="")
        numero_suivi: Mapped[str] = mapped_column(String(120), default="")
        rupture: Mapped[int] = mapped_column(Integer, default=0)  # quantité payée au-delà du stock restant
        boutique_id: Mapped[str] = mapped_column(String(80), nullable=True, index=True)   # 2026-12-06 : boutiques multiples
        type_offre: Mapped[str] = mapped_column(String(20), nullable=True)               # produit (NULL) | service
        rendez_vous_id: Mapped[str] = mapped_column(String(36), nullable=True, index=True)  # service avec rendez-vous
        cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
        payee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
        maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    g["MarketplaceLigne"] = MarketplaceLigne

    # ── Outils ──
    async def _compte(db: AsyncSession):
        uid = _uid()
        if not uid or uid == DEMO_USER_ID:
            raise HTTPException(401, "Connectez-vous pour passer commande.")
        u = await db.get(User, uid)
        if not u:
            raise HTTPException(401, "Session invalide.")
        return u

    async def _taux_commission(db, vendeur_id: str) -> float:
        """Taux en vigueur au moment du paiement (réglé par l'admin dans vendeur_dokan_ext), figé sur la ligne."""
        taux_vendeur = g.get("_taux_commission_vendeur")
        if taux_vendeur is not None:
            return float((await taux_vendeur(db, vendeur_id))[0])
        return TAUX_COMMISSION_DEFAUT

    def _ligne(l: MarketplaceLigne, adresse: Optional[dict] = None) -> dict:
        out = {"id": l.id, "produit_id": l.produit_id, "titre": l.titre, "image": l.image,
               "boutique": {"nom": l.boutique, "slug": l.boutique_slug},
               "prix_unitaire": float(l.prix_unitaire), "quantite": l.quantite, "total": float(l.total),
               "frais_port": float(l.frais_port or 0), "statut": l.statut, "type": l.type_offre or "produit",
               "rendez_vous_id": l.rendez_vous_id,
               "transporteur": l.transporteur, "numero_suivi": l.numero_suivi,
               "maj_le": l.maj_le.isoformat() if l.maj_le else None}
        if adresse is not None:
            out["adresse"] = adresse
        return out

    def _commande(o, lignes: list) -> dict:
        meta = o.metadata_json or {}
        return {"id": o.id, "numero": o.id.split("-")[0].upper(), "statut": o.status,
                "statut_libelle": STATUTS_COMMANDE.get(o.status, o.status), "montant": float(o.amount),
                "devise": o.currency, "sous_total": meta.get("sous_total"), "frais_port": meta.get("frais_port"),
                "adresse": meta.get("adresse"), "creee_le": o.created_at.isoformat() if o.created_at else None,
                "simulation": bool(meta.get("simulation")), "lignes": [_ligne(l) for l in lignes]}

    async def _lignes_de(db, commande_id: str) -> list:
        return list((await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.commande_id == commande_id)
                                      .order_by(MarketplaceLigne.boutique, MarketplaceLigne.cree_le))).scalars())

    # ── Effets du paiement (abonné à « commande.statut », publié par commerce_ext) ──
    async def _sur_statut(db, commande, ancien: str, **_):
        if commande.kind != KIND:
            return
        lignes = await _lignes_de(db, commande.id)
        for l in lignes:   # rendez-vous : confirmé au paiement, libéré si le paiement échoue
            if l.rendez_vous_id and (commande.status == "paid" or commande.status in ("failed", "canceled", "expired")):
                await rdv_paiement(db, l.rendez_vous_id, commande.id, commande.status == "paid")
        if commande.status == "paid" and ancien != "paid":
            await _payee(db, commande, lignes)
        elif commande.status in ("failed", "canceled", "expired"):
            for l in lignes:
                if l.statut == "attente_paiement":
                    l.statut, l.maj_le = "annulee", utcnow()

    async def _payee(db, commande, lignes: list) -> None:
        maintenant = utcnow()
        par_vendeur: dict = {}
        for l in lignes:
            if l.statut != "attente_paiement":
                continue  # déjà traitée (webhook rejoué)
            p = await db.get(VendorProduct, l.produit_id)
            if p is not None and p.stock is not None and normaliser_type(p.type_offre) == "produit":
                restant = p.stock - l.quantite
                l.rupture = max(0, -restant)
                p.stock = max(0, restant)
                p.maj_le = maintenant
            l.commission_taux = f"{await _taux_commission(db, l.vendeur_id):g}"
            l.statut, l.payee_le, l.maj_le = "a_preparer", maintenant, maintenant
            par_vendeur.setdefault(l.vendeur_id, []).append(l)
        notifier, envoyer = g.get("notifier"), g.get("send_email")
        numero = commande.id.split("-")[0].upper()
        for vid, ls in par_vendeur.items():
            total = sum(float(x.total) for x in ls)
            texte = ", ".join(f"{x.quantite} × {x.titre}" for x in ls)
            ruptures = [x.titre for x in ls if x.rupture]
            if notifier:
                try:
                    await notifier(db, vid, "vendeur", f"Nouvelle commande marketplace {numero}",
                                   f"{texte} · {total:.2f} €" + (" · stock insuffisant, à vérifier" if ruptures else ""),
                                   "/espace-vendeur", tag=f"mp-{commande.id}", cle=f"mp-{commande.id}-{vid}")
                except Exception as e:  # noqa: BLE001 — la vente reste enregistrée même si la cloche échoue
                    log.warning("Notification vendeur %s non envoyée : %s", vid, e)
            u = await db.get(User, vid)
            if envoyer and u and u.email:
                try:
                    await envoyer(to=u.email, subject=f"Nouvelle commande sur la marketplace Zayado ({numero})",
                                  html=f"<p>Bonne nouvelle : une commande payée vous attend.</p><p>{texte}</p>"
                                       f"<p>Total : <strong>{total:.2f} €</strong></p>"
                                       "<p>L'adresse de livraison et le suivi sont dans votre espace vendeur.</p>")
                except Exception as e:  # noqa: BLE001
                    log.warning("E-mail vendeur %s non envoyé : %s", vid, e)
        if envoyer and commande.email:
            try:
                recap = "".join(f"<li>{l.quantite} × {l.titre} — {float(l.total):.2f} € ({l.boutique})</li>" for l in lignes)
                await envoyer(to=commande.email, subject=f"Votre commande Zayado {numero} est confirmée",
                              html=f"<p>Merci pour votre commande.</p><ul>{recap}</ul>"
                                   f"<p>Total payé : <strong>{float(commande.amount):.2f} €</strong></p>"
                                   f"<p>Suivi : <a href=\"{url_vitrine()}/account/orders/{commande.id}\">votre commande</a></p>")
            except Exception as e:  # noqa: BLE001
                log.warning("E-mail de confirmation non envoyé (%s) : %s", commande.id, e)

    async def _ventes_vendeur(db, uid: str, **_) -> list:
        rows = (await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.vendeur_id == uid,
                                                                MarketplaceLigne.payee_le.is_not(None),
                                                                MarketplaceLigne.statut != "remboursee"))).scalars()
        res = []
        for l in rows:
            montant = float(l.total) + float(l.frais_port or 0)
            taux = float(l.commission_taux or TAUX_COMMISSION_DEFAUT)
            res.append({"montant": round(montant, 2), "commission": round(montant * taux / 100, 2), "passee_le": l.payee_le})
        return res

    evenements.abonner("commande.statut", _sur_statut)
    evenements.abonner("vendeur.ventes", _ventes_vendeur)

    # ══════════ Acheteur ══════════
    @api.post("/marketplace/commandes")
    async def creer_commande(body: CommandeIn, db: AsyncSession = Depends(get_db)):
        u = await _compte(db)
        if not body.cgv_acceptees:
            raise HTTPException(422, "Vous devez accepter les conditions générales de vente.")
        await exiger_email_verifie(db, u)       # adresse confirmée avant tout achat (inscription par mot de passe)
        profil = await assurer_profil(db, u)   # profil CLIENT créé à la première commande s'il n'existe pas encore
        if not profil.client_actif:
            raise HTTPException(403, "Votre profil client Marketplace est désactivé.")
        quantites: dict = {}
        rendez_vous: dict = {}
        for l in body.lignes:
            quantites[l.produit_id] = min(QUANTITE_MAX, quantites.get(l.produit_id, 0) + l.quantite)
            if l.rendez_vous_id:
                rendez_vous[l.produit_id] = l.rendez_vous_id
        produits = {p.id: p for p in (await db.execute(select(VendorProduct).where(
            VendorProduct.id.in_(list(quantites)), VendorProduct.statut == "publie"))).scalars()}
        publiques = await boutiques_publiques(db, {p.user_id for p in produits.values()})
        problemes, lignes = [], []
        for pid, q in quantites.items():
            p = produits.get(pid)
            prix = prix_numerique(p.prix) if p else None
            if p is None or boutique_du_produit(publiques, p) is None or prix is None:
                problemes.append({"produit_id": pid, "motif": "Ce produit n'est plus en vente."})
            elif p.user_id == u.id:
                problemes.append({"produit_id": pid, "motif": "Vous ne pouvez pas acheter vos propres produits."})
            elif (p.service or {}).get("rdv") and normaliser_type(p.type_offre) == "service" and not rendez_vous.get(pid):
                problemes.append({"produit_id": pid, "motif": "Choisissez un créneau de rendez-vous pour ce service."})
            elif normaliser_type(p.type_offre) == "produit" and p.stock is not None and p.stock < q:
                problemes.append({"produit_id": pid, "motif": f"Stock insuffisant : {p.stock} disponible(s).",
                                  "disponible": p.stock})
            else:
                lignes.append((p, q, prix))
        if problemes:
            raise HTTPException(409, {"message": "Votre panier a changé : vérifiez les produits signalés.", "problemes": problemes})
        rdv_objets = {}
        for i, (p, q, prix) in enumerate(lignes):   # un rendez-vous = une prestation : quantité 1, créneau vérifié
            if normaliser_type(p.type_offre) == "service" and rendez_vous.get(p.id):
                rdv_objets[p.id] = await rdv_pour_commande(db, rendez_vous[p.id], u.id, p.id)
                lignes[i] = (p, 1, prix)

        commande_id = str(uuid.uuid4())
        par_boutique: dict = {}
        for p, q, prix in lignes:   # une sous-commande par boutique (un vendeur peut en avoir plusieurs)
            par_boutique.setdefault(boutique_du_produit(publiques, p)["id"], []).append((p, q, prix))
        lignes_db, sous_total, frais_total = [], 0.0, 0.0
        for bid, items in par_boutique.items():
            b = publiques["par_id"][bid]
            st_boutique = sum(q * prix for _, q, prix in items)
            # Frais de port sur les seuls produits : une boutique qui ne vend que des services n'en facture pas.
            st_produits = sum(q * prix for p, q, prix in items if normaliser_type(p.type_offre) == "produit")
            frais = frais_de_port(st_produits) if st_produits > 0 else 0.0
            sous_total += st_boutique
            frais_total += frais
            for n, (p, q, prix) in enumerate(items):
                type_offre = normaliser_type(p.type_offre)
                lignes_db.append(MarketplaceLigne(
                    commande_id=commande_id, acheteur_id=u.id, vendeur_id=p.user_id, produit_id=p.id,
                    boutique=b["nom"], boutique_slug=b["slug"], boutique_id=bid, titre=p.titre[:255],
                    type_offre=type_offre if type_offre == "service" else None,
                    rendez_vous_id=rdv_objets[p.id].id if p.id in rdv_objets else None,
                    image=next((i for i in (p.images or []) if isinstance(i, str)), ""),
                    prix_unitaire=_montant(prix), quantite=q, total=_montant(q * prix),
                    frais_port=_montant(frais if n == 0 else 0)))
        montant = round(sous_total + frais_total, 2)
        if montant < 0.5:
            raise HTTPException(422, "Le montant de la commande est trop faible pour un paiement en ligne.")
        nb = sum(q for _, q, _ in lignes)
        commande = CommerceOrder(
            id=commande_id, user_id=u.id, email=u.email or "", kind=KIND,
            title=f"Marketplace · {nb} article{'s' if nb > 1 else ''}", amount=_montant(montant), status="pending",
            metadata_json={"adresse": body.adresse.model_dump(), "sous_total": round(sous_total, 2),
                           "frais_port": round(frais_total, 2), "boutiques": len(par_boutique),
                           "retour": f"{url_vitrine()}/account/payment-success?commande={commande_id}"})
        db.add(commande)
        db.add_all(lignes_db)
        for r in rdv_objets.values():
            r.commande_id = commande_id
        await db.flush()

        prest = await paiements.pour_nouveau(db)
        if paiement_simule():
            paiements.enregistrer(commande, prest.nom, f"sim_{commande_id}")
            commande.metadata_json = {**commande.metadata_json, "simulation": True}
            ancien, commande.status = commande.status, "paid"
            await evenements.publier("commande.statut", db=db, commande=commande, ancien=ancien)
            await db.commit()
            return {"commande": _commande(commande, lignes_db), "checkoutUrl": commande.metadata_json["retour"],
                    "simulation": True}
        try:
            paiement = await g["_creer_paiement_commande"](commande, prest)
        except HTTPException:
            await db.rollback()
            raise
        paiements.enregistrer(commande, prest.nom, paiement.id)
        await db.commit()
        return {"commande": _commande(commande, lignes_db), "checkoutUrl": paiement.checkout_url, "simulation": False}

    async def _ma_commande(db, cid: str):
        u = await _compte(db)
        o = await db.get(CommerceOrder, cid)
        if not o or o.kind != KIND or o.user_id != u.id:
            raise HTTPException(404, "Commande introuvable.")
        return o

    @api.get("/marketplace/commandes")
    async def mes_commandes(db: AsyncSession = Depends(get_db)):
        u = await _compte(db)
        rows = (await db.execute(select(CommerceOrder).where(CommerceOrder.user_id == u.id, CommerceOrder.kind == KIND)
                                 .order_by(CommerceOrder.created_at.desc()).limit(100))).scalars().all()
        return {"items": [_commande(o, await _lignes_de(db, o.id)) for o in rows]}

    @api.get("/marketplace/commandes/{cid}")
    async def ma_commande(cid: str, db: AsyncSession = Depends(get_db)):
        o = await _ma_commande(db, cid)
        return _commande(o, await _lignes_de(db, o.id))

    @api.post("/marketplace/commandes/{cid}/verifier")
    async def verifier_paiement(cid: str, db: AsyncSession = Depends(get_db)):
        """Retour de la page de paiement : relit le paiement CHEZ LE FOURNISSEUR (même traitement que le webhook).
        Utile quand le webhook n'est pas joignable (développement local) ou en retard."""
        o = await _ma_commande(db, cid)
        pid = paiements.id_paiement(o)
        if o.status in ("pending", "open") and pid and not pid.startswith("sim_"):
            await paiements.rafraichir(db)
            await traiter_paiement(db, paiements.prestataire_de(o), pid)
            await db.refresh(o)
        return _commande(o, await _lignes_de(db, o.id))

    @api.get("/catalogue/configuration")
    async def configuration_publique():
        """Public : frais de port appliqués (affichés au panier avant connexion)."""
        return {"frais_port": _env_euros("MARKETPLACE_FRAIS_PORT") or 0.0, "franco": _env_euros("MARKETPLACE_FRANCO"),
                "par": "boutique", "simulation": paiement_simule()}

    # ══════════ Vendeur ══════════
    async def _vendeur(db):
        u = await _compte(db)
        if not await vendeur_actif(db, u):
            raise HTTPException(403, "Réservé aux comptes vendeur.")
        return u

    @api.get("/vendeur/marketplace/commandes")
    async def vendeur_commandes_marketplace(db: AsyncSession = Depends(get_db)):
        """Lignes PAYÉES des produits du vendeur, avec l'adresse de livraison (nécessaire pour expédier).
        Jamais l'e-mail de l'acheteur."""
        u = await _vendeur(db)
        lignes = (await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.vendeur_id == u.id,
                                                                  MarketplaceLigne.payee_le.is_not(None))
                                   .order_by(MarketplaceLigne.payee_le.desc()).limit(300))).scalars().all()
        commandes: dict = {}
        for l in lignes:
            c = commandes.get(l.commande_id)
            if c is None:
                o = await db.get(CommerceOrder, l.commande_id)
                c = commandes[l.commande_id] = {"id": l.commande_id, "numero": l.commande_id.split("-")[0].upper(),
                                                "payee_le": l.payee_le.isoformat() if l.payee_le else None,
                                                "adresse": (o.metadata_json or {}).get("adresse") if o else None,
                                                "lignes": [], "total": 0.0}
            c["lignes"].append({**_ligne(l), "rupture": l.rupture})
            c["total"] = round(c["total"] + float(l.total) + float(l.frais_port or 0), 2)
        compteurs = {e: sum(1 for l in lignes if l.statut == e) for e in ETAPES}
        return {"items": list(commandes.values()), "compteurs": compteurs}

    @api.put("/vendeur/marketplace/commandes/{cid}/suivi")
    async def vendeur_suivi_marketplace(cid: str, body: SuiviIn, db: AsyncSession = Depends(get_db)):
        """Met à jour l'expédition de TOUTES les lignes du vendeur dans cette commande."""
        u = await _vendeur(db)
        if body.etape not in ETAPES:
            raise HTTPException(422, "Étape inconnue.")
        lignes = (await db.execute(select(MarketplaceLigne).where(MarketplaceLigne.commande_id == cid,
                                                                  MarketplaceLigne.vendeur_id == u.id,
                                                                  MarketplaceLigne.payee_le.is_not(None),
                                                                  MarketplaceLigne.statut != "remboursee"))).scalars().all()
        if not lignes:
            raise HTTPException(404, "Commande introuvable.")
        # Services seuls : « expédiée » se lit « en cours », sans transporteur ; « livrée » se lit « réalisée ».
        services_seuls = all(l.type_offre == "service" for l in lignes)
        if body.etape == "expediee" and not services_seuls and not (body.transporteur.strip() and body.numero.strip()):
            raise HTTPException(422, "Indiquez le transporteur et le numéro de suivi.")
        for l in lignes:
            l.statut, l.maj_le = body.etape, utcnow()
            if body.transporteur.strip() or body.numero.strip():
                l.transporteur, l.numero_suivi = body.transporteur.strip(), body.numero.strip()
        o = await db.get(CommerceOrder, cid)
        notifier = g.get("notifier")
        if notifier and o and o.user_id and body.etape != "a_preparer":
            try:
                libelle = ("en cours" if body.etape == "expediee" else "réalisée") if services_seuls else                           ("expédiée" if body.etape == "expediee" else "livrée")
                await notifier(db, o.user_id, "commande", f"Commande {cid.split('-')[0].upper()} {libelle}",
                               f"{lignes[0].boutique} · {body.transporteur} {body.numero}".strip(" ·"),
                               f"{url_vitrine()}/account/orders/{cid}", tag=f"mp-suivi-{cid}", cle=f"mp-suivi-{cid}-{u.id}-{body.etape}")
            except Exception as e:  # noqa: BLE001
                log.warning("Notification acheteur non envoyée : %s", e)
        await db.commit()
        return {"ok": True, "etape": body.etape}

    # ══════════ Administration ══════════
    @api.get("/admin/marketplace/commandes")
    async def admin_commandes_marketplace(statut: str = "", db: AsyncSession = Depends(get_db)):
        # Administrateur Marketplace : administrateur central ET autorisation Marketplace explicite.
        if not await admin_marketplace(db, await _compte(db)):
            raise HTTPException(403, "Réservé aux administrateurs de la Marketplace.")
        q = select(CommerceOrder).where(CommerceOrder.kind == KIND)
        if statut:
            q = q.where(CommerceOrder.status == statut)
        rows = (await db.execute(q.order_by(CommerceOrder.created_at.desc()).limit(200))).scalars().all()
        return {"items": [{**_commande(o, await _lignes_de(db, o.id)), "email": o.email} for o in rows]}
