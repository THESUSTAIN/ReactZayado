"""Catalogue public de la marketplace Zayado (vitrine Martfury, frontend/zayado-marketplace).

Lecture seule, sans compte : uniquement les fiches vendeur au statut « publie », de vendeurs
dont le compte n'est pas suspendu. Rien n'est inventé : pas de note, pas de promotion, pas de
marque ni de collection tant que le backend ne les gère pas réellement.

Routes (préfixe public /api/catalogue/, déclaré dans server.py) :
  GET /api/catalogue/produits             liste filtrée, triée, paginée
  GET /api/catalogue/produits/{id}        une fiche
  GET /api/catalogue/categories           rayons qui contiennent au moins un produit en ligne
  GET /api/catalogue/boutiques            boutiques (vendeurs) ayant au moins un produit en ligne
  GET /api/catalogue/boutiques/{slug}     une boutique

Données exposées : uniquement ce qu'un acheteur voit sur une vitrine. Jamais l'e-mail, le
téléphone, le SIRET, l'IBAN, le motif de refus ni l'identifiant du compte vendeur.

Limite connue : le filtrage et le tri se font en mémoire sur les fiches en ligne (le prix est
stocké en texte dans vendor_products). Suffisant pour quelques milliers de fiches ; au-delà,
passer le prix en colonne numérique indexée.
"""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Optional

from fastapi import Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services_partages.socle.db import get_db

from marketplace_acces_ext import MarketplaceProfil

TAILLE_DEFAUT = 12
TAILLE_MAX = 48
IDS_MAX = 100
TRIS = ("recent", "prix_asc", "prix_desc", "titre")
LONGUEUR_RESUME = 220


def slugifier(texte: str) -> str:
    """« Âme & Rituel » → « ame-rituel ». Stable : sert d'adresse aux rayons et aux boutiques."""
    t = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def prix_numerique(valeur) -> Optional[float]:
    """« 24,90 », « 24.90 € » → 24.9. None si illisible ou négatif (fiche exclue du catalogue)."""
    if valeur is None:
        return None
    t = str(valeur).replace(" ", "").replace(" ", "").replace("€", "").replace(",", ".")
    try:
        n = float(t)
    except ValueError:
        return None
    return round(n, 2) if n >= 0 and math.isfinite(n) else None


def slug_boutique(nom: str, profil_id: str) -> str:
    """Nom lisible + début de l'identifiant du profil : deux boutiques homonymes restent distinctes."""
    base = slugifier(nom) or "boutique"
    return f"{base}-{(profil_id or '').replace('-', '')[:6]}"


def resume(texte: str) -> str:
    t = re.sub(r"\s+", " ", texte or "").strip()
    return t if len(t) <= LONGUEUR_RESUME else t[:LONGUEUR_RESUME].rsplit(" ", 1)[0] + "…"


