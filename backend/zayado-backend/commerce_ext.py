"""Commerce Zayado : commandes, paiements (Mollie ou Stripe, via services_externes.paiement) et accès privés.

Shopify reste la vitrine. Cette extension garde les commandes et les droits
chez Zayado afin que produits, services et SaaS passent par le même flux.
"""
import asyncio
from datetime import datetime, timedelta, timezone
import os
from typing import Optional
from services_partages.socle.fonctionnalites import shopify_actif  # MARKETPLACE_ACTIVE_Shopify
import uuid
from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, DateTime, JSON, String, Text, UniqueConstraint, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column
from services_externes.paiement import paiements
from services_partages.socle import evenements
from services_partages.socle.contexte import DEMO_USER_ID, uid_courant as _uid
from services_partages.socle.db import Base, async_session, get_db
from services_partages.socle.temps import utcnow



def est_membre_thesustain(cm) -> bool:
    """Membre TheSustain : connecté via TheSustain (SSO) OU a saisi le code membre TheSustain (code promo de type « thesustain »)."""
    return isinstance(cm, dict) and bool(cm.get("thesustain_sso") or cm.get("thesustain_code"))


# Essai réglé dans Admin › Prix (prioritaire sur les variables ESSAI_* de Railway). Rempli par prix_ext.
_ESSAI_ADMIN: dict = {}
ESSAI_JOURS_DEFAUT = 30   # décision du 20/12/2026 : 1 mois pour 1 € par défaut (réglable par l'admin)


def regler_essai_admin(jours: Optional[int] = None, prix: Optional[float] = None) -> None:
    """Appliqué par prix_ext au chargement des réglages : None = revenir à la configuration Railway / au défaut."""
    _ESSAI_ADMIN.clear()
    if jours:
        _ESSAI_ADMIN["jours"] = int(jours)
    if prix is not None:
        _ESSAI_ADMIN["prix"] = float(prix)


def essai_conf() -> dict:
    """Essai réellement appliqué au paiement. Ordre : réglage Admin › Prix, puis variables ESSAI_* de Railway,
    puis défaut (1 mois pour 1 €). Lu par commerce_ext, prix_ext (GET /api/tarifs/grille) et le tunnel, pour que
    les textes de l'appli disent toujours ce que le client obtient."""
    try:
        prix = float(os.environ.get("ESSAI_PRIX", "1"))
    except ValueError:
        prix = 1.0
    try:
        jours = int(os.environ.get("ESSAI_JOURS", str(ESSAI_JOURS_DEFAUT)))
    except ValueError:
        jours = ESSAI_JOURS_DEFAUT
    jours = int(_ESSAI_ADMIN.get("jours") or jours)
    prix = float(_ESSAI_ADMIN.get("prix", prix))
    # Offres ouvertes à l'essai à 1 € (Solo par défaut). ESSAI_PLAN (ancienne variable, une seule offre) reste lue.
    # Essai payant 1 € : Solo seulement. Rêveur a son propre essai GRATUIT d'un mois (voir /essai-reveur).
    brut = os.environ.get("ESSAI_PLANS") or os.environ.get("ESSAI_PLAN") or "serenite"
    plans = [x.strip().lower() for x in brut.split(",") if x.strip()] or ["serenite"]
    return {"actif": os.environ.get("ESSAI_ACTIF", "1").strip() not in ("0", "false", "non"),
            "prix": prix, "jours": jours, "plans": plans, "plan": "serenite" if "serenite" in plans else plans[0],
            "source": "admin" if _ESSAI_ADMIN else ("railway" if os.environ.get("ESSAI_JOURS") else "defaut")}


