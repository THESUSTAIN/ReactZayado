"""Parcours bout en bout de la vitrine (Playwright) : données réelles de l'API locale, captures d'écran.

Prérequis : API locale sur :8001 (ENV=local, sans clé de paiement → paiement simulé ; MARKETPLACE_URL=http://127.0.0.1:3000,
MARKETPLACE_FRAIS_PORT=4.90, MARKETPLACE_FRANCO=50) avec une base SQLite jetable remplie par seed.py ; vitrine sur :3000.
Usage : python parcours.py  → 56 vérifications, captures dans ./captures."""
import json
import re
import sys
import time

import json as _j, urllib.request as _u
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
ACHETEUR = f"acheteur{int(time.time())}@exemple.test"
OUT = "captures"  # dossier des captures, créé au besoin
INTERDITS = [r"\$\s?\d", r"Martfury", r"Young Shop", r"Add to cart", r"No product", r"Loading\.\.\.", r"Lorem", r"Sold [Bb]y",
             r"Shop by Department", r"Wishlist", r"\bReviews?\b", r"Untitled"]
resultats = []


def ok(nom, cond, detail=""):
    resultats.append((nom, bool(cond), detail))
    print(("OK  " if cond else "ÉCHEC ") + nom + (f" — {detail}" if detail and not cond else ""))


def texte_propre(page, nom):
    t = page.inner_text("body").replace("\u202f", " ").replace("\u00a0", " ")
    trouves = [m for m in INTERDITS if re.search(m, t)]
    ok(f"{nom} : aucun texte du template ni prix en dollars", not trouves, ", ".join(trouves))
    return t