def install_marketplace(g: dict) -> None:
    api = g["api"]
    User, VendorProduct, VendorProfile = g["User"], g["VendorProduct"], g["VendorProfile"]

    async def _boutiques(db: AsyncSession) -> dict:
        """user_id → boutique publique, pour les vendeurs non suspendus ayant un nom de boutique."""
        lignes = (await db.execute(
            select(VendorProfile.id, VendorProfile.user_id, VendorProfile.data)
            .join(User, User.id == VendorProfile.user_id)
            .where((User.bloque.is_(None)) | (User.bloque.is_(False)))
            # Boutique suspendue par un administrateur Marketplace : retirée de la vitrine (l'App n'est pas touchée).
            .where(VendorProfile.user_id.not_in(select(MarketplaceProfil.user_id)
                                                .where(MarketplaceProfil.vendeur_statut == "suspendu")))
        )).all()
        res = {}
        for pid, uid, data in lignes:
            data = data or {}
            nom = (data.get("nom_boutique") or "").strip()
            if not nom:
                continue
            site = (data.get("site") or "").strip()
            res[uid] = {
                "slug": slug_boutique(nom, pid),
                "nom": nom,
                "description": (data.get("description") or "").strip(),
                # Lien cliquable seulement s'il est en http(s) : pas de javascript: injecté par un vendeur.
                "site": site if re.match(r"^https?://", site, re.I) else "",
            }
        return res

    async def _catalogue(db: AsyncSession) -> list:
        """Toutes les fiches en ligne, au format public, triées des plus récentes aux plus anciennes."""
        boutiques = await _boutiques(db)
        rows = (await db.execute(
            select(VendorProduct).where(VendorProduct.statut == "publie")
            .order_by(VendorProduct.publie_le.desc(), VendorProduct.id)
        )).scalars().all()
        produits = []
        for p in rows:
            boutique = boutiques.get(p.user_id)
            prix = prix_numerique(p.prix)
            if boutique is None or prix is None:
                continue
            nom_rayon = (p.categorie or "").strip()
            images = [u for u in (p.images or []) if isinstance(u, str) and re.match(r"^(https?://|/)", u)]
            produits.append({
                "id": p.id,
                "titre": p.titre,
                "resume": resume(p.description),
                "description": p.description or "",
                "prix": prix,
                "devise": "EUR",
                "stock": p.stock,
                "disponible": p.stock is None or p.stock > 0,
                "sku": p.sku or "",
                "categorie": {"slug": slugifier(nom_rayon), "nom": nom_rayon} if nom_rayon else None,
                "images": images,
                "boutique": {"slug": boutique["slug"], "nom": boutique["nom"]},
                "publie_le": p.publie_le.isoformat() if p.publie_le else None,
            })
        return produits

    @api.get("/catalogue/produits")
    async def catalogue_produits(
        page: int = Query(1, ge=1),
        taille: int = Query(TAILLE_DEFAUT, ge=1, le=TAILLE_MAX),
        categorie: str = Query("", max_length=120),
        boutique: str = Query("", max_length=160),
        q: str = Query("", max_length=120),
        ids: str = Query("", max_length=IDS_MAX * 40),
        tri: str = Query("recent"),
        prix_min: Optional[float] = Query(None, ge=0),
        prix_max: Optional[float] = Query(None, ge=0),
        db: AsyncSession = Depends(get_db),
    ):
        if tri not in TRIS:
            raise HTTPException(422, f"Tri inconnu. Valeurs possibles : {', '.join(TRIS)}.")
        produits = await _catalogue(db)
        if ids:
            voulus = [i for i in ids.split(",") if i.strip()][:IDS_MAX]
            ordre = {i: n for n, i in enumerate(voulus)}
            produits = sorted((p for p in produits if p["id"] in ordre), key=lambda p: ordre[p["id"]])
        if categorie:
            produits = [p for p in produits if p["categorie"] and p["categorie"]["slug"] == categorie]
        if boutique:
            produits = [p for p in produits if p["boutique"]["slug"] == boutique]
        if q.strip():
            mots = [slugifier(m) for m in q.split() if slugifier(m)]
            def _contient(p):
                texte = slugifier(f"{p['titre']} {p['description']} {p['boutique']['nom']} "
                                  f"{(p['categorie'] or {}).get('nom', '')}")
                return all(m in texte for m in mots)
            produits = [p for p in produits if _contient(p)]
        if prix_min is not None:
            produits = [p for p in produits if p["prix"] >= prix_min]
        if prix_max is not None:
            produits = [p for p in produits if p["prix"] <= prix_max]
        if not ids:
            if tri == "prix_asc":
                produits.sort(key=lambda p: p["prix"])
            elif tri == "prix_desc":
                produits.sort(key=lambda p: -p["prix"])
            elif tri == "titre":
                produits.sort(key=lambda p: (p["titre"] or "").lower())
        total = len(produits)
        debut = (page - 1) * taille
        bornes = [p["prix"] for p in produits]
        return {"items": produits[debut:debut + taille], "total": total, "page": page, "taille": taille,
                "pages": max(1, math.ceil(total / taille)),
                "prix": {"min": min(bornes) if bornes else None, "max": max(bornes) if bornes else None}}

    @api.get("/catalogue/produits/{produit_id}")
    async def catalogue_produit(produit_id: str, db: AsyncSession = Depends(get_db)):
        p = next((x for x in await _catalogue(db) if x["id"] == produit_id), None)
        if p is None:
            raise HTTPException(404, "Ce produit n'est pas ou plus en vente.")
        return p

    @api.get("/catalogue/categories")
    async def catalogue_categories(db: AsyncSession = Depends(get_db)):
        compte: dict = {}
        for p in await _catalogue(db):
            c = p["categorie"]
            if c and c["slug"]:
                compte.setdefault(c["slug"], {"slug": c["slug"], "nom": c["nom"], "nombre": 0})["nombre"] += 1
        return {"items": sorted(compte.values(), key=lambda c: (-c["nombre"], c["nom"].lower()))}

    async def _boutiques_actives(db: AsyncSession) -> list:
        nombre: dict = {}
        for p in await _catalogue(db):
            nombre[p["boutique"]["slug"]] = nombre.get(p["boutique"]["slug"], 0) + 1
        return [{**b, "nombre_produits": nombre[b["slug"]]} for b in (await _boutiques(db)).values()
                if b["slug"] in nombre]

    @api.get("/catalogue/boutiques")
    async def catalogue_boutiques(q: str = Query("", max_length=120), db: AsyncSession = Depends(get_db)):
        items = await _boutiques_actives(db)
        if q.strip():
            cle = slugifier(q)
            items = [b for b in items if cle in slugifier(f"{b['nom']} {b['description']}")]
        return {"items": sorted(items, key=lambda b: b["nom"].lower())}

    @api.get("/catalogue/boutiques/{slug}")
    async def catalogue_boutique(slug: str, db: AsyncSession = Depends(get_db)):
        b = next((x for x in await _boutiques_actives(db) if x["slug"] == slug), None)
        if b is None:
            raise HTTPException(404, "Boutique introuvable.")
        return b
