# Import des contenus Shopify dans le CMS de la Marketplace

Généré par `bases_de_donnees/outils/import_contenus_shopify.py` à partir de l'export Shopify du 5 décembre 2026 (dossier `templete/…/contenue`, hors dépôt). Données pour la production : `bases_de_donnees/schemas/migrations_manuelles/2026-12-07_marketplace_cms_contenus_shopify.sql`.

## Synthèse

- Pages Shopify détectées : **76** (71 publiées, 5 non publiées).
- Pages existantes de la Marketplace complétées : **4** (/contact, /devenir-vendeur, /a-propos, /faq).
- Pages Shopify « espace client » redirigées vers la fonction existante : **4** (/pages/favoris → /account/wishlist, /pages/mon-espace → /espace-client, /pages/mes-commandes → /account/orders, /pages/mon-credit → /espace-client).
- Nouvelles pages créées depuis les pages Shopify : **68**.
- Pages créées depuis des modèles du thème sans page dans l'export : **19** (10 publiées car liées depuis le site, les autres en brouillon).
- Articles détectés : **27** — intégrés : **27** (21 publiés, 6 en brouillon comme dans Shopify).
- Catégories du blog (rubriques du Journal) : **6**.
- Images utilisées par les pages et articles, intégrées dans la vitrine : **33** (`frontend/zayado-marketplace/public/static/img/zayado/contenus`). Images absentes de l'export : **20**.

## Pages

