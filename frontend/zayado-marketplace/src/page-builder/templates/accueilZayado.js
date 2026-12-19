/**
 * Accueil de la vitrine Zayado (2026-12-19) : document du Page Builder par défaut de « / » (clé vitrine:zayado).
 *
 *   • Sans mise en page publiée, la vitrine affiche ce document tel quel.
 *   • Dans le Page Builder, la page « Accueil Zayado » s'ouvre sur ce même contenu : chaque texte, image, lien,
 *     carte et étape se modifie sans code, puis se publie (la version publiée remplace alors celle-ci).
 *   • Il est aussi proposé comme modèle « Zayado — Accueil écosystème » dans la bibliothèque.
 *
 * Contenus repris et adaptés de l'univers Shopify zayado.net (thème v1 du 03/12/2026 et dossier frontend/shopify :
 * page « La maison », sections hero / différence / chemin / engagements, page « Déléguer ») et de l'instruction de
 * repositionnement du 19/12/2026. Règle : rien n'est présenté comme disponible s'il ne l'est pas. Chaque carte porte
 * une étiquette honnête : « Disponible », « Sur demande » ou « Bientôt ».
 *
 * Identifiants FIXES (za-…) : le rendu serveur et le rendu navigateur produisent le même HTML (pas d'écart
 * d'hydratation) et les styles par élément restent stables.
 */

const IMG = '/static/img/zayado/contenus/';

const widget = (id, type, contenu, avance = {}) => ({ id, type, settings: { contenu, style: {}, avance } });
const section = (id, widgets, avance = {}) => ({
    id,
    type: 'section',
    settings: { contenu: {}, style: { largeur_contenu: 'pleine' }, avance: { padding: { d: { haut: 0, bas: 0 } }, ...avance } },
    children: [{ id: `${id}-col`, type: 'colonne', settings: { style: { largeur: { d: 100 } } }, children: widgets }],
});

