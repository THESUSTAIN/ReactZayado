"""Offre Marketplace (marketplace_offre_ext, 2026-12-06) : catégories, services, boutiques multiples, clients, messagerie.

Non-régression : un vendeur d'avant (nom de boutique dans son profil, rayon en texte) garde la même boutique, le même
slug public et ses fiches ; la boutique principale n'est créée en base qu'au premier usage, avec ce même slug.
"""
import pytest

from tests.test_commandes_marketplace import _commander, _vendeur, DESCRIPTION
from tests.test_marketplace_identite import _accorder_admin_mp, _uid


@pytest.fixture
def admin_mp(client, compte):
    email, h = compte(role="admin")
    _accorder_admin_mp(client, email)
    return email, h


def _publier(client, h, corps):
    p = client.post("/api/vendeur/produits", headers=h, json={"description": DESCRIPTION, **corps})
    assert p.status_code == 200, p.text
    r = client.post(f"/api/vendeur/produits/{p.json()['id']}/mettre-en-ligne", headers=h)
    assert r.status_code == 200, r.text
    return p.json()


def test_vendeur_existant_garde_sa_boutique_et_son_slug(client, compte):
    _, h, url = _vendeur(client, compte, "Atelier Historique")
    p = _publier(client, h, {"titre": "Bougie ancienne", "prix": "12", "categorie": "Rituel", "images": [url]})
    slug_avant = client.get(f"/api/catalogue/produits/{p['id']}").json()["boutique"]["slug"]
    # Première ouverture de l'onglet Boutiques : la boutique implicite devient la principale, même slug.
    boutiques = client.get("/api/vendeur/boutiques", headers=h).json()["items"]
    assert len(boutiques) == 1 and boutiques[0]["principale"] and boutiques[0]["slug"] == slug_avant
    fiche = client.get(f"/api/catalogue/produits/{p['id']}").json()
    assert fiche["boutique"]["slug"] == slug_avant and fiche["type"] == "produit"
    # L'ancien rayon texte est rattaché à la catégorie administrée du même nom.
    assert fiche["categorie"]["slug"] == "rituel" and p["categorie_id"]


def test_zero_puis_plusieurs_boutiques(client, compte):
    _, h = compte(role="vendeur")
    assert client.get("/api/vendeur/boutiques", headers=h).json()["items"] == []        # 0 boutique
    r = client.post("/api/vendeur/produits", headers=h, json={"titre": "Sans boutique", "prix": "5"})
    assert r.status_code == 400
    b1 = client.post("/api/vendeur/boutiques", headers=h, json={"nom": "Maison Lin"}).json()
    b2 = client.post("/api/vendeur/boutiques", headers=h, json={"nom": "Atelier Cuir"}).json()
    assert b1["principale"] and not b2["principale"] and b1["slug"] != b2["slug"]
    client.put("/api/vendeur/profil", headers=h, json={"email_contact": "v@t.fr", "conditions_acceptees": True})
    url = client.post("/api/vendeur/images", headers=h, json={
        "data": "data:image/jpeg;base64," + __import__("base64").b64encode(b"\xff\xd8\xff\xe0" + b"0" * 3000).decode()}).json()["url"]
    p = _publier(client, h, {"titre": "Ceinture", "prix": "40", "images": [url], "boutique_id": b2["id"]})
    assert client.get(f"/api/catalogue/produits/{p['id']}").json()["boutique"]["nom"] == "Atelier Cuir"
    noms = {b["nom"] for b in client.get("/api/catalogue/boutiques").json()["items"]}
    assert "Atelier Cuir" in noms and "Maison Lin" not in noms   # une boutique sans fiche en ligne n'est pas listée
    # Boutique archivée : ses fiches quittent la vitrine, rien n'est supprimé.
    assert client.post(f"/api/vendeur/boutiques/{b2['id']}/archiver", headers=h).json()["fiches_retirees"] == 1
    assert client.get(f"/api/catalogue/produits/{p['id']}").status_code == 404
    assert client.post(f"/api/vendeur/boutiques/{b1['id']}/archiver", headers=h).status_code == 409   # principale
    autre = compte(role="vendeur")[1]
    assert client.put(f"/api/vendeur/boutiques/{b1['id']}", headers=autre, json={"nom": "Piratée"}).status_code == 404