| Adresse Shopify | Titre | Publiée | Cas | Adresse Marketplace | Modèle du thème | Caractères |
|---|---|---|---|---|---|---|
| /pages/contact | Contact | oui | existante | /contact | z9-contact | 1282 |
| /pages/liens | Liens | oui | nouvelle | /liens | zayado-liens | 714 |
| /pages/mentions-legales | Mentions légales | oui | nouvelle | /mentions-legales | z9-mentions-legales | 1705 |
| /pages/favoris | Mes favoris | oui | fonctionnelle | /account/wishlist | — | — |
| /pages/reprendre-une-entreprise | Reprendre une entreprise : par où commencer ? | oui | nouvelle | /reprendre-une-entreprise | pilier-reprise | 3344 |
| /pages/transmettre-son-entreprise | Transmettre son entreprise à un repreneur qui la dirigera | oui | nouvelle | /transmettre-son-entreprise | pilier-transmettre | 2061 |
| /pages/testez-votre-projet | Faire mon diagnostic | oui | nouvelle | /testez-votre-projet | tunnel-z9-diagnostic | 311 |
| /pages/racheter-l-entreprise-de-son-patron | Racheter l’entreprise de son patron : le mode d’emploi | oui | nouvelle | /racheter-l-entreprise-de-son-patron | pilier-patron | 2012 |
| /pages/vendre-sur-zayado | Vendre sur Zayado : rejoignez la marketplace des entrepreneurs | oui | existante | /devenir-vendeur | z8-vendre | 2898 |
| /pages/box-entreprise-devis | Box pour CSE et entreprises : devis | oui | nouvelle | /box-entreprise-devis | zy5-equipe | 781 |
| /pages/conditions-vendeurs | Conditions vendeurs et partenaires | oui | nouvelle | /conditions-vendeurs | z9-conditions-vendeurs | 1995 |
| /pages/atelier-reprise | Atelier gratuit : financer et réussir une reprise | oui | nouvelle | /atelier-reprise | zy5-atelier | 910 |
| /pages/rendez-vous-confirme | Votre échange est réservé | oui | nouvelle | /rendez-vous-confirme | tunnel-confirmation | 1827 |
| /pages/bienvenue-visionact | Bienvenue dans VisionAct | oui | nouvelle | /bienvenue-visionact | tunnel-visionact-bienvenue | 894 |
| /pages/livraison-retours | Livraison et retours | oui | nouvelle | /livraison-retours | z6-livraison-retours | 1713 |
| /pages/a-propos | Zayado : la maison des entrepreneurs apaisés | oui | existante | /a-propos | z6-a-propos | 2975 |
| /pages/les-saisons | Les Saisons : 3 box par an | oui | nouvelle | /les-saisons | z6-les-saisons | 1236 |
| /pages/pass-equipe | Pass Zayado Équipe | oui | nouvelle | /pass-equipe | z6-pass-equipe | 929 |
| /pages/thesustain | TheSustain × Zayado : entreprendre avec sa foi | oui | nouvelle | /thesustain | z6-thesustain | 2292 |
| /pages/presta-partenaires-thesustain | Devenir presta-partenaire TheSustain | oui | nouvelle | /presta-partenaires-thesustain | z6-presta-partenaires-thesustain | 937 |
| /pages/diagnostic-resultat | Votre diagnostic | oui | nouvelle | /diagnostic-resultat | tunnel-z9-resultat-b | 2293 |
| /pages/analyse-et-recherche | Analyse et recherche : 250 €, déduits de votre facture | oui | nouvelle | /analyse-et-recherche | z6-analyse-et-recherche | 1402 |
| /pages/depot-confirme | Votre dépôt est confirmé | oui | nouvelle | /depot-confirme | z6-depot-confirme | 724 |
| /pages/reprendre-avec-peu-d-apport | Reprendre avec peu d’apport : est-ce possible ? | oui | nouvelle | /reprendre-avec-peu-d-apport | z6-reprendre-avec-peu-d-apport | 1726 |
| /pages/financer-une-reprise | Financer une reprise : les trois sources | oui | nouvelle | /financer-une-reprise | z6-financer-une-reprise | 1475 |
| /pages/creer-ou-reprendre | Créer ou reprendre une entreprise : comment choisir ? | oui | nouvelle | /creer-ou-reprendre | z6-creer-ou-reprendre | 1252 |
| /pages/trouver-une-entreprise-a-reprendre | Trouver une entreprise à reprendre | oui | nouvelle | /trouver-une-entreprise-a-reprendre | z6-trouver-une-entreprise-a-reprendre | 1273 |
| /pages/reprises-accompagnees | Reprises accompagnées : des cas concrets | oui | nouvelle | /reprises-accompagnees | z6-reprises-accompagnees | 789 |
| /pages/faq-reprise | Reprise d’entreprise : vos questions | oui | nouvelle | /faq-reprise | z6-faq-reprise | 1961 |
| /pages/repreneurs-accompagnes | Qui sont les repreneurs que nous présentons ? | oui | nouvelle | /repreneurs-accompagnes | z6-repreneurs-accompagnes | 1142 |
| /pages/reprise-video | Pourquoi tant de reprises épuisent, et comment entreprendre autrement | oui | nouvelle | /reprise-video | tunnel-z9-reprise-video | 2805 |
| /pages/reprise-video-regarder | Regardez la vidéo avant de réserver | oui | nouvelle | /reprise-video-regarder | tunnel-video-regarder | 750 |
| /pages/conditions-aide-au-financement | Conditions de l'aide au financement | oui | nouvelle | /conditions-aide-au-financement | z9-conditions-aide-au-financement | 1068 |
| /pages/accompagnement-confirme | Votre accompagnement commence | oui | nouvelle | /accompagnement-confirme | tunnel-z9-accompagnement-confirme | 1371 |
| /pages/merci-7-verifications | Votre guide arrive par e-mail | oui | nouvelle | /merci-7-verifications | tunnel-z9-merci-7-verifications | 929 |
| /pages/mon-plan-zayado | Votre plan Zayado | oui | nouvelle | /mon-plan-zayado | tunnel-z9-mon-plan | 5469 |
| /pages/reserver-echange | Réserver votre échange de 20 minutes | oui | nouvelle | /reserver-echange | tunnel-z9-reserver-echange | 541 |
| /pages/conditions-services | Conditions des services | oui | nouvelle | /conditions-services | z9-conditions-services | 2785 |
| /pages/cgu-marketplace | Conditions d'utilisation de la marketplace | oui | nouvelle | /cgu-marketplace | z9-cgu-marketplace | 1567 |
| /pages/comment-fonctionne-zayado | Comment fonctionne la marketplace | oui | nouvelle | /comment-fonctionne-zayado | z9-comment-fonctionne-zayado | 2747 |
| /pages/cookies | Cookies | oui | nouvelle | /cookies | z9-cookies | 1162 |
| /pages/faq | Questions fréquentes | oui | existante | /faq | z9-faq | 2252 |
| /pages/formulaire-retractation | Formulaire de rétractation | oui | nouvelle | /formulaire-retractation | z9-formulaire-retractation | 1287 |
| /pages/resilier | Résilier un abonnement | oui | nouvelle | /resilier | z9-resilier | 569 |
| /pages/signaler-un-contenu | Signaler un contenu | oui | nouvelle | /signaler-un-contenu | z9-signaler-un-contenu | 602 |
| /pages/suivre-ma-commande | Suivre ma commande | oui | nouvelle | /suivre-ma-commande | z9-suivre-ma-commande | 487 |
| /pages/boutique-en-preparation | La boutique des attentions est en préparation | oui | nouvelle | /boutique-en-preparation | boutique-en-preparation | 669 |
| /pages/diagnostic-equilibre | Diagnostic d'équilibre | oui | nouvelle | /diagnostic-equilibre | z8-diagnostic-equilibre | 1048 |
| /pages/esat-les-ateliers-de-jemmapes | ESAT Les Ateliers de Jemmapes | oui | nouvelle | /esat-les-ateliers-de-jemmapes | z8-vendeur | 914 |
| /pages/mon-espace | Mon espace | oui | fonctionnelle | /espace-client | — | — |
| /pages/mes-commandes | Mes commandes | oui | fonctionnelle | /account/orders | — | — |
| /pages/mon-credit | Mon crédit Zayado | oui | fonctionnelle | /espace-client | — | — |
| /pages/un-complement | Un complément pour votre commande | oui | nouvelle | /un-complement | z8-complement | 784 |
| /pages/une-version-plus-simple | Une version plus simple | oui | nouvelle | /une-version-plus-simple | z8-version-simple | 377 |
| /pages/besoin-d-aide | Besoin d'aide maintenant ? | oui | nouvelle | /besoin-d-aide | aide | 1437 |
| /pages/fidelite | Crédits Zayado | oui | nouvelle | /fidelite | fidelite | 1045 |
| /pages/accessibilite | Accessibilité du site | oui | nouvelle | /accessibilite | — | 375 |
| /pages/atelier-merci | Merci : votre inscription à l'atelier est confirmée | oui | nouvelle | /atelier-merci | — | 248 |
| /pages/atelier-replay | Revoir l'atelier : financer et réussir une reprise | oui | nouvelle | /atelier-replay | — | 234 |
| /pages/brochure-partenaires | Brochure partenaires | oui | nouvelle | /brochure-partenaires | — | 325 |
| /pages/clarte-financiere | Clarté financière pour dirigeants en poste | oui | nouvelle | /clarte-financiere | — | 330 |
| /pages/conditions-carte-cadeau-et-pass | Conditions de la carte cadeau et du Pass Équipe | oui | nouvelle | /conditions-carte-cadeau-et-pass | — | 342 |
| /pages/liste-attente-box | Être prévenu de l'ouverture des box | oui | nouvelle | /liste-attente-box | — | 279 |
| /pages/merci-accompagnement | Merci : votre demande d'accompagnement est bien reçue | oui | nouvelle | /merci-accompagnement | — | 183 |
| /pages/merci-accompagnement-suite | Les prochaines étapes de votre accompagnement | oui | nouvelle | /merci-accompagnement-suite | — | 227 |
| /pages/merci-methode-cedants | Votre méthode pour trouver des cédants arrive par e-mail | oui | nouvelle | /merci-methode-cedants | — | 266 |
| /pages/parcours-repreneur | Parcours repreneur en groupe | oui | nouvelle | /parcours-repreneur | — | 274 |
| /pages/partenaires-prescripteurs | Partenaires prescripteurs | oui | nouvelle | /partenaires-prescripteurs | — | 315 |
| /pages/resultat-transmission | Votre diagnostic de transmission | oui | nouvelle | /resultat-transmission | — | 320 |
| /pages/ceder-son-entreprise | Transmettre son entreprise : diagnostic gratuit pour le cédant | oui | nouvelle | /ceder-son-entreprise | cedant | 3327 |
| /pages/notre-impact | Notre impact | non | nouvelle | /notre-impact | impact | 4785 |
| /pages/pub-cedant | Pub · Céder son entreprise | non | nouvelle | /pub-cedant | tunnel-pub-cedant | 460 |
| /pages/pub-repreneur | Pub · Reprendre une entreprise | non | nouvelle | /pub-repreneur | tunnel-pub-repreneur | 417 |
| /pages/pub-creer-ou-reprendre | Pub · Créer ou reprendre | non | nouvelle | /pub-creer-ou-reprendre | tunnel-pub-indecis | 401 |
| /pages/pub-createur | Pub · Créer son entreprise | non | nouvelle | /pub-createur | tunnel-pub-createur | 466 |
| /pages/tester-mon-projet | Tester mon projet | oui | nouvelle | /tester-mon-projet | z6-tester-mon-projet | 664 |

