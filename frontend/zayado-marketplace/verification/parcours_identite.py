"""Parcours bout en bout : identité Zayado unique sur la Marketplace (Playwright, API locale, faux Google OIDC local).

Prérequis (local uniquement, jamais la production) :
  • faux_google.py lancé (127.0.0.1:8099) ; API locale sur :8001 lancée avec identite_federee_ext.GOOGLE_AUTH / GOOGLE_TOKEN /
    GOOGLE_CERTS pointés vers http://127.0.0.1:8099/auth, /token, /certs, et GOOGLE_CLIENT_ID/SECRET, FACEBOOK_CLIENT_ID/SECRET
    de test, URL_ESPACE_MARKETPLACE=http://127.0.0.1:3000, URL_ESPACE_APP=http://127.0.0.1:5173, ADMIN_EMAILS=admin@exemple.test ;
  • base jetable remplie par seed.py ; vitrine sur :3000 (NEXT_PUBLIC_URL_APP=http://127.0.0.1:5173).
Usage : python parcours_identite.py → 22 vérifications, captures dans ./captures."""
import json
import os
import sys
import time
import urllib.request as U

import httpx
from playwright.sync_api import sync_playwright

BASE, API = "http://127.0.0.1:3000", "http://127.0.0.1:8001/api"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "captures")
T = int(time.time())
MDP = "MotDePasse-Test-2026"
res = []


def ok(nom, cond, detail=""):
    res.append(bool(cond))
    print(("OK  " if cond else "ÉCHEC ") + nom + (f" — {detail}" if detail and not cond else ""))


def google(email, sub):
    json.dump({"email": email, "sub": sub, "given_name": "Anne"}, open("/tmp/faux_google.json", "w"))