def install_commerce(g: dict) -> None:
    api = g["api"]
    User = g["User"]
    pricing = g.get("PRICING", {})
    VendorProduct = g.get("VendorProduct")
    VendorProfile = g.get("VendorProfile")
    exiger_role = g.get("exiger_role")

    class CommerceOrder(Base):
        __tablename__ = "commerce_orders"
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
        user_id: Mapped[str] = mapped_column(String(36), index=True, nullable=True)
        email: Mapped[str] = mapped_column(String(255), index=True, default="")
        kind: Mapped[str] = mapped_column(String(30), default="produit")
        title: Mapped[str] = mapped_column(String(255), default="")
        amount: Mapped[str] = mapped_column(String(20), default="0.00")
        currency: Mapped[str] = mapped_column(String(3), default="EUR")
        status: Mapped[str] = mapped_column(String(30), default="pending", index=True)
        mollie_payment_id: Mapped[str] = mapped_column(String(120), unique=True, nullable=True)
        # Fournisseur qui a créé le paiement (NULL = commande antérieure à Stripe = Mollie) et identifiant
        # du paiement chez un fournisseur autre que Mollie. Une commande garde toujours son fournisseur.
        prestataire: Mapped[str] = mapped_column(String(20), nullable=True)
        paiement_externe_id: Mapped[str] = mapped_column(String(120), unique=True, nullable=True)
        access_url: Mapped[str] = mapped_column(Text, nullable=True)
        metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
        created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
        updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    class Abonnement(Base):
        """Offre SaaS payée d'un utilisateur (1 ligne par utilisateur).
        fondateur=True : le tarif fondateur lui reste acquis à chaque renouvellement."""
        __tablename__ = "abonnements"
        user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
        plan: Mapped[str] = mapped_column(String(20), default="essentielle")
        cycle: Mapped[str] = mapped_column(String(10), default="mensuel")
        fondateur: Mapped[bool] = mapped_column(Boolean, default=False)
        fin: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
        essai_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)  # essai 1 € déjà utilisé
        updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
        # Prélèvement automatique (abonnement Mollie) : client + mandat + abonnement.
        mollie_customer_id: Mapped[str] = mapped_column(String(64), nullable=True)
        mollie_subscription_id: Mapped[str] = mapped_column(String(64), nullable=True)
        montant_ttc: Mapped[str] = mapped_column(String(20), nullable=True)   # montant des prochains prélèvements
        resilie: Mapped[bool] = mapped_column(Boolean, default=False)        # résilié : accès jusqu'à « fin », plus de prélèvement
        rappel_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)  # rappel « fin d'essai » envoyé
        plan_suivant: Mapped[str] = mapped_column(String(20), nullable=True)  # offre prise au prochain prélèvement (ex. Rêveur)
        # Fournisseur du prélèvement automatique (NULL = Mollie) et identifiants Stripe le cas échéant.
        prestataire: Mapped[str] = mapped_column(String(20), nullable=True)
        stripe_customer_id: Mapped[str] = mapped_column(String(64), nullable=True)
        stripe_subscription_id: Mapped[str] = mapped_column(String(64), nullable=True)

        @property
        def prelevement_id(self):
            """Abonnement de prélèvement en cours, quel que soit le fournisseur (un seul à la fois)."""
            return self.mollie_subscription_id or self.stripe_subscription_id

    class EquipeMembre(Base):
        """Offre Équipe : le titulaire invite jusqu'à 2 personnes, qui ont chacune un espace Solo."""
        __tablename__ = "equipe_membres"
        __table_args__ = (UniqueConstraint("owner_id", "email", name="uq_equipe_owner_email"),)
        id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
        owner_id: Mapped[str] = mapped_column(String(36), index=True)
        email: Mapped[str] = mapped_column(String(255), index=True)
        created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    PLACES_EQUIPE = {"business": 2, "entreprise": 20}

    # ── Essai « 1 mois pour 1 € » (modèle Shopify) — plus d'offre gratuite ──
    # ESSAI_ACTIF=0 pour couper · ESSAI_PRIX (TTC, défaut 1) · ESSAI_JOURS (défaut 30, Admin › Prix prioritaire) · ESSAI_PLANS (défaut serenite) · ESSAI_REVEUR_JOURS (Rêveur gratuit, défaut 30)
    _essai_conf = essai_conf  # défini au niveau du module : lu aussi par prix_ext (GET /api/tarifs/grille)

    # ── Tarif fondateur (réglable sur Railway, sans toucher au code) ──
    # FONDATEUR_ACTIF=0 pour couper l'offre · FONDATEUR_FIN=AAAA-MM-JJ · FONDATEUR_PLACES=100
    PRIX_FONDATEUR = {"serenite": {"mensuel": 24.0, "annuel": 228.0}, "pro": {"mensuel": 49.0, "annuel": 468.0}}
    g["PRIX_FONDATEUR"] = PRIX_FONDATEUR  # modifiable depuis Admin › Prix (prix_ext.py), sans redéploiement

    def _fondateur_fin() -> str:
        return os.environ.get("FONDATEUR_FIN", "2026-12-31").strip()

    def _fondateur_places() -> int:
        try:
            return max(0, int(os.environ.get("FONDATEUR_PLACES", "100")))
        except ValueError:
            return 100

    async def _fondateurs_inscrits(db) -> int:
        return (await db.execute(select(func.count()).select_from(Abonnement).where(Abonnement.fondateur.is_(True)))).scalar_one()

    async def _offre_fondateur_ouverte(db) -> bool:
        if os.environ.get("FONDATEUR_ACTIF", "1").strip() in ("0", "false", "non"):
            return False
        try:
            if datetime.now(timezone.utc).date().isoformat() > _fondateur_fin():
                return False
        except Exception:  # noqa: BLE001
            pass
        return await _fondateurs_inscrits(db) < _fondateur_places()

    @api.get("/tarifs/fondateur")
    async def tarifs_fondateur(db: AsyncSession = Depends(get_db)):
        """Public : état de l'offre fondateur pour la page Tarifs."""
        ouverte = await _offre_fondateur_ouverte(db)
        return {"ouverte": ouverte, "fin": _fondateur_fin(), "places": _fondateur_places(),
                "places_restantes": max(0, _fondateur_places() - await _fondateurs_inscrits(db)),
                "prix": PRIX_FONDATEUR}

    def _aware(d):
        return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)) if d else None

    def _actif(a) -> bool:
        fin = _aware(a.fin) if a else None
        return bool(a and a.plan != "essentielle" and fin and fin > datetime.now(timezone.utc))

    async def _titulaire_equipe(db, uid: str):
        """Si l'utilisateur est membre d'une équipe dont le titulaire a une offre active : (titulaire, abonnement)."""
        u = await db.get(User, uid)
        if not u or not u.email:
            return None
        for m in (await db.execute(select(EquipeMembre).where(EquipeMembre.email == u.email.strip().lower()))).scalars():
            ab = await db.get(Abonnement, m.owner_id)
            if _actif(ab) and ab.plan in PLACES_EQUIPE:
                return m.owner_id, ab
        return None

    async def acces_actif(db, uid: str) -> bool:
        """Offre payée en cours, rôle interne (admin/vendeur) ou membre d'une équipe."""
        a = await db.get(Abonnement, uid)
        if _actif(a):
            return True
        u = await db.get(User, uid)
        if u and u.role in ("admin", "vendeur"):
            return True
        return bool(await _titulaire_equipe(db, uid))

    g["_acces_actif"] = acces_actif
    g["_titulaire_equipe"] = _titulaire_equipe
    g["_abonnement_actif"] = _actif
    g["EquipeMembre"] = EquipeMembre
    g["PLACES_EQUIPE"] = PLACES_EQUIPE

    @api.get("/abonnement")
    async def mon_abonnement(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        a = await db.get(Abonnement, uid)
        # Offre choisie à l'onboarding mais pas encore payée : on l'indique.
        attente = None
        VP = g.get("VisionProfile")
        p = None
        if VP is not None:
            p = (await db.execute(select(VP).where(VP.user_id == uid))).scalar_one_or_none()
            cm = (getattr(p, "contexte_metier", None) or {}) if p else {}
            attente = cm.get("plan_souhaite") if isinstance(cm, dict) else None
        plan = a.plan if a else "essentielle"
        if attente in (None, "", "essentielle") or attente == plan:
            attente = None
        conf = _essai_conf()
        fin = _aware(a.fin) if a else None
        actif = _actif(a)
        u = await db.get(User, uid)
        role_interne = bool(u and u.role in ("admin", "vendeur"))
        # Membre d'une équipe : espace Solo offert par le titulaire (tant que son offre court).
        equipe = None
        if not actif:
            t = await _titulaire_equipe(db, uid)
            if t:
                owner = await db.get(User, t[0])
                equipe = {"titulaire": owner.email if owner else "", "fin": _aware(t[1].fin).isoformat()}
                if p is not None and p.plan != "serenite":
                    p.plan = "serenite"
                    await db.commit()
            elif p is not None and p.plan != "essentielle" and not (a and a.fin) and not role_interne:
                # Retiré de l'équipe (ou équipe arrêtée) : l'espace se met en pause.
                p.plan = "essentielle"
                await db.commit()
        essai = {"disponible": conf["actif"] and not (a and (a.essai_le or (a.plan != "essentielle" and a.fin))),
                 "prix": conf["prix"], "jours": conf["jours"], "plan": conf["plan"], "plans": conf["plans"],
                 "reveur_gratuit_jours": _jours_reveur()}
        # Membre TheSustain connecté par SSO : l'espace Ma Foi lui est ouvert
        # même sans offre Zayado (voir AccesGate côté front).
        thesustain = bool(p is not None and est_membre_thesustain(getattr(p, "contexte_metier", None)))
        # Salarié / invité d'une équipe « Ton entreprise » (tables ent_*) : il n'a besoin d'AUCUNE offre.
        # Sans ce signal, l'interface le prenait pour un compte sans offre et le renvoyait payer le Cockpit.
        salarie = None
        invitation = None
        EntM = g.get("EntMembre")
        if EntM is not None:
            try:
                em = (await db.execute(select(EntM).where(EntM.user_id == uid, EntM.statut == "actif"))).scalars().first()
                if em:
                    org = await db.get(g["Organisation"], em.org_id) if g.get("Organisation") is not None else None
                    salarie = {"org": getattr(org, "nom", "") or "", "role": em.role}
                # Invitation envoyée À SON ADRESSE et pas encore acceptée : on la lui présente tout de suite
                # (le lien ouvert dans une autre appli/navigateur perd sa mémoire locale, et le salarié partait alors payer).
                if not salarie and u and u.email:
                    inv = (await db.execute(select(EntM).where(EntM.email == u.email.strip().lower(), EntM.statut == "invite",
                                                               EntM.token.isnot(None)))).scalars().first()
                    exp = inv.token_expire if inv else None
                    if exp is not None and exp.tzinfo is None:
                        exp = exp.replace(tzinfo=timezone.utc)
                    if inv and (not exp or exp > datetime.now(timezone.utc)):
                        invitation = inv.token
            except Exception:  # noqa: BLE001 - jamais bloquer /abonnement pour ça
                salarie = None
        base = {"plan_en_attente": attente, "essai": essai, "thesustain": thesustain, "salarie": salarie, "invitation": invitation,
                "remise_thesustain": _remise_thesustain() if thesustain else 0,
                "acces": "actif" if (actif or role_interne or equipe) else "aucun",
                "en_essai": bool(actif and a.cycle == "essai"), "equipe": equipe, "role_interne": role_interne}
        if not a:
            return {"plan": "serenite" if equipe else "essentielle", "fondateur": False, "fin": None, **base,
                    "renouvellement": None}
        renouv = None
        if actif:
            renouv = {"automatique": bool(a.prelevement_id and not a.resilie), "resilie": bool(a.resilie),
                      "date": fin.date().isoformat() if fin else None, "montant_ttc": a.montant_ttc,
                      "plan_suivant": a.plan_suivant}
        return {"plan": a.plan if actif or not equipe else "serenite", "cycle": a.cycle, "fondateur": bool(a.fondateur),
                "fin": fin.isoformat() if fin else None, "renouvellement": renouv, **base}

    async def _verifier_expiration(db, uid: str, profil) -> None:
        """Abonnement échu → retour à l'offre gratuite (appelé au chargement de l'appli)."""
        a = await db.get(Abonnement, uid)
        if not a or not a.fin:
            return
        fin = a.fin if a.fin.tzinfo else a.fin.replace(tzinfo=timezone.utc)
        if fin < datetime.now(timezone.utc) and profil.plan == a.plan and a.plan != "essentielle":
            profil.plan = "essentielle"
            await db.commit()

    def _jours_reveur() -> int:
        try:
            return max(0, int(os.environ.get("ESSAI_REVEUR_JOURS", "30")))
        except ValueError:
            return 30

    @api.post("/essai-reveur")
    async def essai_reveur(db: AsyncSession = Depends(get_db)):
        """Rêveur offert pendant 1 mois, sans carte bancaire. Une seule période d'essai par compte (comme l'essai Solo).
        À la fin : retour à l'offre gratuite, sauf si la personne a choisi une offre entre-temps."""
        uid = _uid()
        jours = _jours_reveur()
        if not jours:
            raise HTTPException(400, "L'essai gratuit de Rêveur n'est pas ouvert pour le moment.")
        a = await db.get(Abonnement, uid)
        if a and (a.essai_le or (a.plan != "essentielle" and a.fin)):
            raise HTTPException(409, "Tu as déjà profité d'une période d'essai ou d'une offre sur ce compte.")
        if not a:
            a = Abonnement(user_id=uid)
            db.add(a)
        maintenant = datetime.now(timezone.utc)
        a.plan, a.cycle, a.fin, a.essai_le, a.updated_at = "reveur", "essai", maintenant + timedelta(days=jours), maintenant, utcnow()
        profil = await g["_profil"](db, uid)
        profil.plan = "reveur"
        await db.commit()
        return {"ok": True, "plan": "reveur", "fin": a.fin.isoformat(), "jours": jours}

    g["Abonnement"] = Abonnement
    g["_verifier_expiration"] = _verifier_expiration

    class CheckoutIn(BaseModel):
        kind: str = Field(pattern="^(produit|service|saas)$")
        title: str = Field(min_length=2, max_length=255)
        amount: float = Field(gt=0, le=100000)
        email: str = Field(min_length=5, max_length=255)
        product_id: str | None = None
        service_id: str | None = None
        access_url: str | None = None
        metadata: dict = {}

    class SaasCheckoutIn(BaseModel):
        plan: str
        cycle: str = Field(default="mensuel", pattern="^(mensuel|annuel|essai)$")
        email: str | None = None
        essai: bool = False

    def _tva() -> float:
        # TheSustain / Zayado n'est pas assujettie à la TVA : les montants de
        # PRICING / PRIX_FONDATEUR sont donc déjà les montants finaux encaissés
        # (TTC = HT ici). On ne rajoute plus de TVA dessus, quoi que contienne
        # une éventuelle variable TVA_TAUX historique sur Railway.
        return 0.0

    def _remise_thesustain() -> float:
        """Remise automatique des membres TheSustain (connexion SSO) sur la grille : 30 % par défaut.
        Réglable sur Railway (THESUSTAIN_REMISE_PCT, 0 pour couper), sans toucher au code."""
        try:
            v = float(os.environ.get("THESUSTAIN_REMISE_PCT", "30"))
        except ValueError:
            v = 30.0
        return min(max(v, 0.0), 90.0) / 100.0

    async def _remise_membre(db, uid: str) -> float:
        """Remise applicable à CE compte : celle de TheSustain si le compte s'est connecté via TheSustain."""
        VP = g.get("VisionProfile")
        if VP is None or not uid or uid == DEMO_USER_ID:
            return 0.0
        p = (await db.execute(select(VP).where(VP.user_id == uid))).scalar_one_or_none()
        cm = (getattr(p, "contexte_metier", None) or {}) if p else {}
        return _remise_thesustain() if est_membre_thesustain(cm) else 0.0

    def _frontend_url() -> str:
        return os.environ.get("PUBLIC_FRONTEND_URL", "https://app.zayado.net").rstrip("/")

    def _services() -> dict:
        """Services vendus à l'unité : ZAYADO_SERVICE_OFFERS (Railway), puis les prix saisis dans Admin › Prix."""
        import json
        try:
            base = json.loads(os.environ.get("ZAYADO_SERVICE_OFFERS", "{}"))
        except json.JSONDecodeError:
            base = {}
        if not isinstance(base, dict):
            base = {}
        for sid, o in (g.get("SERVICES_PRIX") or {}).items():
            base[sid] = {**(base.get(sid) or {}), **o}
        return base

    # Identifiants client / abonnement de l'Abonnement chez chaque fournisseur (données, pas de condition).
    CHAMPS_ABONNEMENT = {"mollie": ("mollie_customer_id", "mollie_subscription_id"),
                         "stripe": ("stripe_customer_id", "stripe_subscription_id")}

    def _client_de(a, nom: str):
        return getattr(a, CHAMPS_ABONNEMENT[nom][0], None) if a else None

    def _abonnement_de(a, nom: str):
        return getattr(a, CHAMPS_ABONNEMENT[nom][1], None) if a else None

    async def _client(db, user, prest) -> str:
        """Client du compte chez le fournisseur (créé une fois) : il porte le moyen de paiement des prélèvements."""
        a = await db.get(Abonnement, user.id)
        if not a:
            a = Abonnement(user_id=user.id)
            db.add(a)
        champ = CHAMPS_ABONNEMENT[prest.nom][0]
        if not getattr(a, champ):
            setattr(a, champ, await prest.creer_client(user.email or "Client Zayado", user.email, {"user_id": user.id}))
        return getattr(a, champ)

    def _retour(order: CommerceOrder) -> str:
        # Marketplace : adresse de retour calculée par le serveur (marketplace_commandes_ext), jamais par le client.
        if order.kind == "marketplace" and (order.metadata_json or {}).get("retour"):
            return order.metadata_json["retour"]
        # Abonnement SaaS : retour sur /activer, qui attend la validation du paiement puis
        # ouvre le cockpit (avant : liste « Mon espace », sans suite logique).
        return (f"{_frontend_url()}/activer?payment=pending&order={order.id}" if order.kind == "saas"
                else f"{_frontend_url()}/mon-espace?payment=pending&order={order.id}")

    async def _creer_paiement(order: CommerceOrder, prest, customer_id: str | None = None):
        # Avec un client : 1er paiement d'un abonnement, le fournisseur enregistre le moyen de paiement
        # (mandat Mollie, carte Stripe) pour les prélèvements suivants.
        return await prest.creer_paiement(
            montant=f"{float(order.amount):.2f}", devise=order.currency, description=f"Zayado · {order.title}"[:255],
            retour_url=_retour(order), client_id=customer_id, premier=bool(customer_id), cle_idempotence=order.id,
            metadata={"order_id": order.id, "kind": order.kind, "user_id": order.user_id or "", "email": order.email})

    async def _payer_abonnement(db, user, order: CommerceOrder, prest) -> dict:
        """1er paiement d'un abonnement (offre ou essai) chez le fournisseur actif."""
        cid = await _client(db, user, prest)
        try:
            payment = await _creer_paiement(order, prest, cid)
        except HTTPException as e:
            # Client créé avec une autre clé (test ↔ live) : on en recrée un, une seule fois.
            if "customer" not in str(e.detail).lower():
                raise
            a_client = await db.get(Abonnement, user.id)
            setattr(a_client, CHAMPS_ABONNEMENT[prest.nom][0], None)
            payment = await _creer_paiement(order, prest, await _client(db, user, prest))
        paiements.enregistrer(order, prest.nom, payment.id)
        await db.commit()
        return {"ok": True, "checkoutUrl": payment.checkout_url, "paymentId": payment.id, "order": _serialise(order)}

    def _serialise(order: CommerceOrder) -> dict:
        return {"id": order.id, "kind": order.kind, "title": order.title, "amount": order.amount,
                "currency": order.currency, "status": order.status, "access_url": order.access_url,
                "payment_id": paiements.id_paiement(order), "prestataire": paiements.prestataire_de(order), "created_at": order.created_at.isoformat() if order.created_at else None}

    @api.get("/commerce/offers/{kind}/{offer_id}")
    async def commerce_offer(kind: str, offer_id: str, db: AsyncSession = Depends(get_db)):
        if kind == "produit":
            if not VendorProduct:
                raise HTTPException(404, "Offre introuvable.")
            product = (await db.execute(select(VendorProduct).where(VendorProduct.id == offer_id,
                                                                      VendorProduct.statut == "publie"))).scalar_one_or_none()
            if not product:
                raise HTTPException(404, "Offre introuvable.")
            return {"kind": kind, "id": product.id, "title": product.titre,
                    "amount": float(str(product.prix).replace(",", ".")), "currency": "EUR"}
        if kind == "service":
            offer = _services().get(offer_id)
            if offer:
                return {"kind": kind, "id": offer_id, "title": offer.get("title", "Service Zayado"),
                        "amount": float(offer.get("amount", 0)), "currency": "EUR"}
        raise HTTPException(404, "Offre introuvable.")

    @api.post("/checkout")
    async def saas_checkout(body: SaasCheckoutIn, db: AsyncSession = Depends(get_db)):
        prest = await paiements.pour_nouveau(db)
        if body.essai or body.cycle == "essai":
            return await _checkout_essai(body, db, prest)
        plan = pricing.get(body.plan.lower())
        if not plan or plan.get(body.cycle) is None:
            raise HTTPException(400, "Cette offre est sur devis ou n'existe pas.")
        amount_ht = float(plan[body.cycle])
        if amount_ht <= 0:
            raise HTTPException(400, "Ce forfait est gratuit : aucun paiement requis.")
        # Tarif fondateur : acquis à vie pour qui l'a déjà, sinon tant que l'offre est ouverte.
        cle_plan = body.plan.lower()
        fondateur = False
        if cle_plan in PRIX_FONDATEUR:
            deja = await db.get(Abonnement, _uid())
            if (deja and deja.fondateur) or await _offre_fondateur_ouverte(db):
                amount_ht = PRIX_FONDATEUR[cle_plan][body.cycle]
                fondateur = True
        # Entreprise non assujettie à la TVA : le montant encaissé = le montant affiché.
        tva = _tva()
        amount = round(amount_ht * (1 + tva), 2)
        if plan.get("ttc") and not fondateur:
            # Offre affichée TTC : le client paie exactement le prix affiché.
            amount = float(plan["ttc"][body.cycle])
            amount_ht = round(amount / (1 + tva), 2)
        uid = _uid()
        user = None if uid == DEMO_USER_ID else await db.get(User, uid)
        if not user:
            raise HTTPException(401, "Connecte-toi avant de souscrire.")
        # Membre TheSustain : -30 % automatique sur la grille. Jamais cumulé avec le tarif fondateur :
        # on encaisse le prix le plus bas des deux.
        remise = await _remise_membre(db, uid)
        membre = False
        if remise > 0:
            brut = float(plan["ttc"][body.cycle]) if plan.get("ttc") else round(float(plan[body.cycle]) * (1 + tva), 2)
            remisé = round(brut * (1 - remise), 2)
            if remisé < amount:
                amount, amount_ht, membre = remisé, round(remisé / (1 + tva), 2), True
        order = CommerceOrder(user_id=uid, email=(body.email or user.email).strip().lower(), kind="saas",
                              title=f"Zayado {plan['label']}{' (tarif fondateur)' if fondateur and not membre else ''}{' (membre TheSustain -' + str(round(remise * 100)) + ' %)' if membre else ''} · {body.cycle} · TTC", amount=f"{amount:.2f}",
                              access_url=f"{_frontend_url()}/app",
                              metadata_json={"plan": body.plan.lower(), "cycle": body.cycle, "montant_ht": f"{amount_ht:.2f}", "tva_taux": tva,
                                             "fondateur": fondateur and not membre, "membre_thesustain": membre, "recurrent_ttc": f"{amount:.2f}",
                                             "intervalle": "12 months" if body.cycle == "annuel" else "1 month"})
        db.add(order)
        await db.flush()
        return await _payer_abonnement(db, user, order, prest)

    async def _checkout_essai(body: SaasCheckoutIn, db: AsyncSession, prest) -> dict:
        """Essai payant : un seul par compte, prix TTC fixe, sur l'offre d'entrée.
        Le tarif fondateur est réservé dès l'essai (s'il est ouvert) pour la suite."""
        conf = _essai_conf()
        if not conf["actif"]:
            raise HTTPException(400, "L'offre d'essai n'est plus disponible.")
        cible = body.plan.lower()
        if cible not in conf["plans"]:
            noms = " et ".join(pricing.get(x, {}).get("label", x) for x in conf["plans"])
            raise HTTPException(400, f"L'essai à {conf['prix']:g} € concerne uniquement : {noms}.")
        uid = _uid()
        user = None if uid == DEMO_USER_ID else await db.get(User, uid)
        if not user:
            raise HTTPException(401, "Connecte-toi avant de commencer ton essai.")
        a = await db.get(Abonnement, uid)
        if a and (a.essai_le or (a.plan != "essentielle" and a.fin)):
            raise HTTPException(409, "Tu as déjà profité de l'essai : choisis ta formule pour continuer.")
        fondateur = bool(cible in PRIX_FONDATEUR and await _offre_fondateur_ouverte(db))
        prix = round(conf["prix"], 2)
        label = pricing.get(cible, {}).get("label", "Solo")
        # Après l'essai : prélèvement mensuel automatique (tarif fondateur s'il est réservé).
        ttc = pricing.get(cible, {}).get("ttc")  # offre affichée TTC (Rêveur) : on reprend exactement le prix affiché
        if fondateur:
            suite = round(PRIX_FONDATEUR[cible]["mensuel"] * (1 + _tva()), 2)
        elif ttc:
            suite = float(ttc["mensuel"])
        else:
            suite = round(float(pricing.get(cible, {}).get("mensuel") or 0) * (1 + _tva()), 2)
        remise = await _remise_membre(db, uid)
        if remise > 0:
            brut = float(ttc["mensuel"]) if ttc else round(float(pricing.get(cible, {}).get("mensuel") or 0) * (1 + _tva()), 2)
            suite = min(suite, round(brut * (1 - remise), 2))
        order = CommerceOrder(user_id=uid, email=(body.email or user.email).strip().lower(), kind="saas",
                              title=f"Zayado {label} · essai {conf['jours'] // 30} mois · TTC", amount=f"{prix:.2f}",
                              access_url=f"{_frontend_url()}/app",
                              metadata_json={"plan": cible, "cycle": "essai", "essai": True, "jours": conf["jours"],
                                             "montant_ttc": f"{prix:.2f}", "fondateur": fondateur,
                                             "recurrent_ttc": f"{suite:.2f}", "intervalle": "1 month"})
        db.add(order)
        await db.flush()
        return await _payer_abonnement(db, user, order, prest)

    @api.post("/commerce/checkout")
    async def commerce_checkout(body: CheckoutIn, db: AsyncSession = Depends(get_db)):
        prest = await paiements.pour_nouveau(db)
        uid = _uid()
        user = None if uid == DEMO_USER_ID else await db.get(User, uid)
        if not user:
            raise HTTPException(401, "Connecte-toi avant de commencer un achat.")
        email = body.email.strip().lower()
        title, amount = body.title.strip(), body.amount
        if body.kind == "produit":
            if not VendorProduct or not body.product_id:
                raise HTTPException(400, "Produit Zayado manquant.")
            product = (await db.execute(select(VendorProduct).where(VendorProduct.id == body.product_id,
                                                                      VendorProduct.statut == "publie"))).scalar_one_or_none()
            if not product:
                raise HTTPException(404, "Produit indisponible.")
            title, amount = product.titre, float(str(product.prix).replace(",", "."))
        elif body.kind == "service":
            offer = _services().get(body.service_id or "")
            if not offer:
                raise HTTPException(404, "Service indisponible.")
            title, amount = str(offer.get("title", title)), float(offer.get("amount", 0))
            if amount <= 0:
                raise HTTPException(400, "Le service n'a pas de tarif valide.")
        order = CommerceOrder(user_id=uid, email=email, kind=body.kind, title=title,
                              amount=f"{amount:.2f}", access_url=body.access_url,
                              metadata_json={**(body.metadata or {}), "product_id": body.product_id or ""})
        db.add(order)
        await db.flush()
        payment = await _creer_paiement(order, prest)
        paiements.enregistrer(order, prest.nom, payment.id)
        order.updated_at = utcnow()
        await db.commit()
        return {"ok": True, "order": _serialise(order), "checkoutUrl": payment.checkout_url}

    @api.get("/commerce/orders")
    async def commerce_orders(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        if uid == DEMO_USER_ID:
            raise HTTPException(401, "Connecte-toi pour consulter tes achats.")
        rows = (await db.execute(select(CommerceOrder).where(CommerceOrder.user_id == uid)
                                 .order_by(CommerceOrder.created_at.desc()))).scalars().all()
        return {"items": [_serialise(row) for row in rows]}

    @api.get("/commerce/orders/{order_id}")
    async def commerce_order(order_id: str, db: AsyncSession = Depends(get_db)):
        row = (await db.execute(select(CommerceOrder).where(CommerceOrder.id == order_id,
                                                              CommerceOrder.user_id == _uid()))).scalar_one_or_none()
        if not row:
            raise HTTPException(404, "Commande introuvable.")
        return _serialise(row)

    @api.get("/admin/commerce/stats")
    async def admin_commerce_stats(db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        total = (await db.execute(select(func.count()).select_from(CommerceOrder))).scalar_one()
        paid = (await db.execute(select(func.count()).select_from(CommerceOrder).where(CommerceOrder.status == "paid"))).scalar_one()
        rows = (await db.execute(select(CommerceOrder.status, func.count()).group_by(CommerceOrder.status))).all()
        return {"total": total, "paid": paid, "by_status": {status: count for status, count in rows}}

    @api.get("/admin/commerce/orders")
    async def admin_commerce_orders(status: str | None = None, limit: int = 100,
                                     db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        query = select(CommerceOrder).order_by(CommerceOrder.created_at.desc()).limit(min(max(limit, 1), 250))
        if status:
            query = select(CommerceOrder).where(CommerceOrder.status == status).order_by(CommerceOrder.created_at.desc()).limit(min(max(limit, 1), 250))
        rows = (await db.execute(query)).scalars().all()
        return {"items": [{**_serialise(row), "email": row.email, "user_id": row.user_id,
                            "updated_at": row.updated_at.isoformat() if row.updated_at else None} for row in rows]}

    @api.patch("/admin/commerce/orders/{order_id}/status")
    async def admin_commerce_order_status(order_id: str, body: dict,
                                           db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        allowed = {"pending", "paid", "authorized", "failed", "canceled", "expired", "refunded"}
        status = str(body.get("status") or "").strip().lower()
        if status not in allowed:
            raise HTTPException(422, "Statut invalide.")
        row = await db.get(CommerceOrder, order_id)
        if not row:
            raise HTTPException(404, "Commande introuvable.")
        row.status, row.updated_at = status, utcnow()
        await db.commit()
        return _serialise(row)

    @api.get("/admin/commerce/products")
    async def admin_commerce_products(db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        rows = (await db.execute(select(VendorProduct).order_by(VendorProduct.maj_le.desc()))).scalars().all() if VendorProduct else []
        users = {u.id: u for u in (await db.execute(select(User))).scalars()}
        return {"items": [{"id": p.id, "title": p.titre, "price": p.prix, "status": p.statut,
                            "vendor": p.vendeur, "vendor_email": users.get(p.user_id).email if users.get(p.user_id) else None,
                            "shopify_id": p.shopify_id, "updated_at": p.maj_le.isoformat() if p.maj_le else None}
                           for p in rows]}

    @api.get("/admin/commerce/vendors")
    async def admin_commerce_vendors(db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        """Comptes vendeurs + ex-vendeurs ayant encore une boutique (pour pouvoir les gérer)."""
        ids_boutique = set((await db.execute(select(VendorProfile.user_id))).scalars()) if VendorProfile else set()
        users = list((await db.execute(select(User).where(
            (User.role == "vendeur") | (User.id.in_(ids_boutique))).order_by(User.email))).scalars())
        result = []
        for user in users:
            products = (await db.execute(select(func.count()).select_from(VendorProduct).where(VendorProduct.user_id == user.id))).scalar_one() if VendorProduct else 0
            publies = (await db.execute(select(func.count()).select_from(VendorProduct).where(
                VendorProduct.user_id == user.id, VendorProduct.statut == "publie"))).scalar_one() if VendorProduct else 0
            profile = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == user.id))).scalar_one_or_none() if VendorProfile else None
            data = (profile.data or {}) if profile else {}
            result.append({"id": user.id, "email": user.email, "role": user.role,
                           "shop": data.get("nom_boutique", ""), "products": products, "publies": publies,
                           "suspendu": user.role != "vendeur" and user.role != "admin",
                           "profil": {k: data.get(k, "") for k in ("nom_boutique", "description", "email_contact", "telephone", "siret", "site", "lien_contrat")}})
        return {"items": result}

    # ── Gestion des comptes vendeurs par l'admin (modifier / suspendre / supprimer) ──
    CHAMPS_PROFIL_VENDEUR = ("nom_boutique", "description", "email_contact", "telephone", "siret", "site", "lien_contrat")

    @api.put("/admin/commerce/vendors/{user_id}")
    async def admin_vendeur_modifier(user_id: str, body: dict, db: AsyncSession = Depends(get_db),
                                     _role=Depends(exiger_role("admin"))):
        u = await db.get(User, user_id)
        if not u:
            raise HTTPException(404, "Compte introuvable.")
        profil = {k: str(v)[:500] for k, v in ((body or {}).get("profil") or {}).items() if k in CHAMPS_PROFIL_VENDEUR}
        if profil and VendorProfile:
            row = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == user_id))).scalar_one_or_none()
            if not row:
                row = VendorProfile(user_id=user_id, data={})
                db.add(row)
            ancien_nom = (row.data or {}).get("nom_boutique")
            row.data = {**(row.data or {}), **profil}
            # Le nom de boutique est recopié sur chaque fiche produit : on le garde aligné.
            if VendorProduct and profil.get("nom_boutique") and profil["nom_boutique"] != ancien_nom:
                for p in (await db.execute(select(VendorProduct).where(VendorProduct.user_id == user_id))).scalars():
                    p.vendeur = profil["nom_boutique"]
        if "suspendu" in (body or {}) and u.role != "admin":
            if body["suspendu"]:
                u.role = "client"   # plus d'accès à l'espace vendeur ; fiches mises hors ligne
                if VendorProduct:
                    for p in (await db.execute(select(VendorProduct).where(VendorProduct.user_id == user_id,
                                                                            VendorProduct.statut.in_(["publie", "en_attente"])))).scalars():
                        p.statut, p.maj_le = "brouillon", utcnow()
            else:
                u.role = "vendeur"
        await db.commit()
        return {"ok": True, "role": u.role}

    @api.delete("/admin/commerce/vendors/{user_id}")
    async def admin_vendeur_supprimer(user_id: str, db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        """Supprime le COMPTE VENDEUR (boutique + fiches produit) — pas le compte utilisateur,
        qui redevient un simple client. Les commandes passées restent en base (comptabilité)."""
        u = await db.get(User, user_id)
        if not u:
            raise HTTPException(404, "Compte introuvable.")
        shopify = []
        if VendorProduct:
            for p in list((await db.execute(select(VendorProduct).where(VendorProduct.user_id == user_id))).scalars()):
                if p.shopify_id:
                    shopify.append(p.titre)
                await db.delete(p)
        if VendorProfile:
            row = (await db.execute(select(VendorProfile).where(VendorProfile.user_id == user_id))).scalar_one_or_none()
            if row:
                await db.delete(row)
        if u.role == "vendeur":
            u.role = "client"
        await db.commit()
        return {"ok": True, "a_retirer_de_shopify": shopify if shopify_actif() else []}

    class AdminProduitIn(BaseModel):
        titre: str | None = None
        description: str | None = None
        prix: str | None = None
        stock: int | None = None
        categorie: str | None = None
        statut: str | None = None

    @api.put("/admin/commerce/products/{pid}")
    async def admin_produit_modifier(pid: str, body: AdminProduitIn, db: AsyncSession = Depends(get_db),
                                     _role=Depends(exiger_role("admin"))):
        p = await db.get(VendorProduct, pid) if VendorProduct else None
        if not p:
            raise HTTPException(404, "Produit introuvable.")
        if body.titre is not None and body.titre.strip():
            p.titre = body.titre.strip()[:255]
        if body.description is not None:
            p.description = body.description[:20000]
        if body.prix is not None:
            p.prix = body.prix.strip()[:20] or "0"
        if body.stock is not None:
            p.stock = max(0, body.stock)
        if body.categorie is not None:
            p.categorie = body.categorie[:120]
        if body.statut is not None:
            if body.statut not in ("brouillon", "en_attente", "publie", "refuse"):
                raise HTTPException(422, "Statut invalide.")
            p.statut = body.statut
        p.maj_le = utcnow()
        await db.commit()
        return {"ok": True, "id": p.id, "statut": p.statut}

    @api.delete("/admin/commerce/products/{pid}")
    async def admin_produit_supprimer(pid: str, db: AsyncSession = Depends(get_db), _role=Depends(exiger_role("admin"))):
        p = await db.get(VendorProduct, pid) if VendorProduct else None
        if not p:
            raise HTTPException(404, "Produit introuvable.")
        shopify = bool(p.shopify_id) and shopify_actif()
        await db.delete(p)
        await db.commit()
        return {"ok": True, "a_retirer_de_shopify": shopify}

    logger = g.get("logger")

    def _log(msg, *args):
        if logger:
            logger.warning(msg, *args)

    async def _creer_abonnement(a, meta: dict, plan_label: str, prest) -> None:
        """Programme les prélèvements automatiques chez `prest` à partir de la fin de la période payée.
        Un prélèvement en cours (même chez l'autre fournisseur) est d'abord arrêté : jamais deux à la fois."""
        client = _client_de(a, prest.nom)
        if not (client and meta.get("recurrent_ttc") and a.fin):
            return
        ancien = paiements.pour(a.prestataire)
        if _abonnement_de(a, ancien.nom):  # changement d'offre ou de fournisseur : l'ancien prélèvement s'arrête
            try:
                await ancien.annuler_abonnement(_client_de(a, ancien.nom), _abonnement_de(a, ancien.nom))
                setattr(a, CHAMPS_ABONNEMENT[ancien.nom][1], None)
            except HTTPException as e:
                _log("Ancien abonnement %s non annulé : %s", ancien.nom, e.detail)
        montant = f"{float(meta['recurrent_ttc']):.2f}"
        sub = await prest.creer_abonnement(
            client_id=client, montant=montant, intervalle=meta.get("intervalle") or "1 month",
            debut=_aware(a.fin).date(), description=f"Zayado {plan_label}{' (tarif fondateur)' if a.fondateur else ''}"[:255],
            metadata={"user_id": a.user_id, "plan": a.plan})
        setattr(a, CHAMPS_ABONNEMENT[prest.nom][1], sub)
        a.prestataire = prest.nom
        a.montant_ttc = montant
        a.resilie = False

    async def _paiement_recurrent(db, prest, payment_id: str) -> None:
        """Paiement créé par un abonnement (renouvellement automatique), chez le fournisseur de l'abonnement."""
        payment = await prest.lire_paiement(payment_id)
        sid = payment.abonnement_id if payment else None
        if not sid:
            return
        colonne = getattr(Abonnement, CHAMPS_ABONNEMENT[prest.nom][1])
        a = (await db.execute(select(Abonnement).where(colonne == sid))).scalar_one_or_none()
        if not a:
            return
        status = payment.statut
        label = pricing.get(a.plan, {}).get("label", a.plan)
        montant = payment.montant or a.montant_ttc or "0.00"
        u = await db.get(User, a.user_id)
        renouv = CommerceOrder(user_id=a.user_id, email=(u.email if u else ""), kind="saas",
                               title=f"Zayado {label} · renouvellement · TTC", amount=str(montant),
                               status="paid" if status == "paid" else ("failed" if status in ("failed", "expired", "canceled") else "pending"),
                               access_url=f"{_frontend_url()}/app",
                               metadata_json={"plan": a.plan, "abonnement": sid, "renouvellement": True})
        paiements.enregistrer(renouv, prest.nom, payment_id)
        db.add(renouv)
        if status == "paid":
            maintenant = datetime.now(timezone.utc)
            fin = _aware(a.fin)
            depart = fin if (fin and fin > maintenant) else maintenant
            annuel = a.cycle == "annuel"
            a.fin = depart + timedelta(days=366 if annuel else 31)
            if a.cycle == "essai":
                a.cycle = "mensuel"
            if a.plan_suivant:
                a.plan, a.plan_suivant = a.plan_suivant, None
            a.rappel_le = None
            a.updated_at = utcnow()
            profil = await g["_profil"](db, a.user_id)
            profil.plan = a.plan
        elif status in ("failed", "expired"):
            _log("Prélèvement Zayado échoué pour %s (%s)", a.user_id, payment_id)

    async def _commande_du_paiement(db, nom: str, payment_id: str):
        return (await db.execute(select(CommerceOrder).where(paiements.colonne_id(CommerceOrder, nom) == payment_id,
                                                             func.coalesce(CommerceOrder.prestataire, "mollie") == nom))
                ).scalar_one_or_none()

    def _montant_conforme(row: CommerceOrder, payment) -> bool:
        """Le montant encaissé doit être celui de la commande (quand le fournisseur l'indique)."""
        if not payment.montant:
            return True
        try:
            ok = abs(float(payment.montant) - float(row.amount)) < 0.005
        except (TypeError, ValueError):
            return False
        return ok and (not payment.devise or payment.devise.upper() == (row.currency or "EUR").upper())

    async def traiter_paiement(db, nom: str, payment_id: str) -> None:
        """Webhook (Mollie ou Stripe) : relit le paiement CHEZ LE FOURNISSEUR DE LA COMMANDE, puis met à jour
        la commande et, pour un abonnement payé, ouvre l'accès et programme les prélèvements."""
        row = await _commande_du_paiement(db, nom, payment_id)
        if not row:
            return
        prest = paiements.pour(paiements.prestataire_de(row))
        payment = await prest.lire_paiement(payment_id)
        if payment is None:
            return
        deja_payee = row.status == "paid"
        if payment.statut == "paid" and not _montant_conforme(row, payment):
            _log("Paiement %s : montant %s %s différent de la commande %s (%s) — accès non ouvert",
                 payment_id, payment.montant, payment.devise, row.id, row.amount)
            row.status = "a_verifier"
            row.updated_at = utcnow()
            await db.commit()
            return
        ancien = row.status
        row.status = payment.statut
        row.updated_at = utcnow()
        if ancien != row.status:
            # Abonnés (ex. marketplace : stock, ventes des vendeurs) ; même transaction que la commande.
            await evenements.publier("commande.statut", db=db, commande=row, ancien=ancien)
        if row.kind == "saas" and row.status == "paid" and not deja_payee and row.user_id:
            meta = row.metadata_json or {}
            cle_plan = str(meta.get("plan") or "")
            if cle_plan in pricing:
                a = await db.get(Abonnement, row.user_id)
                if not a:
                    a = Abonnement(user_id=row.user_id)
                    db.add(a)
                maintenant = datetime.now(timezone.utc)
                fin = _aware(a.fin)
                if meta.get("essai"):
                    a.fin = maintenant + timedelta(days=int(meta.get("jours") or 60))
                    a.essai_le = maintenant
                else:
                    jours = 366 if meta.get("cycle") == "annuel" else 31
                    if fin and fin > maintenant and a.plan == cle_plan:
                        depart = fin
                    elif fin and fin > maintenant and a.plan != "essentielle" and a.montant_ttc:
                        # Changement d'offre : le temps restant est converti au prorata du nouveau prix.
                        restant = (fin - maintenant).total_seconds() / 86400
                        ratio = float(a.montant_ttc) / max(float(row.amount), 0.01)
                        if a.cycle == "annuel" and meta.get("cycle") != "annuel":
                            ratio /= 12
                        elif a.cycle != "annuel" and meta.get("cycle") == "annuel":
                            ratio *= 12
                        depart = maintenant + timedelta(days=max(0.0, restant * ratio))
                    else:
                        depart = maintenant
                    a.fin = depart + timedelta(days=jours)
                a.plan, a.cycle = cle_plan, str(meta.get("cycle") or "mensuel")[:10]
                a.fondateur = bool(a.fondateur or meta.get("fondateur"))
                a.updated_at = utcnow()
                profil = await g["_profil"](db, row.user_id)
                profil.plan = cle_plan
                if payment.client_id and not _client_de(a, prest.nom):
                    setattr(a, CHAMPS_ABONNEMENT[prest.nom][0], payment.client_id)
                try:
                    await _creer_abonnement(a, meta, pricing[cle_plan].get("label", cle_plan), prest)
                except HTTPException as e:
                    _log("Abonnement %s non créé pour %s : %s", prest.nom, row.user_id, e.detail)
        await db.commit()

    @api.post("/mollie/webhook")
    async def commerce_mollie_webhook(request: Request, db: AsyncSession = Depends(get_db)):
        """Mollie n'envoie qu'un identifiant : il est relu chez Mollie avec notre clé (pas de signature à vérifier)."""
        form = await request.form()
        payment_id = str(form.get("id") or "").strip()
        if not payment_id:
            return {"ok": True}
        await paiements.rafraichir(db)
        if await _commande_du_paiement(db, "mollie", payment_id) is None:
            # Pas de commande à nous : c'est peut-être un prélèvement automatique.
            if payment_id.startswith("tr_"):
                await _paiement_recurrent(db, paiements.pour("mollie"), payment_id)
                await db.commit()
            return {"ok": True}
        await traiter_paiement(db, "mollie", payment_id)
        return {"ok": True}

    EVENEMENTS_STRIPE_PAIEMENT = {"checkout.session.completed", "checkout.session.async_payment_succeeded",
                                  "checkout.session.async_payment_failed", "checkout.session.expired",
                                  "payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled"}
    EVENEMENTS_STRIPE_FACTURE = {"invoice.paid", "invoice.payment_failed"}

    @api.post("/stripe/webhook")
    async def commerce_stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
        """Signature « Stripe-Signature » vérifiée avant tout ; l'objet est ensuite relu chez Stripe."""
        await paiements.rafraichir(db)
        stripe = paiements.pour("stripe")
        evt = stripe.verifier_evenement(await request.body(), request.headers.get("stripe-signature", ""))
        objet = ((evt.get("data") or {}).get("object") or {})
        oid, type_evt = str(objet.get("id") or ""), str(evt.get("type") or "")
        if type_evt in EVENEMENTS_STRIPE_PAIEMENT and oid:
            await traiter_paiement(db, "stripe", oid)
        elif type_evt in EVENEMENTS_STRIPE_FACTURE and oid.startswith("in_"):
            # Facture d'un abonnement : seuls les prélèvements réels comptent (pas la facture à 0 € de démarrage).
            montant = objet.get("amount_paid") if type_evt == "invoice.paid" else objet.get("amount_due")
            if objet.get("billing_reason") != "subscription_create" and (montant or 0) > 0 \
                    and await _commande_du_paiement(db, "stripe", oid) is None:
                await _paiement_recurrent(db, stripe, oid)
                await db.commit()
            elif await _commande_du_paiement(db, "stripe", oid) is not None:
                await traiter_paiement(db, "stripe", oid)
        return {"ok": True}

    @api.post("/abonnement/resilier")
    async def resilier(db: AsyncSession = Depends(get_db)):
        """Arrête les prélèvements. L'accès reste ouvert jusqu'à la fin de la période payée."""
        a = await db.get(Abonnement, _uid())
        if not a or not _actif(a):
            raise HTTPException(404, "Aucun abonnement en cours.")
        prest = paiements.pour(a.prestataire)
        if _abonnement_de(a, prest.nom) and _client_de(a, prest.nom):
            await prest.annuler_abonnement(_client_de(a, prest.nom), _abonnement_de(a, prest.nom))
        setattr(a, CHAMPS_ABONNEMENT[prest.nom][1], None)
        a.resilie = True
        a.updated_at = utcnow()
        await db.commit()
        return {"ok": True, "fin": _aware(a.fin).isoformat()}

    @api.post("/abonnement/reprendre")
    async def reprendre(db: AsyncSession = Depends(get_db)):
        """Annule une résiliation : les prélèvements reprennent à la fin de la période en cours,
        chez le fournisseur qui porte le moyen de paiement de l'abonné."""
        a = await db.get(Abonnement, _uid())
        prest = paiements.pour(a.prestataire if a else None)
        if not a or not _actif(a) or not a.resilie or not _client_de(a, prest.nom) or not a.montant_ttc:
            raise HTTPException(400, "Rien à reprendre : choisis une offre sur la page Tarifs.")
        meta = {"recurrent_ttc": a.montant_ttc, "intervalle": "12 months" if a.cycle == "annuel" else "1 month"}
        await _creer_abonnement(a, meta, pricing.get(a.plan, {}).get("label", a.plan), prest)
        await db.commit()
        return {"ok": True}

    class ChangerIn(BaseModel):
        plan: str

    @api.post("/abonnement/changer")
    async def changer_offre(body: ChangerIn, db: AsyncSession = Depends(get_db)):
        """Passer à Rêveur au prochain prélèvement (au lieu de résilier) : l'offre actuelle
        reste ouverte jusqu'à la fin de la période, puis 15 € TTC / mois."""
        cible = body.plan.lower()
        if cible != "reveur" or cible not in pricing:
            raise HTTPException(400, "Pour passer à une offre supérieure, choisis-la sur la page Tarifs.")
        a = await db.get(Abonnement, _uid())
        prest = paiements.pour(a.prestataire if a else None)
        if not a or not _actif(a) or not _client_de(a, prest.nom):
            raise HTTPException(400, "Aucun abonnement en cours à modifier.")
        if a.plan == cible:
            raise HTTPException(409, "Tu es déjà sur l'offre Rêveur.")
        p = pricing[cible]
        ttc = float(p["ttc"]["mensuel"]) if p.get("ttc") else round(float(p["mensuel"]) * (1 + _tva()), 2)
        # Le tarif fondateur (Solo / Pro) reste acquis : a.fondateur n'est pas modifié.
        await _creer_abonnement(a, {"recurrent_ttc": f"{ttc:.2f}", "intervalle": "1 month"}, p.get("label", cible), prest)
        a.plan_suivant = cible
        a.updated_at = utcnow()
        await db.commit()
        return {"ok": True, "a_partir_du": _aware(a.fin).date().isoformat(), "montant_ttc": f"{ttc:.2f}"}

    # ── Rappel avant le premier prélèvement (fin d'essai) et avant un renouvellement annuel ──
    def _eur(v) -> str:
        return f"{float(v):.2f}".replace(".", ",") + " €"

    async def tour_rappels(now: datetime | None = None) -> int:
        now = now or datetime.now(timezone.utc)
        envoyer = g.get("send_email")
        session = async_session
        if not envoyer or not session:
            return 0
        n = 0
        async with session() as db:
            rows = list((await db.execute(select(Abonnement).where(
                Abonnement.mollie_subscription_id.is_not(None), Abonnement.rappel_le.is_(None)))).scalars())
            for a in rows:
                fin = _aware(a.fin)
                if not fin or a.resilie or a.cycle not in ("essai", "annuel"):
                    continue
                delai = 7 if a.cycle == "essai" else 15
                if not (now < fin <= now + timedelta(days=delai)):
                    continue
                u = await db.get(User, a.user_id)
                if not u or not u.email:
                    continue
                a.rappel_le = now
                await db.commit()
                label = pricing.get(a.plan, {}).get("label", a.plan)
                quand = fin.strftime("%d/%m/%Y")
                rythme = "par an" if a.cycle == "annuel" else "par mois"
                objet = "Ton essai Zayado se termine bientôt" if a.cycle == "essai" else "Ton abonnement Zayado se renouvelle bientôt"
                html = (f"<p>Bonjour,</p><p>{'Ton essai' if a.cycle == 'essai' else 'Ton abonnement'} Zayado {label} "
                        f"se termine le <b>{quand}</b>. Ensuite, <b>{_eur(a.montant_ttc or 0)} TTC {rythme}</b> seront prélevés "
                        f"automatiquement{' (tarif fondateur, garanti tant que tu restes abonné)' if a.fondateur else ''}.</p>"
                        + (f"<p>Tu veux juste garder ta Vision et tes idées, sans le Radar ? Passe à l'offre <b>Rêveur</b> "
                           f"(15 € TTC / mois) depuis la même page.</p>" if a.cycle == "essai" and a.plan != "reveur" and not a.plan_suivant else "")
                        + f"<p>Rien à faire pour continuer. Pour arrêter, un clic suffit : "
                        f"<a href=\"{_frontend_url()}/parametres#facturation\">Paramètres › Offre &amp; factures</a>. "
                        f"Tu gardes alors l'accès jusqu'au {quand}.</p><p>L'équipe Zayado</p>")
                try:
                    await envoyer(to=u.email, subject=objet, html=html)
                    n += 1
                except Exception as e:  # noqa: BLE001
                    _log("Rappel d'abonnement non envoyé (%s) : %s", a.user_id, e)
        return n

    async def _boucle_rappels():
        await asyncio.sleep(60)
        while True:
            try:
                await tour_rappels()
            except Exception as e:  # noqa: BLE001
                _log("Boucle des rappels d'abonnement : %s", e)
            await asyncio.sleep(3600)

    app = g.get("app")
    if app is not None:
        @app.on_event("startup")
        async def _demarrer_rappels():
            if os.environ.get("RAPPELS_ABONNEMENT", "1").strip().lower() in ("0", "false", "non", "off"):
                return
            asyncio.create_task(_boucle_rappels())

    g["tour_rappels"] = tour_rappels

    # ── Offre Équipe : le titulaire invite ses coéquipiers (espace Solo chacun) ──
    class MembreIn(BaseModel):
        email: str = Field(min_length=5, max_length=255)

    @api.get("/equipe")
    async def equipe(db: AsyncSession = Depends(get_db)):
        uid = _uid()
        a = await db.get(Abonnement, uid)
        places = PLACES_EQUIPE.get(a.plan, 0) if _actif(a) else 0
        membres = list((await db.execute(select(EquipeMembre).where(EquipeMembre.owner_id == uid)
                                          .order_by(EquipeMembre.created_at))).scalars())
        inscrits = {e for e in (await db.execute(select(User.email).where(
            User.email.in_([m.email for m in membres] or ["-"])))).scalars()}
        return {"places": places, "membres": [{"id": m.id, "email": m.email, "inscrit": m.email in inscrits} for m in membres]}

    @api.post("/equipe")
    async def inviter_membre(body: MembreIn, db: AsyncSession = Depends(get_db)):
        uid = _uid()
        a = await db.get(Abonnement, uid)
        places = PLACES_EQUIPE.get(a.plan, 0) if _actif(a) else 0
        if places <= 0:
            raise HTTPException(403, "L'invitation de coéquipiers est incluse dans l'offre Équipe.")
        email = body.email.strip().lower()
        if "@" not in email:
            raise HTTPException(422, "Adresse e-mail invalide.")
        moi = await db.get(User, uid)
        if moi and moi.email and moi.email.lower() == email:
            raise HTTPException(422, "Tu es déjà titulaire de l'équipe.")
        n = (await db.execute(select(func.count()).select_from(EquipeMembre).where(EquipeMembre.owner_id == uid))).scalar_one()
        if n >= places:
            raise HTTPException(409, f"Ton offre comprend {places} coéquipier(s). Retire quelqu'un pour inviter une autre personne.")
        if (await db.execute(select(EquipeMembre).where(EquipeMembre.owner_id == uid, EquipeMembre.email == email))).scalar_one_or_none():
            raise HTTPException(409, "Cette personne est déjà dans ton équipe.")
        m = EquipeMembre(owner_id=uid, email=email)
        db.add(m)
        await db.commit()
        envoyer = g.get("send_email")
        if envoyer:
            try:
                await envoyer(to=email, subject="Tu es invité(e) sur Zayado",
                              html=(f"<p>Bonjour,</p><p>{(moi.email if moi else 'Un membre')} t'offre un espace Zayado dans son équipe : "
                                    f"ton propre cockpit, ta Vision, ton Radar et ton Plan d'action.</p>"
                                    f"<p><a href=\"{_frontend_url()}/login?email={email}&inscription=1&next=%2Fonboarding\">Créer mon espace avec cette adresse</a></p>"))
            except Exception as e:  # noqa: BLE001
                _log("Invitation équipe non envoyée : %s", e)
        return {"id": m.id, "email": m.email, "inscrit": False}

    @api.delete("/equipe/{membre_id}")
    async def retirer_membre(membre_id: str, db: AsyncSession = Depends(get_db)):
        m = (await db.execute(select(EquipeMembre).where(EquipeMembre.id == membre_id,
                                                         EquipeMembre.owner_id == _uid()))).scalar_one_or_none()
        if not m:
            raise HTTPException(404, "Membre introuvable.")
        await db.delete(m)
        await db.commit()
        return {"ok": True}

    @api.get("/commerce/health")
    async def commerce_health():
        etat = paiements.etat_resume()
        return {"ok": True, "prestataire": etat["prestataire"], "configured": etat["configure"],
                "mollie_configured": paiements.pour("mollie").configure()}

    g["CommerceOrder"] = CommerceOrder
    g["_creer_paiement_commande"] = _creer_paiement
    g["traiter_paiement"] = traiter_paiement