## Pages créées depuis des modèles du thème sans page dans l'export

Ces modèles portent des textes réels et leurs adresses sont citées par des liens du site ; l'export des pages ne les contient pas (pages supprimées ou remplacées dans Shopify). À relire.

| Modèle | Adresse Marketplace | Titre donné | Statut | Caractères |
|---|---|---|---|---|
| pilier-visionact | /visionact | VisionAct, le copilote des dirigeants | publie | 1429 |
| z6-100-premiers-jours | /100-premiers-jours | Les 100 premiers jours d'un repreneur | brouillon | 645 |
| z6-cercle-des-dirigeants | /cercle-des-dirigeants | Le Cercle des dirigeants | brouillon | 645 |
| z6-conditions-depot-250 | /conditions-depot-250 | Conditions du dépôt de 250 € | brouillon | 515 |
| z6-creer | /creer | Créer son entreprise sans s'épuiser | publie | 988 |
| z6-deleguer | /deleguer | Déléguer : par quoi commencer | brouillon | 3708 |
| z6-diagnostic-cedant | /diagnostic-cedant | Diagnostic gratuit pour transmettre votre entreprise | publie | 1473 |
| z6-diagnostic-contrats-fournisseurs | /diagnostic-contrats-fournisseurs | Diagnostic des contrats et fournisseurs | brouillon | 628 |
| z6-mon-equipe | /mon-equipe | Prendre soin de son équipe | publie | 683 |
| z6-par-ou-commencer | /par-ou-commencer | Par où commencer ? | brouillon | 1114 |
| z6-prestataires-verifies | /prestataires-verifies | Prestataires vérifiés pour votre entreprise | brouillon | 742 |
| z6-recuperer | /recuperer | Récupérer avant de s'épuiser | brouillon | 702 |
| z6-tarifs-visionact | /tarifs-visionact | Tarifs VisionAct | publie | 1571 |
| z9-accompagnement-reprise | /accompagnement-reprise | Accompagnement jusqu'à la signature | publie | 3548 |
| z9-aide-au-financement | /aide-au-financement | Aide au financement | publie | 4843 |
| z9-avis-express-annonce | /avis-express-annonce | Avis express sur une annonce de reprise | publie | 2099 |
| z9-bilan-repreneur | /bilan-repreneur | Bilan repreneur | brouillon | 4536 |
| z9-evaluation-reprise | /evaluation-reprise | Évaluation de reprise d'entreprise | publie | 3145 |
| zy5-optimiser | /optimiser-son-entreprise | Reprendre le contrôle de son entreprise | publie | 1150 |

