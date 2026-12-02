"""Commandes de la marketplace (marketplace_commandes_ext) : prix recalculés par le serveur, paiement chez le
fournisseur actif, effets du paiement (stock, ventes des vendeurs, reversements), suivi d'expédition."""
import base64

import server

JPG = b"\xff\xd8\xff\xe0" + b"0" * 3000
DESCRIPTION = "Fiche de test suffisamment longue pour passer la validation de la boutique en ligne."
ADRESSE = {"nom": "Claire Martin", "adresse": "12 rue des Lilas", "code_postal": "35000", "ville": "Rennes",
           "telephone": "0611223344"}


def _vendeur(client, compte, nom):
    email, h = compte(role="vendeur")
    client.put("/api/vendeur/profil", headers=h, json={"nom_boutique": nom, "email_contact": email, "conditions_acceptees": True})
    url = client.post("/api/vendeur/images", headers=h, json={
        "data": "data:image/jpeg;base64," + base64.b64encode(JPG).decode()}).json()["url"]
    return email, h, url


def _produit(client, h, url, titre, prix, stock=None):
    p = client.post("/api/vendeur/produits", headers=h, json={"titre": titre, "prix": prix, "categorie": "Rituel",
                                                              "images": [url], "stock": stock, "description": DESCRIPTION}).json()
    r = client.post(f"/api/vendeur/produits/{p['id']}/mettre-en-ligne", headers=h)  # sans Shopify : marketplace seule
    assert r.status_code == 200 and r.json()["statut"] == "publie", r.text
    return p["id"]


def _stock(pid):
    async def lire():
        async with server.async_session() as db:
            return (await db.get(server.VendorProduct, pid)).stock
    return lire


def _commander(client, h, lignes, **kw):
    return client.post("/api/marketplace/commandes", headers=h,
                       json={"lignes": lignes, "adresse": ADRESSE, "cgv_acceptees": True, **kw})


def test_publication_sans_shopify_sur_la_marketplace(client, compte):
    _, h, url = _vendeur(client, compte, "Atelier Sans Shopify")
    pid = _produit(client, h, url, "Bougie locale", "12")
    assert client.get(f"/api/catalogue/produits/{pid}").status_code == 200


def test_commande_validee_par_le_serveur(client, compte):
    _, hv, url = _vendeur(client, compte, "Boutique Contrôles")
    pid = _produit(client, hv, url, "Carnet", "19.90", stock=2)
    _, ha = compte()
    assert client.post("/api/marketplace/commandes", json={"lignes": [{"produit_id": pid, "quantite": 1}],
                                                           "adresse": ADRESSE, "cgv_acceptees": True}).status_code == 401
    assert _commander(client, ha, [{"produit_id": pid, "quantite": 1}], cgv_acceptees=False).status_code == 422
    r = _commander(client, ha, [{"produit_id": pid, "quantite": 3}])
    assert r.status_code == 409 and r.json()["detail"]["problemes"][0]["disponible"] == 2
    r = _commander(client, ha, [{"produit_id": "inconnu", "quantite": 1}])
    assert r.status_code == 409 and "plus en vente" in r.json()["detail"]["problemes"][0]["motif"]
    assert _commander(client, hv, [{"produit_id": pid, "quantite": 1}]).status_code == 409  # ses propres produits
    # Aucun fournisseur de paiement configuré (ni simulation locale) : refus clair, rien n'est créé.
    assert _commander(client, ha, [{"produit_id": pid, "quantite": 1}]).status_code == 503
    assert client.get("/api/marketplace/commandes", headers=ha).json()["items"] == []