def test_service_sans_stock_ni_frais_de_port(client, compte, env):
    env(ENV="local", MARKETPLACE_FRAIS_PORT="5")
    _, h, url = _vendeur(client, compte, "Cabinet Conseil")
    cat = next(c for c in client.get("/api/catalogue/rayons?type=service").json()["items"] if c["slug"] == "conseil")
    r = client.post("/api/vendeur/produits", headers=h, json={"titre": "Séance stratégie", "prix": "90", "type": "service",
                                                               "categorie_id": cat["id"], "description": DESCRIPTION})
    assert client.get(f"/api/vendeur/produits/{r.json()['id']}/verifier", headers=h).json()["pret"] is False  # modalité
    s = _publier(client, h, {"titre": "Séance stratégie", "prix": "90", "type": "service", "categorie_id": cat["id"],
                             "stock": 3, "service": {"modalite": "en_ligne", "duree_minutes": 60}})
    fiche = client.get(f"/api/catalogue/produits/{s['id']}").json()
    assert fiche["type"] == "service" and fiche["stock"] is None and fiche["service"]["duree_minutes"] == 60
    services = client.get("/api/catalogue/produits?type=service").json()["items"]
    assert s["id"] in [x["id"] for x in services] and all(x["type"] == "service" for x in services)
    # Catégorie réservée aux produits refusée pour un service.
    rituel = next(c for c in client.get("/api/catalogue/rayons").json()["items"] if c["slug"] == "rituel")
    assert client.post("/api/vendeur/produits", headers=h, json={"titre": "X", "prix": "1", "type": "service",
                                                                  "categorie_id": rituel["id"]}).status_code == 422
    _, ha = compte()
    corps = _commander(client, ha, [{"produit_id": s["id"], "quantite": 2}]).json()
    assert corps["commande"]["frais_port"] == 0 and corps["commande"]["montant"] == 180
    cid = corps["commande"]["id"]
    # Suivi d'un service : « en cours » sans transporteur.
    assert client.put(f"/api/vendeur/marketplace/commandes/{cid}/suivi", headers=h, json={"etape": "expediee"}).status_code == 200


def test_categories_administrees(client, compte, admin_mp):
    _, ha = admin_mp
    _, hc = compte()
    assert client.post("/api/admin/marketplace/categories", headers=hc, json={"nom": "Pirate"}).status_code == 403
    parent = client.post("/api/admin/marketplace/categories", headers=ha, json={"nom": "Maison", "type": "produit"}).json()
    enfant = client.post("/api/admin/marketplace/categories", headers=ha,
                         json={"nom": "Bougies parfumées", "type": "produit", "parent_id": parent["id"]}).json()
    assert client.post("/api/admin/marketplace/categories", headers=ha,
                       json={"nom": "Trop profond", "parent_id": enfant["id"]}).status_code == 422
    assert client.post("/api/admin/marketplace/categories", headers=ha, json={"nom": "maison"}).status_code == 409
    _, hv, url = _vendeur(client, compte, "Atelier Parfum")
    p = _publier(client, hv, {"titre": "Bougie figue", "prix": "18", "images": [url], "categorie_id": enfant["id"]})
    # Filtre sur la catégorie parente : inclut la sous-catégorie.
    assert p["id"] in [x["id"] for x in client.get("/api/catalogue/produits?categorie=maison").json()["items"]]
    rayons = {c["slug"]: c for c in client.get("/api/catalogue/categories").json()["items"]}
    assert rayons["bougies-parfumees"]["parent"] == "maison" and rayons["maison"]["nombre"] >= 1
    # Utilisée : désactivée, pas supprimée ; renommage recopié sur les fiches.
    client.put(f"/api/admin/marketplace/categories/{enfant['id']}", headers=ha,
               json={"nom": "Bougies", "type": "produit", "parent_id": parent["id"]})
    assert client.get(f"/api/catalogue/produits/{p['id']}").json()["categorie"]["nom"] == "Bougies"
    assert client.delete(f"/api/admin/marketplace/categories/{enfant['id']}", headers=ha).json()["desactivee"] is True