def jeton(c, email, creer=True):
    r = c.post(f"{API}/auth/register", json={"email": email, "password": MDP}) if creer else None
    if r is None or r.status_code == 409:
        r = c.post(f"{API}/auth/login", json={"email": email, "password": MDP})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def main():
    c = httpx.Client(timeout=30)
    with sync_playwright() as pw:
        nav = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = nav.new_context(viewport={"width": 1440, "height": 900}, locale="fr-FR")
        page = ctx.new_page()
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))

        # 1. Page de connexion : identité Zayado, Google, Facebook
        page.goto(BASE + "/account/login", wait_until="networkidle")
        page.wait_for_timeout(1000)
        ok("Connexion : bouton « Continuer avec mon compte Zayado »",
           page.get_attribute("[data-testid=mp-sso-zayado]", "href") == "http://127.0.0.1:5173/auth/vers/marketplace?chemin=%2F")
        ok("Connexion : Google et Facebook (configurés côté serveur)",
           page.locator("[data-testid=mp-sso-google]").count() == 1 and page.locator("[data-testid=mp-sso-facebook]").count() == 1)
        page.screenshot(path=f"{OUT}/20-connexion-sso.png", full_page=True)

        # 2. Inscription VENDEUR avec Google (consentement coché) → onboarding vendeur
        email_v = f"anne{T}@gmail.test"
        google(email_v, f"g-{T}")
        page.goto(BASE + "/account/register", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.get_by_text("Acheter et vendre mes produits").first.click()
        page.locator("[data-testid=mp-register-consentement]").click()
        page.click("[data-testid=mp-sso-google]")
        page.wait_for_url("**/vendor/onboarding", timeout=20000)
        page.wait_for_timeout(1500)
        ok("Google + VENDEUR : connecté, onboarding vendeur", "Ouvrir ma boutique sur Zayado" in page.inner_text("body"))
        ok("Aucun code ni jeton dans l'adresse", "#" not in page.url and "code=" not in page.url, page.url)
        page.screenshot(path=f"{OUT}/21-onboarding-vendeur.png", full_page=True)
        page.fill("#nom_boutique", "Céramiques Anne")
        page.fill("#description", "Bols et tasses en grès, tournés à la main dans mon atelier.")
        page.fill("#adresse", "4 rue du Four")
        page.fill("#code_postal", "44000")
        page.fill("#ville", "Nantes")
        page.fill("#siret", "123 456 789 00012")
        page.click("[data-testid=mp-onboarding-envoyer]")
        page.wait_for_timeout(800)
        ok("Onboarding : contrat obligatoire", "Acceptez le contrat vendeur" in page.inner_text("body"))
        page.locator("[data-testid=mp-onboarding-contrat]").click()
        page.click("[data-testid=mp-onboarding-envoyer]")
        try:
            page.wait_for_selector("[data-testid=mp-statut-vendeur]", timeout=10000)
        except Exception:
            page.screenshot(path="/tmp/echec.png", full_page=True)
            print(page.inner_text("main") if page.locator("main").count() else page.inner_text("body")[:3000])
            raise
        ok("Onboarding : demande en cours de validation", "Demande en cours de validation" in page.inner_text("body"))
        page.screenshot(path=f"{OUT}/22-demande-vendeur.png", full_page=True)
        page.goto(BASE + "/account/user-information", wait_until="networkidle")
        page.wait_for_timeout(1200)
        prof = page.inner_text("[data-testid=mp-profils]")
        ok("Mon compte : CLIENT conservé + VENDEUR en attente", "Client" in prof and "demande en cours" in prof, prof)
        page.screenshot(path=f"{OUT}/23-mon-compte-profils.png", full_page=True)

        # 3. Administrateur central : rôle ADMIN Marketplace explicite, puis validation du vendeur
        h_admin = jeton(c, "admin@exemple.test")
        moi = c.get(f"{API}/marketplace/moi", headers=h_admin).json()
        ok("Admin central : pas ADMIN Marketplace par défaut", moi["profils"]["admin"] is False and moi["profils"]["admin_central"] is True)
        ok("Admin central sans autorisation : modération refusée", c.get(f"{API}/admin/marketplace/vendeurs", headers=h_admin).status_code == 403)
        c.put(f"{API}/admin/marketplace/administrateurs/{moi['compte']['id']}", headers=h_admin, json={"admin": True})
        dem = c.get(f"{API}/admin/marketplace/vendeurs?statut=demande", headers=h_admin).json()["items"]
        cible = next(d for d in dem if d["email"] == email_v)
        r = c.post(f"{API}/admin/marketplace/vendeurs/{cible['user_id']}/decision", headers=h_admin, json={"decision": "valider"})
        ok("Admin Marketplace : vendeur validé", r.json().get("statut") == "actif", r.text)
        page.goto(BASE + "/vendor/onboarding", wait_until="networkidle")
        page.wait_for_timeout(1500)
        ok("Vendeur validé : « Ouvrir mon espace vendeur »", page.locator("[data-testid=mp-ouvrir-espace-vendeur]").count() == 1)
        jv = page.evaluate("localStorage.getItem('zy_marketplace_jeton')")
        ok("Rôle de l'App inchangé (client)", c.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {jv}"}).json()["role"] == "client")
        # Ouverture de l'App sans reconnexion : code à usage unique dans le fragment
        page.route("http://127.0.0.1:5173/**", lambda route: route.fulfill(status=200, body="app"))
        page.click("[data-testid=mp-ouvrir-espace-vendeur]")
        page.wait_for_url("http://127.0.0.1:5173/**", timeout=10000)
        u = page.url
        ok("Vers Zayado App : /auth/retour#code=…&suite=/espace-vendeur", u.startswith("http://127.0.0.1:5173/auth/retour#code=") and u.endswith("suite=/espace-vendeur"), u)

        # 4. Déconnexion puis Google sans consentement préalable → étape de création
        ctx2 = nav.new_context(viewport={"width": 1440, "height": 900}, locale="fr-FR")
        p2 = ctx2.new_page()
        email_n = f"nouveau{T}@gmail.test"
        google(email_n, f"g-n-{T}")
        p2.goto(BASE + "/account/login", wait_until="networkidle")
        p2.wait_for_timeout(800)
        p2.click("[data-testid=mp-sso-google]")
        p2.wait_for_selector("[data-testid=mp-sso-creation]", timeout=20000)
        ok("Google sans compte ni consentement : étape de création", email_n in p2.inner_text("body"))
        p2.screenshot(path=f"{OUT}/24-sso-creation.png", full_page=True)
        p2.click("[data-testid=mp-sso-creer]")
        p2.wait_for_timeout(500)
        ok("Création : consentement obligatoire", "Acceptez les conditions" in p2.inner_text("body"))
        p2.locator("[data-testid=mp-sso-consentement]").click()
        p2.click("[data-testid=mp-sso-creer]")
        p2.wait_for_url(BASE + "/", timeout=15000)
        p2.goto(BASE + "/account/user-information", wait_until="networkidle")
        p2.wait_for_timeout(1200)
        ok("Création : compte Zayado connecté (CLIENT)", email_n in p2.inner_text("body") and "Client" in p2.inner_text("[data-testid=mp-profils]"))
        ctx2.close()

        # 5. Compte App existant + Google (e-mail vérifié) : même compte, pas de doublon
        email_app = f"client{T}@exemple.test"
        h_app = jeton(c, email_app)
        id_app = c.get(f"{API}/marketplace/moi", headers=h_app).json()["compte"]["id"]
        google(email_app, f"g-app-{T}")
        ctx3 = nav.new_context(locale="fr-FR")
        p3 = ctx3.new_page()
        p3.goto(BASE + "/account/login", wait_until="networkidle")
        p3.wait_for_timeout(800)
        p3.click("[data-testid=mp-sso-google]")
        p3.wait_for_url(BASE + "/", timeout=20000)
        p3.wait_for_timeout(800)
        jeton_mp = p3.evaluate("localStorage.getItem('zy_marketplace_jeton')")
        id_mp = c.get(f"{API}/marketplace/moi", headers={"Authorization": f"Bearer {jeton_mp}"}).json()["compte"]["id"]
        ok("Compte App existant : Google ouvre le même compte (aucun doublon)", id_mp == id_app)
        ctx3.close()

        # 6. Depuis l'App : « Accéder à la Marketplace » (transfert de session)
        url = c.post(f"{API}/auth/transfert", headers=h_app, json={"espace": "marketplace", "chemin": "/account/orders"}).json()["url"]
        ctx4 = nav.new_context(locale="fr-FR")
        p4 = ctx4.new_page()
        p4.goto(url, wait_until="networkidle")
        p4.wait_for_url(BASE + "/account/orders", timeout=15000)
        p4.wait_for_timeout(1000)
        ok("App → Marketplace : connecté sans ressaisie, page demandée", "Mes commandes" in p4.inner_text("body"))
        p4.goto(url, wait_until="networkidle")
        p4.wait_for_timeout(1500)
        ok("Code de transfert à usage unique", "expiré ou déjà utilisé" in p4.inner_text("body"))
        p4.screenshot(path=f"{OUT}/25-transfert-rejoue.png", full_page=True)
        ctx4.close()

        # 7. Erreurs SSO compréhensibles
        page.goto(BASE + "/auth/sso?erreur=navigateur_different", wait_until="networkidle")
        page.wait_for_timeout(800)
        ok("Erreur SSO : message clair", "Navigateur différent" in page.inner_text("body"))
        page.screenshot(path=f"{OUT}/26-erreur-sso.png", full_page=True)
        ok("Démarrage SSO depuis un site tiers refusé",
           c.post(f"{API}/identite/oauth/google/debut", headers={"Origin": "https://pirate.test"}, json={"espace": "marketplace"}).status_code == 403)
        ok("Aucune erreur JavaScript", not erreurs, "; ".join(erreurs[:3]))
        nav.close()
    print(f"\n{sum(res)}/{len(res)} vérifications réussies")
    return 0 if all(res) else 1


if __name__ == "__main__":
    sys.exit(main())
