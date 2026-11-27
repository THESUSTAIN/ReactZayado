# 05 — Services partagés

Ils servent Zayado et VisionAct. Ils ne doivent dépendre d'aucune des deux applications (ADR-001 §5).

| Service | Où | Rôle |
|---|---|---|
| **Socle technique** | `backend/socle/` | Configuration, base, temps et identifiants, contexte de la requête (qui, quel espace, quel rôle) |
| **Authentification** | `server.py` (`_AuthMiddleware`, JWT, `/api/auth/*`), contexte `identite_acces` | Connexion, liste des routes publiques, suspension de comptes (`comptes_admin_ext.py`) |
| **Rôles et droits** | `server.py` (`exiger_role`), `frontend/src/zy/lib/droits.js` | Rôles client, admin et vendeur. Les droits par offre sont dans `offres_facturation` (bloc 02) |
| **Espaces Perso / Pro (tenant)** | `espace_pro_ext.py` | En espace Pro, l'identifiant de travail devient celui de l'organisation |
| **SSO « Se connecter avec Zayado »** | `sso_ext.py`, page `/connexion-externe` | Zayado sert de fournisseur d'identité à des applications séparées (future VisionAct autonome) |
| **Notifications** | `notifications_ext.py` (cloche), `push_ext.py` (Web Push), `canaux_ext.py` (WhatsApp/Telegram), `relances_ext.py`, `actualite_ext.py`, `onboarding_ext.py` | Inventaire des messages : [NOTIFICATIONS.md](NOTIFICATIONS.md) |
| **Stockage de fichiers** | `uploads_ext.py` (stockage objet), médias du carrousel (`carrousel_ext.py`) | Aujourd'hui propre à chaque usage : à mutualiser quand un deuxième besoin apparaîtra |
| **Communication entre applications** | SSO (ci-dessus), iframes `/embed/*` pour Shopify, secret partagé avec `WhatsApp-service` | |