def test_clients_et_messagerie_payante(client, compte, env, admin_mp):
    env(ENV="local")
    _, ha = admin_mp
    ev, hv, url = _vendeur(client, compte, "Atelier Messages")
    vid = _uid(client, ev)
    p = _publier(client, hv, {"titre": "Tasse émaillée", "prix": "22", "images": [url]})
    fiche = client.get(f"/api/catalogue/produits/{p['id']}").json()
    assert fiche["contact_direct"] is False
    _, hc = compte()
    # Option inactive : le client ne peut pas écrire.
    assert client.post("/api/marketplace/conversations", headers=hc,
                       json={"produit_id": p["id"], "message": "Bonjour"}).status_code == 403
    assert client.post("/api/vendeur/options/chat/demander", headers=hv).json()["chat"]["statut"] == "demande"
    assert any(o["vendeur_id"] == vid for o in client.get("/api/admin/marketplace/options", headers=ha).json()["items"])
    assert client.put(f"/api/admin/marketplace/vendeurs/{vid}/options/chat", headers=hv,
                      json={"statut": "actif"}).status_code == 403
    client.put(f"/api/admin/marketplace/vendeurs/{vid}/options/chat", headers=ha, json={"statut": "actif"})
    assert client.get(f"/api/catalogue/produits/{p['id']}").json()["contact_direct"] is True
    conv = client.post("/api/marketplace/conversations", headers=hc,
                       json={"produit_id": p["id"], "message": "La tasse passe-t-elle au lave-vaisselle ?"}).json()
    assert conv["sujet"] == "Tasse émaillée"
    liste = client.get("/api/vendeur/conversations", headers=hv).json()
    assert liste["non_lus"] == 1 and liste["items"][0]["client"]["nom"].startswith("Client ")
    client.post(f"/api/marketplace/conversations/{conv['id']}/messages", headers=hv, json={"texte": "Oui, sans souci."})
    msgs = client.get(f"/api/marketplace/conversations/{conv['id']}/messages", headers=hc).json()["items"]
    assert [m["role"] for m in msgs] == ["client", "vendeur"] and msgs[0]["moi"] is True
    autre = compte()[1]
    assert client.get(f"/api/marketplace/conversations/{conv['id']}/messages", headers=autre).status_code == 404
    # Le client qui a écrit apparaît comme prospect ; après achat, comme client, sans son e-mail.
    clients = client.get("/api/vendeur/clients", headers=hv).json()["items"]
    assert [c["statut"] for c in clients] == ["prospect"]
    _commander(client, hc, [{"produit_id": p["id"], "quantite": 1}])
    c = client.get("/api/vendeur/clients", headers=hv).json()["items"][0]
    assert c["statut"] == "client" and c["commandes"] == 1 and c["nom"] == "Claire M." and "email" not in c
    client.put(f"/api/vendeur/clients/{c['id']}/note", headers=hv, json={"note": "Fidèle", "etiquettes": ["VIP"]})
    detail = client.get(f"/api/vendeur/clients/{c['id']}", headers=hv).json()
    assert detail["etiquettes"] == ["VIP"] and detail["achats"][0]["titre"] == "Tasse émaillée"
    # Option coupée : plus d'envoi, mais l'historique reste lisible.
    client.put(f"/api/admin/marketplace/vendeurs/{vid}/options/chat", headers=ha, json={"statut": "inactif"})
    assert client.post(f"/api/marketplace/conversations/{conv['id']}/messages", headers=hc,
                       json={"texte": "Encore là ?"}).status_code == 403
    assert len(client.get(f"/api/marketplace/conversations/{conv['id']}/messages", headers=hv).json()["items"]) == 2
