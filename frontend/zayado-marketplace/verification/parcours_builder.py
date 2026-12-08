"""Parcours bout en bout du Page Builder (Playwright) sur l'API locale (SQLite jetable) et la vitrine (:3000).

Prérequis : comme parcours.py (seed.py exécuté), plus un compte ADMIN Marketplace :
  ADMIN_EMAIL / ADMIN_MDP (variables d'environnement), par défaut admin@exemple.test / MotDePasse-Test-2026.
Usage : python parcours_builder.py  → vérifications et captures dans ./captures-builder."""
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:3000")
EMAIL = os.environ.get("ADMIN_EMAIL", "admin@exemple.test")
MDP = os.environ.get("ADMIN_MDP", "MotDePasse-Test-2026")
OUT = "captures-builder"
resultats = []


def ok(nom, cond, detail=""):
    resultats.append((nom, bool(cond), detail))
    print(("OK  " if cond else "ÉCHEC ") + nom + (f" — {detail}" if detail and not cond else ""), flush=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        nav = pw.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"))
        ctx = nav.new_context(viewport={"width": 1500, "height": 950}, locale="fr-FR")
        page = ctx.new_page()
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))

        # ── Connexion administrateur ──
        page.goto(BASE + "/account/login", wait_until="networkidle")
        page.fill("input[aria-label='Adresse e-mail']", EMAIL)
        page.fill("input[aria-label='Mot de passe']", MDP)
        page.click(".ps-form--account button[type=submit]")
        page.wait_for_timeout(2500)

        # ── Pages : seule la colonne Actions est ajoutée ──
        page.goto(BASE + "/espace-admin/cms/pages", wait_until="networkidle")
        page.wait_for_selector("[data-testid=admin-cms-pages] table")
        entetes = page.locator("[data-testid=admin-cms-pages] thead th").all_inner_texts()
        ok("Pages : colonnes d'origine conservées + Actions", [e.strip() for e in entetes if e.strip()] == ["Titre", "Adresse", "Type", "Statut", "Modifiée le", "Actions"], str(entetes))
        bouton = page.locator("[data-testid=page-builder-panier]")
        ok("Pages : bouton « Éditer avec Page Builder »", bouton.count() == 1 and "Éditer avec Page Builder" in bouton.inner_text())
        page.screenshot(path=f"{OUT}/01-pages-actions.png", full_page=True)

        # ── Liste du Page Builder dans /espace-admin ──
        page.goto(BASE + "/espace-admin/page-builder", wait_until="networkidle")
        page.wait_for_selector("[data-testid=admin-page-builder] table")
        t = page.inner_text("[data-testid=admin-page-builder]")
        ok("Espace admin : liste Page Builder (vitrine + pages)", "Accueil" in t and "Panier" in t and "Rendu d’origine" in t)
        ok("Menu admin : entrée Page Builder", page.locator("[data-testid=admin-menu-page-builder]").count() >= 1)

        # ── Éditeur : accueil ──
        page.goto(BASE + "/page-builder?cle=vitrine:accueil", wait_until="networkidle")
        page.wait_for_selector("[data-testid=zbe-espace]", timeout=30000)
        cadre = page.frame_locator("[data-testid=zbe-iframe]")
        cadre.locator("[data-testid=zbe-fin-page]").wait_for(timeout=20000)
        ok("Éditeur : barre, bibliothèque, Canvas, réglages", all(page.locator(f"[data-testid={x}]").count() for x in ("zbe-barre-haut", "zbe-bibliotheque", "zbe-canvas", "zbe-parametres-page")))
        ok("Canvas : en-tête et pied du site affichés", cadre.locator("[data-testid=zbe-site-entete]").count() == 1 and cadre.locator("[data-testid=zbe-site-pied]").count() == 1)
        ok("Statut initial : Brouillon", "Brouillon" in page.inner_text("[data-testid=zbe-statut]"))

        # Recherche de widgets
        page.fill("[data-testid=zbe-recherche-widget] input, input[data-testid=zbe-recherche-widget]", "produit")
        page.wait_for_timeout(300)
        ok("Bibliothèque : recherche", page.locator("[data-testid=zbe-tuile-produits]").count() == 1 and page.locator("[data-testid=zbe-tuile-titre]").count() == 0)
        page.fill("[data-testid=zbe-recherche-widget] input, input[data-testid=zbe-recherche-widget]", "")

        # Section 2 colonnes, puis widgets ajoutés dans la colonne sélectionnée
        page.click("[data-testid=zbe-biblio-structure-2-50]")
        page.wait_for_timeout(400)
        ok("Section de 2 colonnes ajoutée", cadre.locator(".zb-section").count() == 1 and cadre.locator(".zb-colonne").count() == 2)
        cadre.locator(".zb-colonne").first.click()
        page.click("[data-testid=zbe-tuile-titre]")
        page.wait_for_timeout(400)
        ok("Widget Titre ajouté dans la colonne", cadre.locator(".zb-w-titre").count() == 1)

        # Glisser-déposer réel : tuile « Bouton » vers la 2e colonne (vide)
        cible = cadre.locator(".zb-colonne").nth(1).locator(".zbe-fin--vide")
        page.locator("[data-testid=zbe-tuile-bouton]").drag_to(cible)
        page.wait_for_timeout(500)
        ok("Glisser-déposer depuis la bibliothèque", cadre.locator(".zb-colonne").nth(1).locator(".zb-w-bouton").count() == 1)

        # Réglages : Contenu
        cadre.locator(".zb-w-titre").first.click()
        page.wait_for_selector("[data-testid=zbe-reglages]")
        champ = page.locator("[data-testid=zbe-ctrl-texte] textarea")
        champ.fill("Bienvenue sur la Marketplace Zayado")
        page.wait_for_timeout(300)
        ok("Contenu : texte appliqué en direct", "Bienvenue sur la Marketplace Zayado" in cadre.locator(".zb-w-titre").first.inner_text())
        # Style : couleur et taille responsive
        page.click("[data-testid=zbe-onglet-style]")
        page.locator("[data-testid=zbe-ctrl-couleur_texte] input.ant-input").fill("#294174")
        page.locator("[data-testid=zbe-ctrl-police_taille] input").fill("40")
        page.wait_for_timeout(400)
        couleur = cadre.locator(".zb-w-titre").first.evaluate("e => getComputedStyle(e).color")
        ok("Style : couleur appliquée", couleur == "rgb(41, 65, 116)", couleur)
        # Mobile : largeur et taille propre au mobile
        page.click("[data-testid=zbe-appareil-m]")
        page.wait_for_timeout(600)
        largeur = page.locator("[data-testid=zbe-iframe]").evaluate("e => e.getBoundingClientRect().width")
        ok("Responsive : Canvas mobile 390 px", abs(largeur - 390) < 20, str(largeur))
        page.locator("[data-testid=zbe-ctrl-police_taille] input").fill("24")
        page.wait_for_timeout(400)
        taille_m = cadre.locator(".zb-w-titre").first.evaluate("e => getComputedStyle(e).fontSize")
        ok("Responsive : taille mobile distincte", taille_m == "24px", taille_m)
        page.screenshot(path=f"{OUT}/02-mobile.png")
        page.click("[data-testid=zbe-appareil-d]")
        page.wait_for_timeout(600)
        taille_d = cadre.locator(".zb-w-titre").first.evaluate("e => getComputedStyle(e).fontSize")
        ok("Responsive : taille ordinateur conservée", taille_d == "40px", taille_d)

        # Menu contextuel : Dupliquer
        cadre.locator(".zb-w-titre").first.click(button="right")
        page.wait_for_selector("[data-testid=zbe-menu]")
        ok("Menu contextuel complet", all(page.locator(f"[data-testid=zbe-menu-{k}]").count() for k in ("modifier", "dupliquer", "supprimer", "copier", "coller", "modele", "monter", "descendre")))
        page.click("[data-testid=zbe-menu-dupliquer]")
        page.wait_for_timeout(300)
        ok("Dupliquer", cadre.locator(".zb-w-titre").count() == 2)
        # Annuler / Rétablir
        page.click("[data-testid=zbe-annuler]")
        page.wait_for_timeout(300)
        ok("Annuler", cadre.locator(".zb-w-titre").count() == 1)
        page.click("[data-testid=zbe-retablir]")
        page.wait_for_timeout(300)
        ok("Rétablir", cadre.locator(".zb-w-titre").count() == 2)
        page.keyboard.press("Delete")
        page.wait_for_timeout(300)
        ok("Supprimer (touche Suppr)", cadre.locator(".zb-w-titre").count() == 1)

        # Navigateur
        page.click("[data-testid=zbe-panneau-navigateur]")
        ok("Navigateur : arborescence", page.locator("[data-testid=zbe-navigateur] li").count() >= 5)
        page.click("[data-testid=zbe-panneau-widgets]")

        # Widget Produits (données réelles du catalogue)
        cadre.locator(".zb-colonne").first.click()
        page.click("[data-testid=zbe-tuile-produits]")
        page.wait_for_timeout(2500)
        tp = cadre.locator(".zb-w-produits").first.inner_text()
        ok("Widget Produits : fiches réelles", "Bougie" in tp or "Carnet" in tp or "Agenda" in tp, tp[:200])

        # Enregistrer puis publier
        page.click("[data-testid=zbe-enregistrer]")
        page.wait_for_timeout(1500)
        ok("Brouillon enregistré", "Brouillon" in page.inner_text("[data-testid=zbe-statut]") and "Enregistré" in page.inner_text("[data-testid=zbe-etat]"))
        page.click("[data-testid=zbe-publier]")
        page.wait_for_selector("[data-testid=zbe-confirmer-publication]")
        page.click("[data-testid=zbe-confirmer-publication]")
        page.wait_for_timeout(2500)
        ok("Publié", "Publié" in page.inner_text("[data-testid=zbe-statut]"))
        page.screenshot(path=f"{OUT}/03-editeur-publie.png")

        # Vitrine : la version publiée est servie
        vitrine = ctx.new_page()
        vitrine.goto(BASE + "/", wait_until="load")
        vitrine.wait_for_timeout(1500)
        tv = vitrine.inner_text("body")
        ok("Vitrine : version publiée affichée", "Bienvenue sur la Marketplace Zayado" in tv)
        ok("Vitrine : aucun outil d'édition", vitrine.locator(".zbe-barre, .zbe-fin-page").count() == 0)
        vitrine.screenshot(path=f"{OUT}/04-vitrine-publiee.png", full_page=True)

        # Brouillon jamais public
        cadre.locator(".zb-w-titre").first.click()
        page.click("[data-testid=zbe-onglet-contenu]")
        page.locator("[data-testid=zbe-ctrl-texte] textarea").fill("Texte en brouillon seulement")
        page.click("[data-testid=zbe-enregistrer]")
        page.wait_for_timeout(1500)
        ok("Statut : En cours de modification", "En cours de modification" in page.inner_text("[data-testid=zbe-statut]"))
        anonyme = nav.new_context().new_page()
        anonyme.goto(BASE + "/", wait_until="networkidle")
        ta = anonyme.inner_text("body")
        ok("Brouillon invisible des visiteurs", "Texte en brouillon seulement" not in ta and "Bienvenue sur la Marketplace Zayado" in ta)
        anonyme.goto(BASE + "/?apercu-builder=1", wait_until="networkidle")
        anonyme.wait_for_timeout(1000)
        ok("Aperçu du brouillon refusé sans session admin", "Texte en brouillon seulement" not in anonyme.inner_text("body"))
        vitrine.goto(BASE + "/?apercu-builder=1", wait_until="load")
        vitrine.wait_for_timeout(2000)
        ok("Aperçu du brouillon sur la vitrine (admin)", "Texte en brouillon seulement" in vitrine.inner_text("body") and vitrine.locator("[data-testid=zb-bandeau-apercu]").count() == 1)

        # Historique : versions et comparaison
        page.click("[data-testid=zbe-ouvrir-historique]")
        page.wait_for_selector("[data-testid=zbe-historique]")
        ok("Historique : versions (publication incluse)", page.locator("[data-testid=zbe-historique] li").count() >= 2 and "Publication" in page.inner_text("[data-testid=zbe-historique]"))
        page.locator("[data-testid=zbe-historique] li button:has-text('Comparer')").last.click()
        page.wait_for_selector("[data-testid=zbe-diff]")
        ok("Historique : comparaison", page.locator("[data-testid=zbe-diff]").count() == 1)
        page.screenshot(path=f"{OUT}/04b-comparaison.png")
        print(page.evaluate("() => [...document.querySelectorAll('.ant-modal-wrap, .ant-drawer, .ant-modal-root, .ant-drawer-content-wrapper, .ant-modal-mask, .ant-drawer-mask')].map(e => e.className.slice(0,40) + ' z=' + getComputedStyle(e).zIndex + ' pos=' + getComputedStyle(e).position)"))
        page.locator(".ant-modal-footer button:has-text('Fermer')").click()
        page.wait_for_timeout(300)
        page.locator(".ant-drawer-close").click()
        page.wait_for_timeout(500)

        # Templates : application au brouillon
        page.click("[data-testid=zbe-ouvrir-templates]")
        page.wait_for_selector("[data-testid=zbe-templates]")
        ok("Templates : accueils Martfury proposés", page.locator("[data-testid^=zbe-tpl-accueil-]").count() >= 9)
        page.click("[data-testid=zbe-tpl-utiliser-accueil-marketplace-v1]")
        page.locator(".ant-modal-confirm .ant-btn-primary").click()
        page.wait_for_timeout(1500)
        ok("Template appliqué (sections du modèle V1)", cadre.locator(".zb-section").count() >= 6 and cadre.locator(".zb-w-offre-speciale").count() == 1)
        page.click("[data-testid=zbe-annuler]")
        page.wait_for_timeout(500)
        ok("Template annulable", cadre.locator(".zb-w-offre-speciale").count() == 0)

        # ── Page système : module protégé ──
        page.goto(BASE + "/page-builder?cle=systeme:panier", wait_until="load")
        page.wait_for_selector("[data-testid=zbe-espace]")
        cadre = page.frame_locator("[data-testid=zbe-iframe]")
        page.click("[data-testid=zbe-tuile-systeme-module]")
        page.wait_for_timeout(500)
        ok("Panier : module métier placé", cadre.locator(".zb-w-systeme-module").count() == 1)
        ok("Module métier : une seule fois (tuile retirée)", page.locator("[data-testid=zbe-tuile-systeme-module]").count() == 0)
        cadre.locator(".zb-w-systeme-module").click()
        page.keyboard.press("Delete")
        page.wait_for_timeout(400)
        ok("Module métier : suppression refusée", cadre.locator(".zb-w-systeme-module").count() == 1)
        cadre.locator(".zb-w-systeme-module").click(button="right")
        ok("Module métier : Supprimer et Dupliquer grisés", page.locator("[data-testid=zbe-menu-supprimer][aria-disabled=true]").count() == 1 and page.locator("[data-testid=zbe-menu-dupliquer][aria-disabled=true]").count() == 1)
        page.keyboard.press("Escape")
        page.screenshot(path=f"{OUT}/05-panier-protege.png")

        # ── Paramètres du site : barre d'annonce publiée ──
        page.click("[data-testid=zbe-ouvrir-site]")
        page.wait_for_selector("[data-testid=zbe-parametres-site]")
        page.locator("[data-testid=zbe-parametres-site] [data-testid=zbe-ctrl-actif] button").click()
        page.locator("[data-testid=zbe-parametres-site] [data-testid=zbe-ctrl-texte] input").fill("Livraison suivie par chaque boutique")
        page.wait_for_timeout(300)
        ok("Paramètres du site : aperçu immédiat dans le Canvas", cadre.locator("[data-testid=zb-annonce]").count() == 1)
        page.click("[data-testid=zbe-site-publier]")
        page.locator(".ant-modal-confirm .ant-btn-primary").click()
        page.wait_for_timeout(2500)
        anonyme.goto(BASE + "/shop", wait_until="networkidle")
        ok("Vitrine : barre d'annonce publiée", "Livraison suivie par chaque boutique" in anonyme.inner_text("body"))

        # Logos
        page.keyboard.press("Escape")
        page.wait_for_timeout(400)
        page.click("[data-testid=zbe-logo]")
        ok("Fenêtre Logos (App et Marketplace)", page.locator("[data-testid=zbe-popup-logo]").count() == 1)
        page.screenshot(path=f"{OUT}/06-logos.png")

        ok("Aucune erreur JavaScript", not erreurs, " | ".join(erreurs[:5]))
        nav.close()
    echecs = [r for r in resultats if not r[1]]
    print(f"\n{len(resultats) - len(echecs)}/{len(resultats)} vérifications réussies")
    sys.exit(1 if echecs else 0)


if __name__ == "__main__":
    main()