def test_parcours_paiement_mollie_multi_vendeurs(client, compte, env, faux):
    env(MOLLIE_API_KEY="test_" + "a" * 30, MARKETPLACE_FRAIS_PORT="4,90", MARKETPLACE_URL="https://vitrine.test")
    e1, h1, u1 = _vendeur(client, compte, "Atelier Un")
    e2, h2, u2 = _vendeur(client, compte, "Atelier Deux")
    a = _produit(client, h1, u1, "Bougie A", "24.90", stock=5)
    b = _produit(client, h2, u2, "Carnet B", "10", stock=None)
    email_acheteur, ha = compte()

    r = _commander(client, ha, [{"produit_id": a, "quantite": 2}, {"produit_id": b, "quantite": 1}])
    assert r.status_code == 200, r.text
    corps = r.json()
    cmd = corps["commande"]
    # 2 × 24,90 + 10 + 2 boutiques × 4,90 de port = 69,60 €
    assert cmd["montant"] == 69.6 and cmd["sous_total"] == 59.8 and cmd["frais_port"] == 9.8
    assert cmd["statut"] == "pending" and corps["checkoutUrl"].startswith("https://www.mollie.com/checkout/")
    pid_paiement = corps["checkoutUrl"].rsplit("/", 1)[-1]
    envoye = faux.mollie[pid_paiement]
    assert envoye["amount"] == {"currency": "EUR", "value": "69.60"}
    assert envoye["redirectUrl"] == f"https://vitrine.test/account/payment-success?commande={cmd['id']}"

    # Avant paiement : rien pour le vendeur, stock intact
    assert client.get("/api/vendeur/marketplace/commandes", headers=h1).json()["items"] == []
    assert client.portal.call(_stock(a)) == 5

    faux.payes.add(pid_paiement)
    assert client.post("/api/mollie/webhook", data={"id": pid_paiement}).status_code == 200
    assert client.post("/api/mollie/webhook", data={"id": pid_paiement}).status_code == 200  # rejoué : sans effet
    assert client.portal.call(_stock(a)) == 3

    detail = client.get(f"/api/marketplace/commandes/{cmd['id']}", headers=ha).json()
    assert detail["statut"] == "paid" and {l["statut"] for l in detail["lignes"]} == {"a_preparer"}
    assert [c["id"] for c in client.get("/api/marketplace/commandes", headers=ha).json()["items"]] == [cmd["id"]]

    v1 = client.get("/api/vendeur/marketplace/commandes", headers=h1).json()["items"]
    assert len(v1) == 1 and [l["titre"] for l in v1[0]["lignes"]] == ["Bougie A"]  # uniquement SES lignes
    assert v1[0]["adresse"]["ville"] == "Rennes" and email_acheteur not in str(v1)
    assert v1[0]["total"] == 54.7  # 49,80 + 4,90 de port

    # Bilan vendeur : vente marketplace comptée, commission 15 % par défaut, reversement possible
    bilan = client.get("/api/vendeur/tableau-de-bord", headers=h1).json()
    assert bilan["ca_brut"] == 54.7 and bilan["commission_montant"] == 8.2 and bilan["solde_disponible"] == 46.5
    client.put("/api/vendeur/iban", headers=h1, json={"titulaire": "Atelier Un", "iban": "FR7630006000011234567890189"})
    assert client.post("/api/vendeur/reversements", headers=h1, json={"montant": 46.5}).status_code == 200
    assert client.post("/api/vendeur/reversements", headers=h1, json={"montant": 1}).status_code == 409

    # Suivi d'expédition par le vendeur, visible par l'acheteur ; un autre vendeur n'y a pas accès
    assert client.put(f"/api/vendeur/marketplace/commandes/{cmd['id']}/suivi", headers=h1,
                      json={"etape": "expediee"}).status_code == 422
    assert client.put(f"/api/vendeur/marketplace/commandes/{cmd['id']}/suivi", headers=h1,
                      json={"etape": "expediee", "transporteur": "Colissimo", "numero": "6A123"}).status_code == 200
    _, h3, _ = _vendeur(client, compte, "Atelier Trois")
    assert client.put(f"/api/vendeur/marketplace/commandes/{cmd['id']}/suivi", headers=h3,
                      json={"etape": "livree"}).status_code == 404
    lignes = {l["titre"]: l for l in client.get(f"/api/marketplace/commandes/{cmd['id']}", headers=ha).json()["lignes"]}
    assert lignes["Bougie A"]["statut"] == "expediee" and lignes["Bougie A"]["numero_suivi"] == "6A123"
    assert lignes["Carnet B"]["statut"] == "a_preparer"

    # Un autre acheteur ne voit pas la commande
    _, hx = compte()
    assert client.get(f"/api/marketplace/commandes/{cmd['id']}", headers=hx).status_code == 404


def test_paiement_echoue_ne_touche_ni_stock_ni_ventes(client, compte, env, faux):
    env(MOLLIE_API_KEY="test_" + "b" * 30)
    _, hv, url = _vendeur(client, compte, "Atelier Échec")
    pid = _produit(client, hv, url, "Bougie échec", "15", stock=4)
    _, ha = compte()
    corps = _commander(client, ha, [{"produit_id": pid, "quantite": 1}]).json()
    paiement = corps["checkoutUrl"].rsplit("/", 1)[-1]
    faux.recurrents[paiement] = {"status": "failed"}
    client.post("/api/mollie/webhook", data={"id": paiement})
    d = client.get(f"/api/marketplace/commandes/{corps['commande']['id']}", headers=ha).json()
    assert d["statut"] == "failed" and d["lignes"][0]["statut"] == "annulee"
    assert client.portal.call(_stock(pid)) == 4
    assert client.get("/api/vendeur/tableau-de-bord", headers=hv).json()["ca_brut"] == 0


def test_mode_simulation_local_sans_cle(client, compte, env):
    env(ENV="local", MARKETPLACE_FRANCO="20", MARKETPLACE_FRAIS_PORT="5")
    _, hv, url = _vendeur(client, compte, "Atelier Local")
    pid = _produit(client, hv, url, "Bougie locale simulée", "25", stock=3)
    _, ha = compte()
    corps = _commander(client, ha, [{"produit_id": pid, "quantite": 1}]).json()
    assert corps["simulation"] is True and corps["commande"]["statut"] == "paid"
    assert corps["commande"]["frais_port"] == 0  # franco à 20 €
    assert client.portal.call(_stock(pid)) == 2
    assert client.get("/api/catalogue/configuration").json()["simulation"] is True


def test_simulation_docker_dev_explicite_et_jamais_en_production(client, compte, env):
    from marketplace_commandes_ext import paiement_simule
    env(ENV="dev", MARKETPLACE_PAIEMENT_SIMULE="1")
    assert paiement_simule() is True
    env(ENV="production")
    assert paiement_simule() is False
    env(ENV="dev", MARKETPLACE_PAIEMENT_SIMULE="1", MOLLIE_API_KEY="test_" + "c" * 30)
    assert paiement_simule() is False  # une clé est présente : le vrai paiement (mode test) est utilisé
