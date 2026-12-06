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

from marketplace_offre_ext import boutique_du_produit, boutiques_publiques, categories_actives, chat_actifs, normaliser_type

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

    async def _catalogue(db: AsyncSession) -> list:
        """Toutes les fiches en ligne (produits et services), au format public, des plus récentes aux plus anciennes.

        Boutiques : 0 à N par vendeur (marketplace_offre_ext) ; une fiche sans boutique explicite est dans la boutique
        principale de son vendeur. Vendeur bloqué, suspendu, ou boutique non active : fiche absente."""
        publiques = await boutiques_publiques(db)
        cats = await categories_actives(db)
        rows = (await db.execute(
            select(VendorProduct).where(VendorProduct.statut == "publie")
            .order_by(VendorProduct.publie_le.desc(), VendorProduct.id)
        )).scalars().all()
        contact = await chat_actifs(db, {p.user_id for p in rows})
        produits = []
        for p in rows:
            boutique = boutique_du_produit(publiques, p)
            prix = prix_numerique(p.prix)
            if boutique is None or prix is None:
                continue
            c = cats.get(p.categorie_id) if p.categorie_id else None
            parent = cats.get(c.parent_id) if c is not None and c.parent_id else None
            nom_rayon = c.nom if c is not None else (p.categorie or "").strip()
            images = [u for u in (p.images or []) if isinstance(u, str) and re.match(r"^(https?://|/)", u)]
            type_offre = normaliser_type(p.type_offre)
            categorie = None
            if nom_rayon:
                categorie = {"slug": c.slug if c is not None else slugifier(nom_rayon), "nom": nom_rayon}
                if parent is not None:
                    categorie["parent"] = {"slug": parent.slug, "nom": parent.nom}
            produits.append({
                "id": p.id,
                "type": type_offre,
                "titre": p.titre,
                "resume": resume(p.description),
                "description": p.description or "",
                "prix": prix,
                "devise": "EUR",
                "stock": None if type_offre == "service" else p.stock,
                "disponible": type_offre == "service" or p.stock is None or p.stock > 0,
                "sku": p.sku or "",
                "categorie": categorie,
                "service": (p.service or {}) if type_offre == "service" else None,
                "images": images,
                "boutique": {"slug": boutique["slug"], "nom": boutique["nom"]},
                "contact_direct": p.user_id in contact,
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
        type: str = Query("", max_length=20),
        db: AsyncSession = Depends(get_db),
    ):
        if tri not in TRIS:
            raise HTTPException(422, f"Tri inconnu. Valeurs possibles : {', '.join(TRIS)}.")
        produits = await _catalogue(db)
        if ids:
            voulus = [i for i in ids.split(",") if i.strip()][:IDS_MAX]
            ordre = {i: n for n, i in enumerate(voulus)}
            produits = sorted((p for p in produits if p["id"] in ordre), key=lambda p: ordre[p["id"]])
        if type in ("produit", "service"):
            produits = [p for p in produits if p["type"] == type]
        if categorie:   # une catégorie parente inclut ses sous-catégories
            produits = [p for p in produits if p["categorie"] and categorie in
                        (p["categorie"]["slug"], (p["categorie"].get("parent") or {}).get("slug"))]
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
        """Rayons qui contiennent au moins une fiche en ligne (une catégorie parente compte celles de ses enfants)."""
        types = {c.slug: c.type for c in (await categories_actives(db)).values()}
        compte: dict = {}
        for p in await _catalogue(db):
            c = p["categorie"]
            if not (c and c["slug"]):
                continue
            for cle in [c] + ([c["parent"]] if c.get("parent") else []):
                e = compte.setdefault(cle["slug"], {"slug": cle["slug"], "nom": cle["nom"], "nombre": 0,
                                                    "type": types.get(cle["slug"], "tous"), "parent": None})
                e["nombre"] += 1
            if c.get("parent"):
                compte[c["slug"]]["parent"] = c["parent"]["slug"]
        return {"items": sorted(compte.values(), key=lambda c: (-c["nombre"], c["nom"].lower()))}

    async def _boutiques_actives(db: AsyncSession) -> list:
        nombre: dict = {}
        for p in await _catalogue(db):
            nombre[p["boutique"]["slug"]] = nombre.get(p["boutique"]["slug"], 0) + 1
        par_id = (await boutiques_publiques(db))["par_id"]
        contact = await chat_actifs(db, {b["vendeur_id"] for b in par_id.values()})
        return [{"slug": b["slug"], "nom": b["nom"], "description": b["description"], "site": b["site"], "logo": b["logo"],
                 "contact_direct": b["vendeur_id"] in contact, "nombre_produits": nombre[b["slug"]]}
                for b in par_id.values() if b["slug"] in nombre]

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
