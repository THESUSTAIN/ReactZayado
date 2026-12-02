"""Données de démonstration LOCALES pour le test bout en bout (base SQLite jetable, jamais la production).
Crée deux vendeurs et des fiches publiées en passant par les vraies routes de l'API (Shopify simulé).
Usage : python seed.py /chemin/base-locale.db  (la même base que DATABASE_URL de l'API locale)."""
import base64
import io
import sys

import httpx

API = "http://127.0.0.1:8001/api"
MDP = "MotDePasse-Test-2026"


def jpg(couleur):
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", (600, 600), couleur).save(b, "JPEG")
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


def compte(c, email):
    r = c.post(f"{API}/auth/register", json={"email": email, "password": MDP})
    if r.status_code == 409:
        r = c.post(f"{API}/auth/login", json={"email": email, "password": MDP})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def main():
    c = httpx.Client(timeout=30)
    boutiques = [
        ("vendeur1@exemple.test", "Atelier Lumière", "Bougies et rituels du soir, fabriqués à la main en Bretagne.", [
            ("Bougie Rituel du soir", "24.90", "Rituel", 5, (196, 160, 120)),
            ("Coffret trois bougies", "59.00", "Pack", 2, (120, 90, 70)),
            ("Bougie Clarté du matin", "19.50", "Rituel", 0, (230, 210, 170)),
        ]),
        ("vendeur2@exemple.test", "Papeterie Nord", "Carnets de pilotage et agendas pour avancer chaque semaine.", [
            ("Carnet Clarté", "19.00", "Organisation", None, (41, 65, 116)),
            ("Agenda Énergie 2027", "35.50", "Organisation", 12, (13, 31, 56)),
            ("Huile de massage apaisante", "14.90", "Corps", 8, (140, 170, 120)),
        ]),
    ]
    import sqlite3
    base = sqlite3.connect(sys.argv[1])
    for email, *_ in boutiques:
        compte(c, email)
        base.execute("UPDATE users SET role='vendeur' WHERE email=?", (email,))
        base.commit()
    base.commit()
    for email, nom, desc, produits in boutiques:
        h = compte(c, email)  # nouveau jeton : rôle vendeur
        c.put(f"{API}/vendeur/profil", headers=h, json={"nom_boutique": nom, "email_contact": email, "description": desc,
                                                        "site": "https://exemple.test", "conditions_acceptees": True})
        for titre, prix, rayon, stock, couleur in produits:
            url = c.post(f"{API}/vendeur/images", headers=h, json={"data": jpg(couleur)}).json()["url"]
            p = c.post(f"{API}/vendeur/produits", headers=h, json={
                "titre": titre, "prix": prix, "categorie": rayon, "stock": stock, "images": [url],
                "description": f"{titre} : fiche de démonstration locale, créée pour vérifier la vitrine Martfury de bout en bout."}).json()
            print(titre, p.get("statut"), p.get("id"))
    # Publication : en production elle passe par Shopify ; ici on la simule directement en base.
    base.execute("UPDATE vendor_products SET statut='publie', publie_le=CURRENT_TIMESTAMP")
    base.commit()
    print("catalogue :", c.get(f"{API}/catalogue/produits").json()["total"], "produits")


if __name__ == "__main__":
    sys.exit(main())