export function documentAccueilZayado() {
    return {
        schema: 1,
        settings: { classes: 'zz-page' },
        sections: [
            // 1. Bandeau : la marque avant les services
            section('za-s1', [
                widget('za-hero', 'zayado-hero', {
                    surtitre: 'Zayado · La maison des entrepreneurs',
                    titre: 'La maison des entrepreneurs qui avancent en',
                    mot: 'équilibre',
                    texte: 'Vous n’avez pas à tout porter seul. Chez Zayado, nous partageons votre charge grâce à l’intelligence artificielle, à l’expertise humaine et à une équipe capable de prendre le relais.',
                    boutons: [
                        { texte: 'Découvrir nos services', lien: '#services' },
                        { texte: 'Comment Zayado vous accompagne', lien: '#comment' },
                    ],
                    note: 'Créateurs, indépendants, dirigeants, repreneurs : un seul interlocuteur, sans engagement.',
                    image: `${IMG}dirigeante-sereine-au-bureau.png`,
                    image_alt: 'Une dirigeante sereine travaille à son bureau, à la lumière du jour',
                    citation: 'Votre entreprise avance, vous aussi.',
                    fond: 'nuit',
                }),
            ]),
            // 2. Le problème entrepreneurial (chiffres sourcés, repris de la page « Déléguer » du site Shopify)
            section('za-s2', [
                widget('za-constat', 'zayado-chiffres', {
                    surtitre: 'Le constat',
                    titre: 'Entreprendre, c’est souvent tout porter',
                    mot: 'seul',
                    texte: 'Les chiffres, les clients, l’équipe, l’administratif, les décisions… et votre vie à côté. La charge s’accumule, le temps manque, l’énergie s’use.',
                    chiffres: [
                        { valeur: '66 %', texte: 'des dirigeants travaillent plus de 45 heures par semaine.' },
                        { valeur: '18 %', texte: 'dépassent 65 heures par semaine.' },
                        { valeur: '71 %', texte: 'dorment moins de 7 heures ; la surcharge de travail est la première cause citée.' },
                    ],
                    source: 'Baromètre Fondation MMA et Bpifrance Le Lab, juin 2025, 1 515 dirigeants',
                    conclusion: 'Avancer sans s’épuiser n’est pas une question de volonté : c’est une question de soutien.',
                    fond: 'blanc',
                }),
            ]),
            // 3. Les formes de soutien
            section('za-s3', [
                widget('za-soutiens', 'zayado-cartes', {
                    surtitre: 'Nos formes de soutien',
                    titre: 'De quoi avez-vous besoin',
                    mot: 'aujourd’hui ?',
                    texte: 'Zayado réunit plusieurs formes de soutien complémentaires. Vous choisissez celle qui vous aide, au moment où vous en avez besoin.',
                    centre: true,
                    colonnes: 3,
                    cartes: [
                        {
                            question: 'Besoin d’être guidé ?', titre: 'VisionAct, votre copilote IA', etiquette: 'Disponible',
                            texte: 'Une intelligence artificielle qui vous aide à réfléchir, à clarifier vos priorités et à trouver des orientations pertinentes, chaque jour.',
                            image: `${IMG}photo-1460925895917-afdab827c52f.jpg`, lien_texte: 'Découvrir VisionAct', lien: '/visionact',
                        },
                        {
                            question: 'Besoin de conseils ?', titre: 'L’accompagnement humain', etiquette: 'Disponible',
                            texte: 'Des experts indépendants qui vous écoutent, vous conseillent et mettent leurs compétences à votre service, selon vos besoins.',
                            image: `${IMG}photo-1714974528737-3e6c7e4d11af.jpg`, lien_texte: 'Réserver un échange', lien: '/reserver-echange',
                        },
                        {
                            question: 'Besoin de souffler ?', titre: 'La délégation et l’équipe Zayado', etiquette: 'Sur demande',
                            texte: 'Confiez certaines tâches à Zayado pour ne plus tout gérer seul. Dites-nous ce que vous souhaitez confier : nous vous répondons honnêtement sur ce que nous pouvons prendre en charge.',
                            image: `${IMG}photo-1572021335469-31706a17aaef.jpg`, lien_texte: 'Dites-nous ce que vous souhaitez confier', lien: '/reserver-echange',
                        },
                    ],
                    fond: 'ivoire',
                }, { css_id: 'services' }),
            ]),
            // 4. Comment Zayado partage votre charge
            section('za-s4', [
                widget('za-comment', 'zayado-etapes', {
                    surtitre: 'Comment ça marche',
                    titre: 'Comment Zayado partage votre',
                    mot: 'charge',
                    texte: 'Une façon simple de travailler ensemble, à votre rythme.',
                    etapes: [
                        { titre: 'Vous exprimez votre besoin', texte: 'Un échange, un diagnostic ou une simple question : vous nous dites où vous en êtes et ce qui vous pèse.' },
                        { titre: 'Vous choisissez le soutien adapté', texte: 'Être guidé par VisionAct, conseillé par un expert, ou confier une partie du travail.' },
                        { titre: 'Zayado vous accompagne', texte: 'Nous vous accompagnons, ou prenons en charge certaines tâches selon les services disponibles.' },
                        { titre: 'Vous retrouvez du temps', texte: 'Pour faire avancer votre entreprise, et pour préserver votre équilibre personnel.' },
                    ],
                    note: 'Ce parcours illustre notre manière de travailler : ce n’est pas une procédure obligatoire. Vous pouvez commencer par l’étape qui vous convient.',
                    boutons: [{ texte: 'Faire mon diagnostic', lien: '/testez-votre-projet' }, { texte: 'Réserver un échange', lien: '/reserver-echange' }],
                    fond: 'pierre',
                }, { css_id: 'comment' }),
            ]),
            // 5. L'écosystème : tous les piliers
            section('za-s5', [
                widget('za-piliers', 'zayado-cartes', {
                    surtitre: 'L’écosystème Zayado',
                    titre: 'Plusieurs formes de soutien, une seule',
                    mot: 'maison',
                    texte: 'Ni simple marketplace, ni cabinet de conseil, ni simple application : Zayado relie l’intelligence artificielle, l’expertise humaine, la délégation et le repos.',
                    colonnes: 4,
                    cartes: [
                        { titre: 'Intelligence artificielle', etiquette: 'Disponible', texte: 'VisionAct guide vos décisions, vos priorités et votre plan d’action.', image: `${IMG}photo-1551288049-bebda4e38f71.jpg`, lien_texte: 'VisionAct', lien: '/visionact' },
                        { titre: 'Expertise humaine', etiquette: 'Disponible', texte: 'Des experts pour créer, reprendre, transmettre ou y voir clair dans vos chiffres.', image: `${IMG}photo-1600880292203-757bb62b4baf.jpg`, lien_texte: 'Être accompagné', lien: '/reserver-echange' },
                        { titre: 'Délégation', etiquette: 'Sur demande', texte: 'Confier ce qui se répète et vous coûte du temps, pour vous concentrer sur l’essentiel.', image: `${IMG}photo-1503551723145-6c040742065b-v2.jpg`, lien_texte: 'Faire une demande', lien: '/reserver-echange' },
                        { titre: 'Équipe Zayado', etiquette: 'Sur demande', texte: 'Une équipe qui peut prendre le relais sur les tâches acceptées et en assurer le suivi.', image: `${IMG}photo-1557804506-669a67965ba0.jpg`, lien_texte: 'Nous écrire', lien: '/contact' },
                        { titre: 'Repos et équilibre', etiquette: 'Disponible', texte: 'Faire le point sur votre rythme, votre charge et votre énergie, sans promesse de santé.', image: `${IMG}mr-lecture.jpg`, lien_texte: 'Diagnostic d’équilibre', lien: '/diagnostic-equilibre' },
                        { titre: 'Séjours de repos', etiquette: 'Bientôt', texte: 'Des parenthèses pour prendre du recul, souffler et revenir plus clair.', image: `${IMG}photo-1507525428034-b723cf961d3e.jpg`, lien_texte: 'Être prévenu', lien: '#sejours' },
                        { titre: 'Marketplace', etiquette: 'Disponible', texte: 'Des boutiques, des produits et des services sélectionnés pour les entrepreneurs.', image: `${IMG}photo-1512909006721-3d6018887383.jpg`, lien_texte: 'Entrer dans la Marketplace', lien: '/marketplace' },
                        { titre: 'Blog et ressources', etiquette: 'Disponible', texte: 'Conseils, méthodes et repères pour décider plus sereinement.', image: `${IMG}photo-1599081594408-61c369d27808.jpg`, lien_texte: 'Lire le blog', lien: '/blog' },
                    ],
                    fond: 'ivoire',
                }),
            ]),
            // Délégation et équipe : valorisées, présentées comme une demande
            section('za-s6', [
                widget('za-delegation', 'zayado-image-texte', {
                    etiquette: 'Sur demande',
                    surtitre: 'Délégation et équipe Zayado',
                    titre: 'Ne plus tout faire',
                    mot: 'vous-même',
                    texte: 'Relances, administratif, organisation, suivi : une partie de ce qui vous épuise peut être confiée. L’équipe Zayado peut prendre le relais sur les tâches acceptées, organiser leur réalisation et en assurer le suivi.',
                    points: [
                        { titre: 'Vous gardez la main', texte: 'Vous décidez de ce que vous confiez, et de ce que vous gardez.' },
                        { titre: 'Un seul interlocuteur', texte: 'Zayado coordonne : vous n’avez pas à chercher, briefer et relancer chacun.' },
                        { titre: 'Une réponse honnête', texte: 'Chaque demande est étudiée au cas par cas : nous vous disons clairement ce que nous pouvons faire, et ce que nous ne faisons pas.' },
                    ],
                    boutons: [
                        { texte: 'Dites-nous ce que vous souhaitez confier', lien: '/reserver-echange' },
                        { texte: 'Nous écrire', lien: '/contact' },
                    ],
                    note: 'Ces services se construisent progressivement : ils sont proposés sur demande, selon les besoins et nos disponibilités.',
                    image: `${IMG}photo-1557804506-669a67965ba0.jpg`,
                    image_alt: 'Une équipe échange autour d’un tableau dans un espace de travail lumineux',
                    image_position: 'droite',
                    fond: 'blanc',
                }, { css_id: 'delegation' }),
            ]),
            // 6. Repos et séjours : le concept, sans offre ni prix, avec liste d'attente
            section('za-s7', [
                widget('za-sejours', 'zayado-image-texte', {
                    etiquette: 'Bientôt',
                    surtitre: 'Repos et séjours',
                    titre: 'Séjours de repos :',
                    mot: 'bientôt',
                    texte: 'Prendre du recul fait partie du travail de dirigeant. Zayado prépare des séjours pensés pour les entrepreneurs : quelques jours pour souffler, se ressourcer et revenir avec une vision plus claire.',
                    points: [
                        { titre: 'Souffler vraiment', texte: 'Sortir du quotidien, sans culpabiliser, dans un cadre pensé pour décrocher.' },
                        { titre: 'Prendre de la hauteur', texte: 'Faire le point sur votre activité, vos priorités et votre rythme.' },
                        { titre: 'Revenir plus clair', texte: 'Repartir avec de l’énergie et des décisions mûries, pas seulement des souvenirs.' },
                    ],
                    note: 'Aucune offre n’est encore ouverte. En attendant, faites le point sur votre équilibre avec notre diagnostic.',
                    boutons: [{ texte: 'Faire le point sur mon équilibre', lien: '/diagnostic-equilibre' }],
                    image: `${IMG}photo-1507525428034-b723cf961d3e.jpg`,
                    image_alt: 'Une plage au coucher du soleil, calme et lumineuse',
                    image_position: 'gauche',
                    fond: 'pierre',
                }, { css_id: 'sejours' }),
                widget('za-attente', 'zayado-liste-attente', {
                    titre: 'Soyez parmi les premiers informés',
                    texte: 'Laissez votre adresse : nous vous préviendrons dès l’ouverture des premiers séjours. Aucune offre commerciale d’ici là.',
                    liste: 'sejours',
                    bouton_texte: 'Être prévenu',
                    mention: 'J’accepte d’être prévenu par e-mail de l’ouverture des séjours Zayado. Désinscription en un clic.',
                    message_succes: 'C’est noté : vous serez prévenu dès l’ouverture des séjours.',
                    fond: 'clair',
                }, { classes: 'zz-attente-sejours' }),
            ]),
            // 7. Marketplace : un service de l'écosystème
            section('za-s8', [
                widget('za-marketplace', 'zayado-image-texte', {
                    surtitre: 'Marketplace',
                    titre: 'Des offres choisies pour',
                    mot: 's’équiper',
                    texte: 'La Marketplace Zayado réunit des boutiques indépendantes, des produits et des services sélectionnés pour les entrepreneurs et leurs équipes.',
                    points: [
                        { texte: 'Des vendeurs et des boutiques présentés clairement' },
                        { texte: 'Un seul panier, un paiement sécurisé' },
                        { texte: 'Vous êtes vendeur ? Rejoignez la Marketplace' },
                    ],
                    boutons: [
                        { texte: 'Entrer dans la Marketplace', lien: '/marketplace' },
                        { texte: 'Vendre sur Zayado', lien: '/vendor/become-a-vendor' },
                    ],
                    image: `${IMG}photo-1512909006721-3d6018887383.jpg`,
                    image_alt: 'Une personne tend un colis emballé avec soin',
                    image_position: 'droite',
                    fond: 'ivoire',
                }),
            ]),
            section('za-s8b', [
                widget('za-produits', 'produits', { titre: 'Les dernières nouveautés de la Marketplace', source: 'recents', affichage: 'grille', modele: 'standard', nombre: 4, colonnes: { d: 4, t: 2, m: 2 }, lien_tout: '/marketplace' }),
            ], { padding: { d: { haut: 10, bas: 50 } }, classes: 'zz-bloc-liste' }),
            // 8. Blog et ressources
            section('za-s9', [
                widget('za-blog-intro', 'zayado-cartes', {
                    surtitre: 'Blog et ressources',
                    titre: 'Des repères pour décider plus',
                    mot: 'sereinement',
                    texte: 'Créer, reprendre, piloter sa trésorerie, préserver son énergie : nos articles partagent des méthodes concrètes, sans jargon.',
                    cartes: [],
                    fond: 'pierre',
                }),
                widget('za-articles', 'articles', { titre: '', affichage: 'grille', modele: 'grille', nombre: 3, colonnes: { d: 3, t: 2, m: 1 }, lien_tout: '/blog' }, { classes: 'zz-bloc-articles' }),
            ]),
            // 9. Appel final
            section('za-s10', [
                widget('za-final', 'zayado-bandeau', {
                    surtitre: 'Chez Zayado, on partage la charge avec vous',
                    titre: 'Faites avancer votre entreprise, sans tout porter',
                    mot: 'seul',
                    texte: 'Être guidé, être conseillé, déléguer, souffler : commencez par ce dont vous avez besoin aujourd’hui.',
                    boutons: [{ texte: 'Découvrir nos services', lien: '#services' }, { texte: 'Nous contacter', lien: '/contact' }],
                    fond: 'nuit',
                }),
            ]),
        ],
    };
}