def main():
    import os
    os.makedirs(OUT, exist_ok=True)
    cat = _j.load(_u.urlopen(BASE + "/api/catalogue/produits?tri=prix_asc&taille=48"))
    ok("API relayée par Next (/api → backend)", cat["total"] >= 6, json.dumps(cat)[:200])
    produits = cat["items"]
    bougie = next(p for p in produits if p["titre"] == "Bougie Rituel du soir")
    epuise = next(p for p in produits if p["titre"] == "Bougie Clarté du matin")
    boutique = bougie["boutique"]["slug"]

    with sync_playwright() as pw:
        nav = pw.chromium.launch(args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1440, "height": 900}, locale="fr-FR")
        page = ctx.new_page()
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))
        page.on("console", lambda m: m.type == "error" and erreurs.append(m.text + " @ " + str(m.location.get("url"))))

        # Accueil
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1500)
        t = texte_propre(page, "Accueil")
        ok("Accueil : bandeau Zayado", "Des produits choisis, vendus par des boutiques indépendantes" in t)
        ok("Accueil : rayons réels", all(r in t for r in ("Rituel", "Organisation", "Corps", "Pack")))
        ok("Accueil : boutiques réelles", "Atelier Lumière" in t and "Papeterie Nord" in t)
        ok("Accueil : prix en euros", "24,90 €" in t)
        page.screenshot(path=f"{OUT}/01-accueil.png", full_page=True)

        # Catalogue + tri + filtre prix
        page.goto(BASE + "/shop?tri=prix_asc", wait_until="networkidle")
        page.wait_for_timeout(800)
        t = texte_propre(page, "Catalogue")
        ok("Catalogue : nombre de produits", "6 produits" in t, t[:300])
        titres = [x for x in page.locator(".ps-shop-items .ps-product__content:not(.hover) .ps-product__title").all_inner_texts() if x]
        ok("Catalogue : tri prix croissant", titres[:2] == ["Huile de massage apaisante", "Carnet Clarté"], str(titres))
        page.screenshot(path=f"{OUT}/02-catalogue.png", full_page=True)
        page.goto(BASE + "/shop?prix_min=20&prix_max=40", wait_until="networkidle")
        page.wait_for_timeout(800)
        titres = [x for x in page.locator(".ps-shop-items .ps-product__content:not(.hover) .ps-product__title").all_inner_texts() if x]
        ok("Catalogue : filtre de prix 20–40 €", sorted(titres) == ["Agenda Énergie 2027", "Bougie Rituel du soir"], str(titres))

        # Rayon
        page.goto(BASE + "/category/rituel", wait_until="networkidle")
        page.wait_for_timeout(800)
        t = texte_propre(page, "Rayon")
        ok("Rayon Rituel : 2 produits", "2 produits" in t and "Bougie Rituel du soir" in t)

        # Fiche produit
        page.goto(BASE + f"/product/{bougie['id']}", wait_until="networkidle")
        page.wait_for_timeout(1200)
        t = texte_propre(page, "Fiche produit")
        ok("Fiche : titre, prix, boutique, stock", all(x in t for x in ("Bougie Rituel du soir", "24,90 €", "Atelier Lumière", "En stock (5 disponibles)")))
        ok("Fiche : description du vendeur", "fiche de démonstration locale" in t)
        ok("Fiche : titre de l'onglet", "Bougie Rituel du soir" in page.title(), page.title())
        page.screenshot(path=f"{OUT}/03-fiche-produit.png", full_page=True)
        for _ in range(6):  # quantité bornée au stock (5)
            page.locator(".ps-product__info .form-group--number .up").first.click(force=True)
        ok("Fiche : quantité bornée au stock", page.locator(".ps-product__info .form-group--number input").first.input_value() == "5")
        page.locator(".ps-product__info .ps-btn", has_text="Ajouter au panier").first.click()
        page.wait_for_timeout(600)
        page.locator(".ps-product__info .ps-product__actions a[aria-label='Ajouter aux favoris']").first.click()
        page.locator(".ps-product__info .ps-product__actions a[aria-label='Ajouter au comparateur']").first.click()
        page.wait_for_timeout(500)

        # Produit épuisé : pas d'ajout au panier
        page.goto(BASE + f"/product/{epuise['id']}", wait_until="networkidle")
        page.wait_for_timeout(1000)
        t = page.inner_text("body").replace("\u202f", " ")
        ok("Produit épuisé : affiché comme tel", "Épuisé" in t)

        # Panier
        page.goto(BASE + "/account/shopping-cart", wait_until="networkidle")
        page.wait_for_timeout(1500)
        t = texte_propre(page, "Panier")
        ok("Panier : ligne réelle (5 × 24,90 € = 124,50 €)", "124,50 €" in t, t[:400])
        ok("Panier : bouton « Passer commande » actif", page.locator("[data-testid=mp-passer-commande]").count() == 1)
        page.screenshot(path=f"{OUT}/04-panier.png", full_page=True)

        # Favoris / comparateur
        page.goto(BASE + "/account/wishlist", wait_until="networkidle")
        page.wait_for_timeout(1000)
        ok("Favoris : produit présent", "Bougie Rituel du soir" in texte_propre(page, "Favoris"))
        page.goto(BASE + "/account/compare", wait_until="networkidle")
        page.wait_for_timeout(1000)
        t = texte_propre(page, "Comparateur")
        ok("Comparateur : caractéristiques réelles", "Atelier Lumière" in t and "Rituel" in t and "Disponible" in t)

        # Boutique
        page.goto(BASE + f"/store/{boutique}", wait_until="networkidle")
        page.wait_for_timeout(1200)
        t = texte_propre(page, "Boutique")
        ok("Boutique : présentation et 3 produits", "Bougies et rituels du soir" in t and "3 produits" in t)
        ok("Boutique : aucune donnée privée", "vendeur1@exemple.test" not in t)
        page.screenshot(path=f"{OUT}/05-boutique.png", full_page=True)
        page.goto(BASE + "/stores", wait_until="networkidle")
        page.wait_for_timeout(1000)
        t = texte_propre(page, "Liste des boutiques")
        ok("Boutiques : 2 boutiques", "Atelier Lumière" in t and "Papeterie Nord" in t)

        # Recherche (accents ignorés)
        page.goto(BASE + "/search?keyword=energie", wait_until="networkidle")
        page.wait_for_timeout(1000)
        t = texte_propre(page, "Recherche")
        ok("Recherche « energie » → Agenda Énergie", "Agenda Énergie 2027" in t and "1 produit" in t)

        # Recherche instantanée de l'en-tête
        page.goto(BASE + "/", wait_until="networkidle")
        page.fill(".header--1 .ps-form--quick-search input[type=search]", "carnet")
        page.wait_for_timeout(1500)
        ok("Recherche instantanée de l'en-tête", page.locator(".ps-panel--search-result").count() > 0 and "Carnet Clarté" in page.locator(".ps-panel--search-result").first.inner_text())

        # Compte : accès protégé, inscription, session, déconnexion
        page.goto(BASE + "/account/user-information", wait_until="networkidle")
        page.wait_for_timeout(1500)
        ok("Mon compte sans session → connexion", "/account/login" in page.url, page.url)
        page.goto(BASE + "/account/register", wait_until="networkidle")
        page.fill("input[aria-label='Adresse e-mail']", ACHETEUR)
        page.fill("input[aria-label='Mot de passe']", "MotDePasse-Client-1")
        page.fill("input[aria-label='Confirmation du mot de passe']", "MotDePasse-Client-1")
        page.click("button[type=submit]:has-text('Créer mon compte')")
        page.wait_for_timeout(800)
        t = page.inner_text("body")
        ok("Inscription : consentement obligatoire", "Vous devez accepter la politique de confidentialité" in t)
        page.screenshot(path=f"{OUT}/06-inscription.png", full_page=True)
        page.get_by_role("checkbox").check()
        page.click("button[type=submit]:has-text('Créer mon compte')")
        page.wait_for_url(BASE + "/", timeout=15000)
        page.wait_for_timeout(1000)
        page.goto(BASE + "/account/user-information", wait_until="networkidle")
        page.wait_for_timeout(1200)
        t = texte_propre(page, "Mon compte")
        ok("Inscription → compte réel (rôle client)", "Client" in t and "@exemple.test" in t)
        page.screenshot(path=f"{OUT}/07-mon-compte.png", full_page=True)
        page.locator(".ps-list--user-links a", has_text="Se déconnecter").click()
        page.wait_for_timeout(1000)
        page.goto(BASE + "/account/login", wait_until="networkidle")
        page.fill("input[aria-label='Adresse e-mail']", "personne@exemple.test")
        page.fill("input[aria-label='Mot de passe']", "mauvais-mdp-123")
        page.click(".ps-form--account button[type=submit]")
        page.wait_for_timeout(1500)
        ok("Connexion refusée : message de l'API", "Email ou mot de passe incorrect" in page.inner_text("body"))
        page.screenshot(path=f"{OUT}/08-connexion.png", full_page=True)
        page.goto(BASE + "/account/login?next=https://pirate.test", wait_until="networkidle")
        page.fill("input[aria-label='Adresse e-mail']", "vendeur1@exemple.test")
        page.fill("input[aria-label='Mot de passe']", "MotDePasse-Test-2026")
        page.click(".ps-form--account button[type=submit]")
        page.wait_for_timeout(2000)
        ok("Connexion : redirection externe refusée (next=https://…)", page.url.startswith(BASE), page.url)
        page.goto(BASE + "/vendor/become-a-vendor", wait_until="networkidle")
        page.wait_for_timeout(1000)
        t = texte_propre(page, "Vendre sur Zayado")
        ok("Vendeur connecté : lien vers son espace vendeur", "Ouvrir mon espace vendeur" in t)
        page.screenshot(path=f"{OUT}/09-vendre.png", full_page=True)

        # ── Lot 2 : achat complet (paiement simulé en local, ENV=local sans clé) ──
        page.goto(BASE + "/account/login", wait_until="networkidle")
        page.fill("input[aria-label='Adresse e-mail']", ACHETEUR)
        page.fill("input[aria-label='Mot de passe']", "MotDePasse-Client-1")
        page.click(".ps-form--account button[type=submit]")
        page.wait_for_url(BASE + "/", timeout=15000)
        page.goto(BASE + f"/product/{bougie['id']}", wait_until="networkidle")
        page.wait_for_timeout(1000)
        page.locator(".ps-product__info .form-group--number .up").first.click()
        page.locator(".ps-product__info .ps-btn", has_text="Ajouter au panier").first.click()
        carnet = next(p for p in produits if p["titre"] == "Carnet Clarté")
        page.goto(BASE + f"/product/{carnet['id']}", wait_until="networkidle")
        page.wait_for_timeout(1000)
        page.locator(".ps-product__info .ps-btn", has_text="Ajouter au panier").first.click()
        page.wait_for_timeout(500)
        page.goto(BASE + "/account/shopping-cart", wait_until="networkidle")
        page.wait_for_timeout(1200)
        page.click("[data-testid=mp-passer-commande]")
        page.wait_for_url("**/account/checkout", timeout=15000)
        page.wait_for_timeout(1500)
        t = texte_propre(page, "Commande")
        # Panier : 5 bougies (quantité bornée au stock) = 124,50 € (≥ franco 50 € → port offert)
        # + 1 carnet 19,00 € (Papeterie Nord, sous le franco → 4,90 €) = 148,40 €
        ok("Commande : récapitulatif par boutique et total", "Vendu par Atelier Lumière" in t and "Vendu par Papeterie Nord" in t and "148,40 €" in t, t[:600])
        page.click("[data-testid=mp-payer]")
        page.wait_for_timeout(800)
        corps = page.inner_text("body")
        ok("Commande : adresse et CGV obligatoires", "Indiquez le nom du destinataire" in corps and "Vous devez accepter les conditions" in corps)
        page.fill("#nom", "Claire Martin")
        page.fill("#adresse", "12 rue des Lilas")
        page.fill("#code_postal", "35000")
        page.fill("#ville", "Rennes")
        page.fill("#telephone", "0611223344")
        page.locator("[data-testid=mp-checkout-cgv]").click()
        page.screenshot(path=f"{OUT}/12-commande.png", full_page=True)
        page.click("[data-testid=mp-payer]")
        page.wait_for_url("**/account/payment-success**", timeout=20000)
        page.wait_for_timeout(2500)
        t = texte_propre(page, "Retour de paiement")
        ok("Paiement : commande confirmée", "Votre commande est confirmée" in t and "Payée" in t and "148,40 €" in t, t[:500])
        page.screenshot(path=f"{OUT}/13-commande-confirmee.png", full_page=True)
        ok("Paiement : panier vidé", page.locator(".header--1 .ps-cart--mini .header__extra span").first.inner_text().strip() == "0")
        fiche = _j.load(_u.urlopen(BASE + f"/api/catalogue/produits/{bougie['id']}"))
        ok("Paiement : stock décrémenté (5 → 0, produit épuisé)", fiche["stock"] == 0 and fiche["disponible"] is False, str(fiche["stock"]))
        page.goto(BASE + "/account/orders", wait_until="networkidle")
        page.wait_for_timeout(1200)
        t = texte_propre(page, "Mes commandes")
        ok("Mes commandes : commande listée", "148,40 €" in t and "Payée" in t)
        page.locator(".ps-table--zy-commandes a").first.click()
        page.wait_for_timeout(1500)
        t = texte_propre(page, "Détail de commande")
        ok("Détail : lignes par boutique, en préparation, adresse", "En préparation" in t and "Rennes" in t and "Atelier Lumière" in t)
        page.screenshot(path=f"{OUT}/14-suivi-commande.png", full_page=True)

        # Produit retiré de la vente : nettoyé du panier
        page.goto(BASE + "/404-inexistante", wait_until="networkidle")
        ok("Page 404 en français", "Cette page n'existe pas" in page.inner_text("body"))

        ok("Aucune erreur JavaScript", not [e for e in erreurs if not any(x in e for x in ("favicon", "accounts.google", "/api/auth/login", "404-inexistante"))], " | ".join(erreurs[:5]))

        # Mobile
        mob = nav.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR")
        m = mob.new_page()
        m.goto(BASE + "/", wait_until="networkidle")
        m.wait_for_timeout(1500)
        largeur = m.evaluate("document.documentElement.scrollWidth")
        ok("Mobile : pas de débordement horizontal (accueil)", largeur <= 392, str(largeur))
        m.screenshot(path=f"{OUT}/10-mobile-accueil.png", full_page=False)
        m.goto(BASE + f"/product/{bougie['id']}", wait_until="networkidle")
        m.wait_for_timeout(1500)
        largeur = m.evaluate("document.documentElement.scrollWidth")
        ok("Mobile : pas de débordement horizontal (fiche)", largeur <= 392, str(largeur))
        m.screenshot(path=f"{OUT}/11-mobile-fiche.png", full_page=False)
        nav.close()

    echecs = [r for r in resultats if not r[1]]
    print(f"\n{len(resultats) - len(echecs)}/{len(resultats)} vérifications réussies")
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
