# Inventaire — Zayado Entreprise (étape 3)

Établi le 2026-11-19 **avant** la création de `frontend/zayado-entreprise`, à partir du code de `frontend/zayado-frontend`
(graphe des imports) et du référentiel `tests/reference/routes.json` (accès des routes). Toutes les routes listées
sont **existantes et inchangées** ; les deux applications (Standard & Pro, Entreprise) les appellent à l'identique.

## Fonctionnalités, écrans et dépendances

| Fonctionnalité | Écran d'origine | Fichiers (graphe complet) | Routes API |
|---|---|---|---|
| Ton entreprise (/entreprise, /entreprise/rejoindre) | `zy/pages/Entreprise.jsx` + `EntrepriseRejoindre.jsx` (11 vues : aujourd'hui, pièces, planning, temps, absences, décompte, mes infos, équipe, reprise, réglages, assistant, bases & pages, démarrage) | 73 | 110 |
| Plan d'action | `pages/copilote/PlanAction.tsx` (actions, objectifs, processus) | 47 | 42 |
| Idées | `zy/pages/Ideas.jsx` (`IdeesContenu`) | 7 | 13 |
| Sources | `zy/pages/Sources.jsx` | 41 | 40 |
| Processus | `zy/pages/Processus.jsx` (onglet du plan) | 2 | 2 |
| Agents | `zy/pages/Agents.jsx` (mes agents, missions) | 45 | 53 |
| Chatbot B2B | `zy/pages/ChatbotB2B.jsx` (Agent Business) | 43 | 43 |

Routes communes à presque toutes les pages (en-tête, chat, notifications, profil) : `/abonnement`, `/auth/me`, `/canaux/whatsapp/qr`, `/checkins`, `/connections/whatsapp/restart`, `/connections/whatsapp/status`, `/copilote/bienvenue`, `/copilote/cercle`, `/copilote/contexte`, `/copilote/decisions`, `/copilote/decisions/suggerer`, `/copilote/decisions/{x}`, `/copilote/decisions/{x}/valider-email`, `/copilote/enregistres`, `/copilote/history`, `/copilote/point-du-jour`, `/diagnostic`, `/documents/dossier`, `/documents/generer`, `/documents/image`, `/documents/ouvrir`, `/documents/ranger-fichier`, `/entreprise/apercu`, `/entreprise/moi`, `/entreprise/reprise`, `/growth/work-request`, `/marque`, `/mindset/lettres`, `/notifications`, `/notifications/tout-lu`.

## Routes propres à chaque fonctionnalité

**Ton entreprise (/entreprise, /entreprise/rejoindre)** (73) : `/cession/dossiers`, `/connexion/oauth/{x}/start`, `/connexion/options`, `/entreprise/absences`, `/entreprise/absences/{x}`, `/entreprise/absences/{x}/decision`, `/entreprise/activer`, `/entreprise/annuaire`, `/entreprise/assistant`, `/entreprise/chrono`, `/entreprise/chrono/arreter`, `/entreprise/chrono/demarrer`, `/entreprise/commentaires`, `/entreprise/contrats`, `/entreprise/decompte`, `/entreprise/decompte/export`, `/entreprise/excel/export`, `/entreprise/excel/modele`, `/entreprise/fiches/{x}`, `/entreprise/installation`, `/entreprise/installer`, `/entreprise/journal`, `/entreprise/liaison`, `/entreprise/liaison/notifs`, `/entreprise/membres`, `/entreprise/membres/{x}`, `/entreprise/membres/{x}/export`, `/entreprise/membres/{x}/lien`, `/entreprise/membres/{x}/secu`, `/entreprise/mon-drive`, `/entreprise/parametres`, `/entreprise/pieces`, `/entreprise/pieces/{x}`, `/entreprise/planning`, `/entreprise/planning/a-regarder`, `/entreprise/planning/{x}`, `/entreprise/planning/{x}/vu`, `/entreprise/presence`, `/entreprise/radar`, `/entreprise/rejoindre`, `/entreprise/remunerations/{x}`, `/entreprise/source`, `/entreprise/source/analyser`, `/entreprise/source/fichiers`, `/entreprise/source/synchroniser`, `/entreprise/suivi-temps`, `/entreprise/suivi-temps/{x}`, `/entreprise/temps`, `/entreprise/temps/decompte`, `/entreprise/temps/decompte/envoyer`, `/entreprise/temps/{x}`, `/entreprise/types-pieces`, `/entreprise/types-pieces/{x}`, `/entreprise/types-pieces/{x}/demander`, `/entreprise/versements`, `/espace/aujourdhui`, `/espace/chrono`, `/espace/chrono/arreter`, `/espace/chrono/demarrer`, `/espace/parametres`, `/modeles`, `/modeles/{x}/installer`, `/pages`, `/pages/{x}`, `/public/entreprise/invitation/${encodeURIComponent`, `/sources`, `/sources/connect`, `/sources/{x}`, `/sources/{x}/commentaires`, `/sources/{x}/rows`, `/sources/{x}/rows/{x}`, `/sources/{x}/rows/{x}/commentaires`, `/sources/{x}/sync`

**Plan d'action** (5) : `/copilote/plan-action/actions`, `/copilote/plan-action/actions/{x}`, `/copilote/plan-action/processus/{x}/basculer`, `/copilote/plan-action/vue`, `/copilote/plan-action/{x}/fait`

**Idées** (13) : `/equipe/espace`, `/equipe/idees`, `/equipe/idees/{x}/commentaires`, `/equipe/idees/{x}/prendre`, `/idees`, `/idees${statut`, `/idees/suggestions`, `/idees/{x}`, `/idees/{x}/analyser`, `/idees/{x}/partager`, `/idees/{x}/transformer`, `/objectifs`, `/plan-action/trello`

**Sources** (3) : `/objectifs`, `/sources/analyser`, `/sources/valider`

**Processus** (1) : `/processus`

**Agents** (16) : `/agent-business`, `/agents-perso`, `/agents-perso/capacites`, `/agents-perso/defaut`, `/agents-perso/modeles`, `/agents-perso/{x}`, `/agents-perso/{x}/brancher`, `/agents-perso/{x}/chat`, `/agents-perso/{x}/historique`, `/agents-perso/{x}/missions`, `/canaux`, `/canaux/telegram/lien`, `/canaux/{x}`, `/missions/{x}`, `/missions/{x}/arreter`, `/missions/{x}/valider`

**Chatbot B2B** (6) : `/agent-business`, `/agent-business/{x}`, `/agent-business/{x}/publication`, `/agent-business/{x}/tester`, `/agents-perso`, `/ia/statut`

## Permissions (vérifiées par le backend, inchangées)

| Niveau | Règle |
|---|---|
| Route | toutes `connecte` sauf `/marque`, `/connexion/*` et l'invitation publique (`/public/entreprise/invitation/…`) |
| Ton entreprise | droits du membre dans l'organisation (`/entreprise/moi` → `droits`, rôle propriétaire / manager / membre / prestataire / partenaire), contrôlés dans chaque route `entreprise_ext` |
| Création de l'espace | offre Équipe ou Entreprise (`_peut_creer`), ou rôle admin / vendeur |
| Espace Pro | en-tête `x-zayado-espace: pro` + appartenance à une organisation + module ouvert par le titulaire (`espace_pro_ext.espace_pour_requete`) ; préfixes : actions → `/api/taches`, `/api/objectifs`, `/api/idees`, `/api/processus`, `/api/sources` ; agents → `/api/agents-perso`, `/api/agent-business` |
| Accès payant | IA : offre active du titulaire en espace Pro (paywall serveur) ; pages : `AccesGate` (offre, salarié, invitation, modules Pro) |

## Constats sur l'existant (non modifiés)

- **Plan d'action en espace Pro** : la page appelle `/api/copilote/plan-action/*`, hors des préfixes du module « actions » ; le backend y
  répond donc avec le plan **personnel** du membre, dans Zayado Standard & Pro comme dans Zayado Entreprise.
- **Idées en espace Pro sur app.zayado.net** : `/app/ideas` renvoie vers le Vision Board (Élan), page hors des modules Pro ;
  la garde d'accès renvoie alors vers le plan. Dans Zayado Entreprise, les idées de l'organisation ont leur propre page.
- **`/plan-action` en espace Pro sur app.zayado.net** : n'est pas dans la liste des pages Pro (`/app/actions` y renvoie) ;
  la garde d'accès et la redirection peuvent se renvoyer l'une à l'autre. Zayado Entreprise sert le plan directement sur `/app/actions`.

Ces points relèvent du backend ou de Zayado Standard & Pro : signalés, à traiter séparément sur décision.
