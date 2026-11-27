# 06 — Services externes

Règle (ADR-001) : un fournisseur n'est appelé que depuis **un seul endroit**, avec des délais, des
tentatives et des erreurs gérés au même endroit.

| Domaine | Fournisseur | Où c'est appelé aujourd'hui |
|---|---|---|
| **IA (texte)** | Mammouth AI, avec repli sur la clé Emergent | `backend/llm_mammouth.py`, choix du modèle selon l'offre dans `reprise_conseil_ext.py` (à déplacer, lot 5) |
| IA (vidéo) | HeyGen | `backend/heygen_routes.py` |
| IA (images) | Mammouth AI ou OpenAI | `part2_ext.py` (`_generer_image`) |
| **Paiement** | Mollie (paiements, abonnements, Mollie Connect pour les tunnels) | `commerce_ext.py`, `routers/paiements_tunnels.py` |
| **E-mail** | Brevo (+ relais) | `server.py` (`send_email`), `newsletters_ext.py`, `emails_ia_ext.py`, `crm_ext.py` |
| **WhatsApp / SMS** | whatsapp-web.js (service à part), Telegram | `services_externes/whatsapp/service/` (Railway), `canaux_ext.py` |
| **Boutique** | Shopify Admin API | `shopify_auth.py` (jeton), `shopify_ext.py`, `boutique_installation_ext.py`, `shopify/outils/` |
| Prospection | Apollo, DataForSEO, DVF | `apollo_ext.py`, `radar_signaux.py` |
| Productivité | Trello, Make, Microsoft Teams, Google/Microsoft OAuth | `trello_ext.py`, `pilotage_ext.py`, `teams_ext.py`, `connexions_vault_ext.py` |
| Livraison | Aucun transporteur branché. Le suivi de commande passe par Shopify (`shopify_ext.py`) | |

Les clés sont des variables d'environnement Railway (jamais dans le dépôt). Les jetons des utilisateurs
sont chiffrés avec Fernet (`FERNET_KEY`).