Modèles du thème non repris (doublons ou outils interactifs sans texte) : `tester-mon-projet`, `tunnel-cedant`, `z8-libre`, `z8-mes-commandes`, `z8-mon-credit`, `z8-mon-espace`, `z9-cedant`, `z9-notes-de-la-maison`, `zayado-favoris`.

## Articles

| Adresse Shopify | Titre | Publié | Catégories | Image | Caractères |
|---|---|---|---|---|---|
| /blogs/journal/acheter-0-euro-apport | Reprendre une entreprise avec peu d'apport : est-ce possible ? | oui | Reprendre une entreprise, Trésorerie | CDN Shopify (absente de l'export) | 1324 |
| /blogs/journal/acheter-ou-creer | Acheter ou créer : le calcul que personne ne fait | oui | Reprendre une entreprise, Trésorerie | CDN Shopify (absente de l'export) | 810 |
| /blogs/journal/vendre-a-0-euro | Lancer, vendre, transmettre : l’entreprise à 0 euro, mythe ou méthode ? | non | Reprendre une entreprise, Clients | aucune | 725 |
| /blogs/journal/note-equilibre | La note de la maison : l’équilibre n’est pas une récompense | oui | Énergie, Notes de la maison | CDN Shopify (absente de l'export) | 492 |
| /blogs/journal/relancer-facture-impayee-3-relances | Relancer une facture impayée sans abîmer la relation client : 3 relances datées | oui | Trésorerie | CDN Shopify (absente de l'export) | 5129 |
| /blogs/journal/tva-tresorerie-sous-compte | Séparer la TVA de sa trésorerie : la méthode du sous-compte | oui | Trésorerie | CDN Shopify (absente de l'export) | 4774 |
| /blogs/journal/prevision-tresorerie-tpe-90-jours | Prévoir sa trésorerie sur 90 jours avec une simple feuille | oui | Trésorerie | locale | 4758 |
| /blogs/journal/trouver-clients-independant-entreprises-qui-bougent | Trouver ses 10 premiers clients locaux sans publicité : repérez les entreprises qui bougent | oui | Clients | CDN Shopify (absente de l'export) | 4588 |
| /blogs/journal/relancer-un-devis-sans-insister | Relancer un devis sans paraître insistant : 3 messages types, datés | oui | Clients | CDN Shopify (absente de l'export) | 4270 |
| /blogs/journal/obtenir-recommandations-clients | Demander une recommandation à un client satisfait : le bon moment, la bonne phrase | oui | Clients | CDN Shopify (absente de l'export) | 4876 |
| /blogs/journal/augmenter-ses-prix-freelance | Augmenter ses prix en freelance sans perdre ses clients | oui | Clients | CDN Shopify (absente de l'export) | 4734 |
| /blogs/journal/burn-out-entrepreneur-signes | Prévenir l'épuisement quand on entreprend : 5 signaux à ne pas ignorer | oui | Énergie | CDN Shopify (absente de l'export) | 4574 |
| /blogs/journal/rituel-fin-de-journee-deconnecter | Le rituel de fin de journée qui protège vos soirées | oui | Énergie | CDN Shopify (absente de l'export) | 4706 |
| /blogs/journal/mieux-dormir-stress-travail | Dormir mieux quand on a la tête pleine de son entreprise | oui | Énergie | CDN Shopify (absente de l'export) | 4672 |
| /blogs/journal/vacances-independant-partir-serein | Vacances d'indépendant : partir l'esprit tranquille quand on est seul·e | oui | Énergie | CDN Shopify (absente de l'export) | 5014 |
| /blogs/journal/fatigue-visuelle-ecran-reglages-gratuits | Travailler sur écran sans fatiguer ses yeux : les gestes simples et gratuits | oui | Énergie | CDN Shopify (absente de l'export) | 5228 |
| /blogs/journal/priorites-entrepreneur-tache-unique | Choisir une seule priorité par jour (et s'y tenir) | oui | Organisation | CDN Shopify (absente de l'export) | 4636 |
| /blogs/journal/deleguer-taches-tpe-trois-premieres | Les 3 tâches à déléguer en premier quand on est débordé·e | oui | Organisation | CDN Shopify (absente de l'export) | 4892 |
| /blogs/journal/organiser-sa-semaine-en-blocs | Organiser sa semaine en blocs : la méthode simple pour entrepreneurs débordés | oui | Organisation | CDN Shopify (absente de l'export) | 4577 |
| /blogs/journal/revue-hebdomadaire-5-minutes | La revue hebdomadaire de 5 minutes pour reprendre la main | oui | Organisation | CDN Shopify (absente de l'export) | 4667 |
| /blogs/journal/organiser-ses-mails-3-dossiers | Organiser ses mails : la boîte à 3 dossiers qui apaise vraiment | oui | Organisation | CDN Shopify (absente de l'export) | 5280 |
| /blogs/journal/rediger-offre-commerciale-claire | Rédiger une offre commerciale que vos clients comprennent en 10 secondes | oui | Clients | CDN Shopify (absente de l'export) | 4853 |
| /blogs/journal/temoignage-tesr-77cdf0 | Hhbkkknn bjjjb jkknnnn jjbvv jevhjj | non | — | aucune | 35 |
| /blogs/journal/livres-qui-ont-inspire-zayado | Les livres qui ont inspiré Zayado et VisionAct | non | Organisation, Notes de la maison | locale | 3110 |
| /blogs/journal/chatgpt-claude-visionact-ia-entrepreneur | ChatGPT, Claude ou VisionAct : quel outil d'IA pour piloter son entreprise ? | non | Organisation, Notes de la maison | locale | 2266 |
| /blogs/journal/creer-une-appli-avec-emergent | Créer une appli sans équipe tech : ce que nous a appris Emergent | non | Organisation, Notes de la maison | locale | 2375 |
| /blogs/journal/gta-vi-sort-aujourdhui-lempire-ne-dun-rachat-et-ce-quil-apprend-aux-repreneurs | GTA VI sort aujourd'hui : l'empire né d'un rachat, et ce qu'il apprend aux repreneurs | non | Reprendre une entreprise | aucune | 2609 |

## Images

| Fichier dans la vitrine | Utilisée par |
|---|---|
| /static/img/zayado/contenus/dirigeante-sereine-au-bureau.png | page:accompagnement-reprise, page:aide-au-financement, page:avis-express-annonce, page:bilan-repreneur, page:evaluation-reprise |
| /static/img/zayado/contenus/logo-zayado-large-blanc-10-2026.png | page:liens |
| /static/img/zayado/contenus/mr-lecture.jpg | article:livres-qui-ont-inspire-zayado |
| /static/img/zayado/contenus/photo-1450101499163-c8848c66ca85.jpg | page:aide-au-financement, page:evaluation-reprise, page:mon-plan-zayado |
| /static/img/zayado/contenus/photo-1454165804606-c3d57bc86b40.jpg | page:financer-une-reprise, page:mon-plan-zayado, page:reprendre-avec-peu-d-apport |
| /static/img/zayado/contenus/photo-1457139621581-298d1801c832.jpg | page:thesustain |
| /static/img/zayado/contenus/photo-1460925895917-afdab827c52f.jpg | page:a-propos, page:mon-plan-zayado |
| /static/img/zayado/contenus/photo-1503551723145-6c040742065b-v2.jpg | article:creer-une-appli-avec-emergent, page:tester-mon-projet |
| /static/img/zayado/contenus/photo-1505778276668-26b3ff7af103.jpg | page:bilan-repreneur, page:mon-plan-zayado, page:par-ou-commencer |
| /static/img/zayado/contenus/photo-1507525428034-b723cf961d3e.jpg | page:les-saisons |
| /static/img/zayado/contenus/photo-1512909006721-3d6018887383.jpg | page:mon-plan-zayado, page:pass-equipe |
| /static/img/zayado/contenus/photo-1513201099705-a9746e1e201f.jpg | page:mon-plan-zayado |
| /static/img/zayado/contenus/photo-1516676839530-135a545cce02.jpg | page:a-propos, page:recuperer |
| /static/img/zayado/contenus/photo-1517048676732-d65bc937f952.jpg | page:a-propos, page:cercle-des-dirigeants, page:contact, page:mon-plan-zayado |
| /static/img/zayado/contenus/photo-1524178232363-1fb2b075b655.jpg | page:atelier-reprise |
| /static/img/zayado/contenus/photo-1531058240690-006c446962d8.jpg | page:trouver-une-entreprise-a-reprendre |
| /static/img/zayado/contenus/photo-1551288049-bebda4e38f71.jpg | article:chatgpt-claude-visionact-ia-entrepreneur, page:a-propos, page:mon-plan-zayado, page:optimiser-son-entreprise, page:tarifs-visionact |
| /static/img/zayado/contenus/photo-1553877522-43269d4ea984.jpg | page:a-propos |
| /static/img/zayado/contenus/photo-1554224155-cfa08c2a758f.jpg | page:avis-express-annonce |
| /static/img/zayado/contenus/photo-1556740758-90de374c12ad.jpg | page:ceder-son-entreprise, page:diagnostic-cedant |
| /static/img/zayado/contenus/photo-1557804506-669a67965ba0.jpg | page:accompagnement-confirme, page:creer, page:creer-ou-reprendre |
| /static/img/zayado/contenus/photo-1572021335469-31706a17aaef.jpg | page:deleguer |
| /static/img/zayado/contenus/photo-1580674285054-bed31e145f59.jpg | page:a-propos, page:livraison-retours |
| /static/img/zayado/contenus/photo-1588196749597-9ff075ee6b5b.jpg | page:a-propos |
| /static/img/zayado/contenus/photo-1599081594408-61c369d27808.jpg | page:faq-reprise |
| /static/img/zayado/contenus/photo-1600880292203-757bb62b4baf.jpg | page:contact, page:esat-les-ateliers-de-jemmapes, page:vendre-sur-zayado |
| /static/img/zayado/contenus/photo-1603201667141-5a2d4c673378.jpg | page:mon-equipe |
| /static/img/zayado/contenus/photo-1608755727748-dfa2e44f255b.jpg | page:a-propos, page:box-entreprise-devis, page:contact, page:mon-plan-zayado |
| /static/img/zayado/contenus/photo-1628348068343-c6a848d2b6dd.jpg | page:analyse-et-recherche |
| /static/img/zayado/contenus/photo-1660796334938-cf0b03be7e6d.jpg | page:presta-partenaires-thesustain, page:prestataires-verifies |
| /static/img/zayado/contenus/photo-1672380135241-c024f7fbfa13.jpg | page:a-propos, page:accompagnement-reprise, page:contact, page:mon-plan-zayado, page:repreneurs-accompagnes, page:reprise-video, page:reprises-accompagnees |
| /static/img/zayado/contenus/photo-1709880945165-d2208c6ad2ec.jpg | article:prevision-tresorerie-tpe-90-jours, page:conditions-depot-250, page:depot-confirme, page:diagnostic-contrats-fournisseurs |
| /static/img/zayado/contenus/zayado-bureau-matin.png | page:a-propos |

### Images absentes de l'export

| Adresse d'origine | Utilisée par |
|---|---|
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1513470270416-d3ff6f16b22f.jpg | article:obtenir-recommandations-clients |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1554224154-22dec7ec8818.jpg | article:tva-tresorerie-sous-compte |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1554224155-6726b3ff858f.jpg | article:relancer-facture-impayee-3-relances |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1554224155-6726b3ff858f_eea4ce41-6f49-4f9b-a401-ee61e2f1bce0.jpg | article:acheter-ou-creer |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1558478551-1a378f63328e.jpg | article:deleguer-taches-tpe-trois-premieres |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1565728744382-61accd4aa148.jpg | article:augmenter-ses-prix-freelance |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1581668181500-08c6a6e006f7.jpg | article:organiser-ses-mails-3-dossiers |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1585435465945-bef5a93f8849.jpg | article:organiser-sa-semaine-en-blocs |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1604881988758-f76ad2f7aac1.jpg | article:trouver-clients-independant-entreprises-qui-bougent |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1604881988758-f76ad2f7aac1_ba88be81-90b2-4e5c-8d64-b91fefded84e.jpg | article:rediger-offre-commerciale-claire |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1625407524139-e4a4dbdf871d.jpg | article:rituel-fin-de-journee-deconnecter |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1632124708137-789cf2dd4ac2.jpg | article:mieux-dormir-stress-travail |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1683921045416-3c511862e8de.jpg | article:revue-hebdomadaire-5-minutes |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1683921045461-b8dc5ad37740.jpg | article:priorites-entrepreneur-tache-unique |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1707902665498-a202981fb5ac.jpg | article:acheter-0-euro-apport |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1714974528737-3e6c7e4d11af.jpg | article:relancer-un-devis-sans-insister |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1719822548190-9643b474d2e2.jpg | article:vacances-independant-partir-serein |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1757857637570-e41cabb74c06.jpg | article:burn-out-entrepreneur-signes |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1757857637570-e41cabb74c06_acc5467a-afbf-4b6f-841b-6367a8df8dae.jpg | article:note-equilibre |
| https://cdn.shopify.com/s/files/1/1088/6001/4933/articles/photo-1762160687270-1602d25749b6.jpg | article:fatigue-visuelle-ecran-reglages-gratuits |

## Adresses

- Pages : `/pages/{adresse}` (Shopify) → `/{adresse}` (Marketplace, à la racine), même adresse sauf : `/pages/vendre-sur-zayado` → `/devenir-vendeur`, `/pages/vision-act` → `/visionact`, `/pages/diagnostic` → `/testez-votre-projet`, `/pages/notes-de-la-maison` → `/blog?categorie=notes-de-la-maison`.
- Articles : `/blogs/journal/{adresse}` → `/{adresse}` (à la racine) ; `/blogs/journal` → `/blog` ; `/blogs/journal/tagged/{tag}` → `/blog?tag={tag}`.
- Les anciennes adresses Shopify sont redirigées (308) par la vitrine : `frontend/zayado-marketplace/src/zayado/cms/redirections-shopify.json`, lu par `next.config.js`.
- Liens vers les produits, collections et panier Shopify laissés vers https://zayado.net (non importés dans la Marketplace) : 24 adresses : `/cart/add`, `/collections/accompagnement`, `/collections/box-cadeaux`, `/collections/deleguer`, `/collections/mon-equipe`, `/collections/outils-ia`, `/collections/produits`, `/collections/rachat-reprise`, `/collections/recuperer`, `/collections/toutes-nos-offres`, `/products/accompagnement-reprise`, `/products/box-bienvenue`, `/products/box-bonne-route`, `/products/box-entrepreneur-apaise`, `/products/box-equipe`, `/products/box-jour-1-repreneur`, `/products/box-premier-pas`, `/products/box-sabbat`, `/products/box-souffler`, `/products/carte-cadeau`, `/products/copilote-reveur`, `/products/copilote-solo`, `/products/evaluation-reprise`, `/products/le-socle`.
- Liens e-mail, téléphone et ancres de formulaire convertis en texte (le CMS n'accepte que http(s) et /chemin) : `#candidature`, `#cercle`, `#demande-echange`, `#devis`, `#diagnostic`, `#etapes`, `#formulaire`, `#guide`, `#inscription`, `#rendez-vous`, `#tarifs`, `#test-projet`, `#z9-plan-mail`, `mailto:contact@thesustain.net`, `mailto:contact@zayado.net`, `mailto:partenariat@zayado.net`, `mailto:presta-partenaire@thesustain.net`, `tel:+33183643999`.
- Liens internes vérifiés : tous mènent à une page ou un article importé, ou à une route existante.

## Limites connues

- Shopify n'exporte pas les champs SEO (meta title / description) des pages et articles : le titre SEO reprend le titre, la description reprend le résumé de l'article ou le début du texte de la page (160 caractères).
- Les formulaires, quiz et outils interactifs du thème (diagnostics, prise de rendez-vous, formulaires de contact, de rétractation et de signalement) ne sont pas des textes : seuls leurs textes sont repris. Les libellés des champs ne sont pas affichés.
- Le CMS affiche un texte balisé simple : la mise en page des sections Shopify (colonnes, cartes, fonds) n'est pas reproduite, la vitrine garde son propre design.

## À faire à la main

- Importer `2026-12-07_marketplace_cms_contenus_shopify.sql` sur Hostinger, après `2026-12-07_marketplace_cms.sql`, puis déployer la vitrine (les images et les redirections partent avec son build).
- Relire les pages juridiques reprises telles quelles (mentions légales, CGU marketplace, conditions vendeurs, services, cookies, livraison et retours) : elles décrivent la boutique Shopify (hébergement Shopify, paiement Shopify, adresses zayado.net). Le pied de page de la vitrine garde ses liens vers les textes juridiques de l'App.
- Relire les pages créées depuis des modèles sans page (tableau ci-dessus) et publier celles en brouillon si elles doivent être en ligne.
- 20 images de couverture d'articles ne sont pas dans l'export : elles pointent vers le CDN Shopify et disparaîtront si la boutique Shopify ferme.
- Les liens vers les produits et collections Shopify restent vers zayado.net tant que ces offres ne sont pas vendues dans la Marketplace.

