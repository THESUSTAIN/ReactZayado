/**
 * Registre centralisé des widgets du Page Builder. Chaque définition porte :
 *   type (identifiant), nom, categorie, icone, description, motsCles,
 *   composant (rendu React, le même dans le Canvas et sur la vitrine),
 *   defaut { contenu, style, avance } (réglages à l'insertion),
 *   contenu (contrôles de l'onglet Contenu, ou fonction(contexte) → contrôles),
 *   style   (groupes de contrôles propres au widget, avant les styles communs),
 *   valider (réglages → liste d'erreurs lisibles), responsive (réglages qui varient par appareil),
 *   systeme (composant métier protégé), structure (section, colonne, conteneur).
 * La liste des types est la même que celle du backend (marketplace_builder_ext.WIDGETS), qui la revérifie.
 */
import { CARTES_PRODUIT, EMPLACEMENTS_BANNIERES, Articles, Banniere, Boutiques, Categories, CompteARebours, Marques, OffreSpeciale, Produits, Services, SliderBannieres, Temoignages, VenteFlash } from '../widgets/marketplace';
import { Badge, Bouton, Espaceur, Galerie, HtmlPerso, Icone, Image, Liste, Separateur, Texte, Titre, Video } from '../widgets/base';
import { Atouts, BarreRecherche, FilAriane, Hero, Menu, Newsletter } from '../widgets/navigation';
import { ContenuPage, ModuleSysteme } from '../widgets/systeme';
import { BandeauZ, CartesZ, ChiffresZ, EtapesZ, HeroZ, ImageTexteZ, ListeAttenteZ } from '../widgets/zayado';
import { SOURCES_PRODUITS, SOURCES_SERVICES } from '../widgets/donnees';
import { controlesListe } from './controles';

export const CATEGORIES = [
    { id: 'structure', nom: 'Structure' },
    { id: 'zayado', nom: 'Vitrine Zayado' },
    { id: 'base', nom: 'Éléments de base' },
    { id: 'marketplace', nom: 'Marketplace' },
    { id: 'commerce', nom: 'Commerce' },
    { id: 'navigation', nom: 'Navigation' },
    { id: 'systeme', nom: 'Composants système' },
];

const lienSimple = (cle = 'lien', libelle = 'Lien') => ({ cle, libelle, type: 'lien' });
const ICONES_COURANTES = ['icon-star', 'icon-heart', 'icon-rocket', 'icon-truck', 'icon-credit-card', 'icon-lock', 'icon-gift', 'icon-store', 'icon-cart', 'icon-bag2', 'icon-phone', 'icon-envelope', 'icon-map-marker', 'icon-clock', 'icon-checkmark-circle', 'icon-thumbs-up', 'icon-leaf', 'icon-earth', 'icon-users2', 'icon-tag', 'icon-sync', 'icon-shield-check', 'icon-calendar-full', 'icon-bubble-quote'];
export { ICONES_COURANTES };

const champsTitreLien = [{ cle: 'texte', libelle: 'Texte', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }];
const COLONNES_DEFAUT = { d: 4, t: 3, m: 2 };

/** Réglages du module métier selon la page (disposition autorisée, jamais le fonctionnement). */
export const OPTIONS_MODULES = {
    'vitrine:boutique': [
        { cle: 'barre_laterale', libelle: 'Barre latérale (filtres)', type: 'boutons', options: [{ value: 'gauche', label: 'À gauche' }, { value: 'droite', label: 'À droite' }, { value: 'aucune', label: 'Aucune' }] },
        { cle: 'colonnes', libelle: 'Produits par ligne', type: 'choix', options: [2, 3, 4, 6].map((v) => ({ value: v, label: String(v) })) },
        { cle: 'par_page', libelle: 'Produits par page', type: 'choix', options: [12, 24, 36, 48].map((v) => ({ value: v, label: String(v) })) },
        { cle: 'afficher_titre', libelle: 'Afficher le titre « Tous les produits »', type: 'interrupteur' },
    ],
    'vitrine:produit': [
        {
            cle: 'modele', libelle: 'Modèle de fiche (Martfury)', type: 'choix',
            options: [{ value: 'default', label: 'Default (pleine largeur)' }, { value: 'extended', label: 'Extended' }, { value: 'full-content', label: 'Full Content' }, { value: 'boxed', label: 'Boxed' }, { value: 'sidebar', label: 'Sidebar' }],
        },
        { cle: 'produits_associes', libelle: 'Produits associés', type: 'interrupteur' },
        { cle: 'barre_widgets', libelle: 'Colonne d’informations (livraison, vendeur)', type: 'interrupteur' },
    ],
    'vitrine:blog': [
        { cle: 'modele', libelle: 'Modèle (Martfury)', type: 'choix', options: [{ value: 'grille', label: 'Grid' }, { value: 'miniature', label: 'Small Thumb' }] },
        { cle: 'barre_laterale', libelle: 'Barre latérale', type: 'boutons', options: [{ value: 'aucune', label: 'Aucune' }, { value: 'gauche', label: 'Left Sidebar' }, { value: 'droite', label: 'Right Sidebar' }] },
    ],
    'vitrine:article': [
        { cle: 'modele', libelle: 'Modèle (Martfury)', type: 'choix', options: [{ value: '1', label: 'Single 1 (classique)' }, { value: '2', label: 'Single 2 (image en bandeau)' }, { value: '3', label: 'Single 3 (avec barre latérale)' }] },
    ],
    'vitrine:boutiques': [
        { cle: 'recherche', libelle: 'Champ de recherche', type: 'interrupteur' },
        { cle: 'colonnes', libelle: 'Boutiques par ligne', type: 'choix', options: [2, 3, 4].map((v) => ({ value: v, label: String(v) })) },
    ],
};

const def = (type, x) => ({ type, defaut: { contenu: {}, style: {}, avance: {} }, contenu: [], style: [], ...x });

// ── Sections de la vitrine Zayado : réglages communs ──
const FOND_Z = { cle: 'fond', libelle: 'Fond', type: 'choix', options: [{ value: 'ivoire', label: 'Ivoire' }, { value: 'pierre', label: 'Pierre (gris clair)' }, { value: 'blanc', label: 'Blanc' }, { value: 'nuit', label: 'Bleu nuit' }] };
const ENTETE_Z = [
    { cle: 'surtitre', libelle: 'Surtitre', type: 'texte' },
    { cle: 'titre', libelle: 'Titre', type: 'zone' },
    { cle: 'mot', libelle: 'Mot manuscrit (fin du titre)', type: 'texte', aide: 'Affiché en écriture manuscrite dorée après le titre.' },
    { cle: 'texte', libelle: 'Texte', type: 'zone' },
];
const BOUTONS_Z = { cle: 'boutons', libelle: 'Boutons', type: 'liste', champs: champsTitreLien, titreElement: (x) => x.texte, aide: 'Le premier bouton est mis en avant.' };
const ETIQUETTE_AIDE = '« Disponible », « Sur demande » ou « Bientôt » : dites honnêtement ce qui est disponible aujourd’hui.';
const WIDGETS_ZAYADO = [
    def('zayado-hero', {
        nom: 'Zayado · Grand bandeau', categorie: 'zayado', icone: 'icon-home', composant: HeroZ, description: 'Accroche de marque, promesse, boutons et image', motsCles: 'hero accueil marque bandeau',
        defaut: { contenu: { surtitre: 'Zayado', titre: 'Votre titre', mot: '', texte: '', boutons: [], fond: 'nuit' }, style: {}, avance: {} },
        contenu: [...ENTETE_Z, BOUTONS_Z, { cle: 'note', libelle: 'Petite note sous les boutons', type: 'texte' },
            { cle: 'image', libelle: 'Image', type: 'image' }, { cle: 'image_alt', libelle: 'Description de l’image (accessibilité)', type: 'texte' },
            { cle: 'citation', libelle: 'Légende sur l’image', type: 'texte' },
            { cle: 'fond', libelle: 'Fond', type: 'boutons', options: [{ value: 'nuit', label: 'Bleu nuit' }, { value: 'ivoire', label: 'Ivoire' }] }],
    }),
    def('zayado-cartes', {
        nom: 'Zayado · Cartes', categorie: 'zayado', icone: 'icon-grid', composant: CartesZ, description: 'Piliers, formes de soutien, services, espaces', motsCles: 'cartes piliers services grille',
        defaut: { contenu: { titre: 'Titre de la section', colonnes: 3, cartes: [], fond: 'ivoire' }, style: {}, avance: {} },
        contenu: [...ENTETE_Z,
            { cle: 'cartes', libelle: 'Cartes', type: 'liste', titreElement: (x) => x.titre, aide: ETIQUETTE_AIDE, champs: [
                { cle: 'question', libelle: 'Question (au-dessus du titre)', type: 'texte' },
                { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'zone' },
                { cle: 'etiquette', libelle: 'Étiquette', type: 'texte' }, { cle: 'image', libelle: 'Image', type: 'image' },
                { cle: 'lien_texte', libelle: 'Texte du lien', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }] },
            { cle: 'colonnes', libelle: 'Cartes par ligne', type: 'boutons', options: [2, 3, 4].map((v) => ({ value: v, label: String(v) })) },
            { cle: 'centre', libelle: 'Titre centré', type: 'interrupteur' }, BOUTONS_Z, FOND_Z],
    }),
    def('zayado-etapes', {
        nom: 'Zayado · Étapes', categorie: 'zayado', icone: 'icon-list4', composant: EtapesZ, description: 'Parcours en étapes numérotées', motsCles: 'etapes parcours comment',
        defaut: { contenu: { titre: 'Comment ça marche', etapes: [], fond: 'pierre' }, style: {}, avance: {} },
        contenu: [...ENTETE_Z, { cle: 'etapes', libelle: 'Étapes', type: 'liste', titreElement: (x) => x.titre, champs: [{ cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'zone' }] },
            { cle: 'note', libelle: 'Note sous les étapes', type: 'zone' }, BOUTONS_Z, FOND_Z],
    }),
    def('zayado-chiffres', {
        nom: 'Zayado · Chiffres sourcés', categorie: 'zayado', icone: 'icon-chart-bars', composant: ChiffresZ, description: 'Chiffres clés avec leur source', motsCles: 'chiffres constat statistiques',
        defaut: { contenu: { titre: 'Le constat', chiffres: [], fond: 'blanc' }, style: {}, avance: {} },
        contenu: [...ENTETE_Z, { cle: 'chiffres', libelle: 'Chiffres', type: 'liste', titreElement: (x) => x.valeur, champs: [{ cle: 'valeur', libelle: 'Chiffre', type: 'texte' }, { cle: 'texte', libelle: 'Explication', type: 'zone' }] },
            { cle: 'source', libelle: 'Source (obligatoire pour un chiffre publié)', type: 'texte' }, { cle: 'conclusion', libelle: 'Phrase de conclusion', type: 'zone' }, FOND_Z],
    }),
    def('zayado-image-texte', {
        nom: 'Zayado · Image et texte', categorie: 'zayado', icone: 'icon-picture', composant: ImageTexteZ, description: 'Présentation d’un service avec image, points clés et boutons', motsCles: 'image texte service presentation',
        defaut: { contenu: { titre: 'Titre', texte: '', points: [], boutons: [], image_position: 'gauche', fond: 'ivoire' }, style: {}, avance: {} },
        contenu: [{ cle: 'etiquette', libelle: 'Étiquette', type: 'texte', aide: ETIQUETTE_AIDE }, ...ENTETE_Z,
            { cle: 'points', libelle: 'Points clés', type: 'liste', titreElement: (x) => x.titre || x.texte, champs: [{ cle: 'titre', libelle: 'Titre (facultatif)', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'zone' }] },
            BOUTONS_Z, { cle: 'note', libelle: 'Note', type: 'zone' },
            { cle: 'image', libelle: 'Image', type: 'image' }, { cle: 'image_alt', libelle: 'Description de l’image (accessibilité)', type: 'texte' },
            { cle: 'image_position', libelle: 'Image', type: 'boutons', options: [{ value: 'gauche', label: 'À gauche' }, { value: 'droite', label: 'À droite' }] }, FOND_Z],
    }),
    def('zayado-liste-attente', {
        nom: 'Zayado · Liste d’attente', categorie: 'zayado', icone: 'icon-envelope', composant: ListeAttenteZ, description: '« Être prévenu » : enregistre l’adresse dans les contacts', motsCles: 'liste attente prevenir email bientot',
        defaut: { contenu: { titre: 'Être prévenu', liste: 'sejours', bouton_texte: 'Être prévenu' }, style: {}, avance: {} },
        contenu: [{ cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'zone' },
            { cle: 'liste', libelle: 'Nom de la liste', type: 'texte', aide: 'Lettres et tirets (ex. sejours). Les inscrits apparaissent dans les contacts avec la source « liste-attente:nom ».' },
            { cle: 'placeholder', libelle: 'Texte d’invite', type: 'texte' }, { cle: 'bouton_texte', libelle: 'Bouton', type: 'texte' },
            { cle: 'mention', libelle: 'Case de consentement', type: 'zone' }, { cle: 'message_succes', libelle: 'Message après inscription', type: 'texte' },
            { cle: 'fond', libelle: 'Style', type: 'boutons', options: [{ value: 'clair', label: 'Clair' }, { value: 'nuit', label: 'Sur fond sombre' }] }],
    }),
    def('zayado-bandeau', {
        nom: 'Zayado · Bandeau d’appel', categorie: 'zayado', icone: 'icon-bullhorn', composant: BandeauZ, description: 'Message et boutons sur fond bleu nuit', motsCles: 'appel action cta bandeau',
        defaut: { contenu: { titre: 'Votre message', boutons: [], fond: 'nuit' }, style: {}, avance: {} },
        contenu: [...ENTETE_Z, BOUTONS_Z, FOND_Z],
    }),
];

const LISTE = [
    // ── Structure (Section et Colonne sont gérées par la grille ; Conteneur = Flexbox / Grille) ──
    def('section', { nom: 'Section', categorie: 'structure', icone: 'icon-border-outer', structure: true, description: 'Bande pleine largeur avec ses colonnes', motsCles: 'ligne row' }),
    def('conteneur', {
        nom: 'Conteneur Flexbox / Grille', categorie: 'structure', icone: 'icon-grid', structure: true, description: 'Range plusieurs widgets en ligne, en colonne ou en grille', motsCles: 'flex grid grille container',
        defaut: { contenu: { mode: 'flex', direction: { d: 'row' }, espace: { d: 16 }, colonnes_grille: { d: 3, t: 2, m: 1 } }, style: {}, avance: {} },
        contenu: [
            { cle: 'mode', libelle: 'Disposition', type: 'boutons', options: [{ value: 'flex', label: 'Flexbox' }, { value: 'grille', label: 'Grille' }] },
            { cle: 'direction', libelle: 'Direction', type: 'boutons', responsive: true, si: (c) => c.mode !== 'grille', options: [{ value: 'row', label: 'Ligne' }, { value: 'column', label: 'Colonne' }] },
            { cle: 'justification', libelle: 'Répartition', type: 'choix', responsive: true, si: (c) => c.mode !== 'grille', options: [{ value: '', label: 'Début' }, { value: 'center', label: 'Centre' }, { value: 'flex-end', label: 'Fin' }, { value: 'space-between', label: 'Espacé' }, { value: 'space-around', label: 'Réparti' }] },
            { cle: 'alignement_items', libelle: 'Alignement', type: 'choix', responsive: true, si: (c) => c.mode !== 'grille', options: [{ value: '', label: 'Étiré' }, { value: 'flex-start', label: 'Haut' }, { value: 'center', label: 'Centre' }, { value: 'flex-end', label: 'Bas' }] },
            { cle: 'retour', libelle: 'Retour à la ligne', type: 'interrupteur', si: (c) => c.mode !== 'grille' },
            { cle: 'colonnes_grille', libelle: 'Colonnes de la grille', type: 'curseur', min: 1, max: 6, responsive: true, si: (c) => c.mode === 'grille' },
            { cle: 'espace', libelle: 'Espace entre éléments (px)', type: 'curseur', min: 0, max: 80, responsive: true },
        ],
    }),
    def('espaceur', {
        nom: 'Espaceur', categorie: 'structure', icone: 'icon-height', composant: Espaceur, description: 'Espace vertical réglable', motsCles: 'espace vide marge',
        defaut: { contenu: { hauteur: { d: 40 } }, style: {}, avance: {} },
        contenu: [{ cle: 'hauteur', libelle: 'Hauteur (px)', type: 'curseur', min: 0, max: 400, responsive: true }],
    }),
    def('separateur', {
        nom: 'Séparateur', categorie: 'structure', icone: 'icon-border-horizontal', composant: Separateur, description: 'Trait horizontal', motsCles: 'ligne hr diviseur',
        defaut: { contenu: { largeur: 100, epaisseur: 1, couleur: '#e5e5e5', style_trait: 'solid' }, style: {}, avance: {} },
        contenu: [
            { cle: 'style_trait', libelle: 'Style', type: 'choix', options: [{ value: 'solid', label: 'Plein' }, { value: 'dashed', label: 'Tirets' }, { value: 'dotted', label: 'Pointillés' }, { value: 'double', label: 'Double' }] },
            { cle: 'epaisseur', libelle: 'Épaisseur (px)', type: 'curseur', min: 1, max: 20 },
            { cle: 'couleur', libelle: 'Couleur', type: 'couleur' },
            { cle: 'largeur', libelle: 'Largeur (%)', type: 'curseur', min: 5, max: 100 },
            { cle: 'alignement', libelle: 'Alignement', type: 'boutons', options: [{ value: 'gauche', label: 'Gauche' }, { value: 'centre', label: 'Centre' }, { value: 'droite', label: 'Droite' }] },
            { cle: 'espace', libelle: 'Espace autour (px)', type: 'curseur', min: 0, max: 100 },
        ],
    }),
    def('html', {
        nom: 'HTML / CSS personnalisé', categorie: 'structure', icone: 'icon-code', composant: HtmlPerso, description: 'Code assaini : ni script, ni iframe, ni on*', motsCles: 'code html css',
        defaut: { contenu: { html: '<p>Votre HTML</p>' }, style: {}, avance: {} },
        contenu: [
            { cle: 'html', libelle: 'HTML', type: 'code', aide: 'Balises de mise en forme seulement. Script, iframe, formulaires et attributs on* sont retirés à l’enregistrement.' },
            { cle: 'css', libelle: 'CSS', type: 'code', aide: '« selector » désigne ce bloc. @import, expression(), javascript: sont refusés.' },
        ],
    }),
    // ── Éléments de base ──
    def('titre', {
        nom: 'Titre', categorie: 'base', icone: 'icon-text-format', composant: Titre, description: 'Titre H1 à H6', motsCles: 'heading h1 h2',
        defaut: { contenu: { texte: 'Votre titre', balise: 'h2' }, style: {}, avance: {} },
        contenu: [
            { cle: 'texte', libelle: 'Texte', type: 'zone' },
            { cle: 'balise', libelle: 'Balise', type: 'choix', options: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div'].map((v) => ({ value: v, label: v.toUpperCase() })) },
            lienSimple(),
        ],
        valider: (c) => (c.texte?.trim() ? [] : ['Le titre est vide.']),
    }),
    def('texte', {
        nom: 'Texte', categorie: 'base', icone: 'icon-text-align-left', composant: Texte, description: 'Paragraphes, listes, liens, gras, italique', motsCles: 'paragraphe editeur',
        defaut: { contenu: { texte: 'Rédigez votre texte. **Gras**, *italique*, [lien](/shop).\n\n- Une liste\n- à puces' }, style: {}, avance: {} },
        contenu: [{ cle: 'texte', libelle: 'Texte', type: 'zone', lignes: 8, aide: '## Titre · ### Sous-titre · - liste · > citation · **gras** · *italique* · [lien](https://…) · ![image](https://…)' }],
    }),
    def('image', {
        nom: 'Image', categorie: 'base', icone: 'icon-picture', composant: Image, description: 'Image avec lien et légende', motsCles: 'photo visuel',
        defaut: { contenu: { image: '', alt: '' }, style: {}, avance: {} },
        contenu: [
            { cle: 'image', libelle: 'Image', type: 'image' },
            { cle: 'image_mobile', libelle: 'Image pour mobile (facultatif)', type: 'image' },
            { cle: 'alt', libelle: 'Texte alternatif', type: 'texte' },
            { cle: 'legende', libelle: 'Légende', type: 'texte' },
            { cle: 'hauteur', libelle: 'Hauteur (px, vide = automatique)', type: 'nombre', min: 0, max: 1500, responsive: true },
            { cle: 'ajustement', libelle: 'Ajustement', type: 'choix', options: [{ value: 'cover', label: 'Couvrir' }, { value: 'contain', label: 'Contenir' }] },
            lienSimple(), { cle: 'nouvel_onglet', libelle: 'Ouvrir dans un nouvel onglet', type: 'interrupteur' },
        ],
        valider: (c) => (c.image ? (c.alt ? [] : ['Ajoutez un texte alternatif (accessibilité, référencement).']) : ['Aucune image choisie.']),
    }),
    def('video', {
        nom: 'Vidéo', categorie: 'base', icone: 'icon-film-play', composant: Video, description: 'YouTube, Vimeo ou fichier vidéo', motsCles: 'youtube vimeo mp4',
        defaut: { contenu: { url: '', ratio: '16/9' }, style: {}, avance: {} },
        contenu: [
            { cle: 'url', libelle: 'Adresse de la vidéo', type: 'texte', aide: 'YouTube, Vimeo, ou fichier .mp4 / .webm' },
            { cle: 'ratio', libelle: 'Format', type: 'choix', options: [{ value: '16/9', label: '16:9' }, { value: '4/3', label: '4:3' }, { value: '1/1', label: 'Carré' }, { value: '9/16', label: 'Vertical' }] },
            { cle: 'lecture_auto', libelle: 'Lecture automatique (muette)', type: 'interrupteur' },
            { cle: 'boucle', libelle: 'En boucle', type: 'interrupteur' },
            { cle: 'poster', libelle: 'Image d’attente (fichier vidéo)', type: 'image' },
        ],
    }),
    def('bouton', {
        nom: 'Bouton', categorie: 'base', icone: 'icon-pointer-up', composant: Bouton, description: 'Bouton d’action', motsCles: 'cta lien',
        defaut: { contenu: { texte: 'Découvrir', lien: '/shop', variante: 'primaire' }, style: {}, avance: {} },
        contenu: [
            { cle: 'texte', libelle: 'Texte', type: 'texte' }, lienSimple(),
            { cle: 'nouvel_onglet', libelle: 'Nouvel onglet', type: 'interrupteur' },
            { cle: 'variante', libelle: 'Style', type: 'boutons', options: [{ value: 'primaire', label: 'Plein' }, { value: 'contour', label: 'Contour' }, { value: 'sombre', label: 'Sombre' }, { value: 'lien', label: 'Lien' }] },
            { cle: 'taille', libelle: 'Taille', type: 'boutons', options: [{ value: 'petit', label: 'S' }, { value: '', label: 'M' }, { value: 'grand', label: 'L' }] },
            { cle: 'pleine_largeur', libelle: 'Pleine largeur', type: 'interrupteur' },
            { cle: 'icone', libelle: 'Icône', type: 'icone' },
            { cle: 'position_icone', libelle: 'Position de l’icône', type: 'boutons', si: (c) => !!c.icone, options: [{ value: 'avant', label: 'Avant' }, { value: 'apres', label: 'Après' }] },
        ],
        style: [{ titre: 'Bouton', controles: [{ cle: 'couleur_bouton', libelle: 'Couleur du bouton', type: 'couleur' }, { cle: 'couleur_texte_bouton', libelle: 'Couleur du texte', type: 'couleur' }, { cle: 'arrondi_bouton', libelle: 'Arrondi (px)', type: 'curseur', min: 0, max: 50 }] }],
        valider: (c) => (c.lien ? [] : ['Le bouton n’a pas de lien.']),
    }),
    def('icone', {
        nom: 'Icône', categorie: 'base', icone: 'icon-star', composant: Icone, description: 'Icône avec titre et texte', motsCles: 'pictogramme',
        defaut: { contenu: { icone: 'icon-star', taille: 40 }, style: { alignement: { d: 'center' } }, avance: {} },
        contenu: [{ cle: 'icone', libelle: 'Icône', type: 'icone' }, { cle: 'taille', libelle: 'Taille (px)', type: 'curseur', min: 12, max: 160 }, { cle: 'couleur', libelle: 'Couleur', type: 'couleur' }, { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'zone' }, lienSimple()],
    }),
    def('galerie', {
        nom: 'Galerie', categorie: 'base', icone: 'icon-pictures', composant: Galerie, description: 'Grille d’images', motsCles: 'photos images',
        defaut: { contenu: { images: [], colonnes: { d: 4, t: 3, m: 2 }, espace: 10, ratio: '1/1' }, style: {}, avance: {} },
        contenu: [
            { cle: 'images', libelle: 'Images', type: 'liste', champs: [{ cle: 'image', libelle: 'Image', type: 'image' }, { cle: 'alt', libelle: 'Texte alternatif', type: 'texte' }, { cle: 'legende', libelle: 'Légende', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }], titreElement: (x) => x.alt || x.legende || 'Image' },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 8, responsive: true },
            { cle: 'espace', libelle: 'Espace (px)', type: 'curseur', min: 0, max: 40 },
            { cle: 'ratio', libelle: 'Format des vignettes', type: 'choix', options: [{ value: '1/1', label: 'Carré' }, { value: '4/3', label: '4:3' }, { value: '16/9', label: '16:9' }, { value: '3/4', label: 'Portrait' }] },
        ],
    }),
    def('liste', {
        nom: 'Liste à icônes', categorie: 'base', icone: 'icon-list', composant: Liste, description: 'Liste avec icônes et liens', motsCles: 'puces liste',
        defaut: { contenu: { elements: [{ texte: 'Livraison suivie' }, { texte: 'Paiement sécurisé' }, { texte: 'Boutiques indépendantes' }], icone_defaut: 'icon-check' }, style: {}, avance: {} },
        contenu: [
            { cle: 'elements', libelle: 'Éléments', type: 'liste', champs: [{ cle: 'texte', libelle: 'Texte', type: 'texte' }, { cle: 'icone', libelle: 'Icône', type: 'icone' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }], titreElement: (x) => x.texte },
            { cle: 'icone_defaut', libelle: 'Icône par défaut', type: 'icone' }, { cle: 'couleur_icone', libelle: 'Couleur des icônes', type: 'couleur' },
            { cle: 'disposition', libelle: 'Disposition', type: 'boutons', options: [{ value: 'verticale', label: 'Verticale' }, { value: 'horizontale', label: 'Horizontale' }] },
        ],
    }),
    def('badge', {
        nom: 'Badge', categorie: 'base', icone: 'icon-tag', composant: Badge, description: 'Étiquette (Nouveau, -20 %…)', motsCles: 'etiquette label',
        defaut: { contenu: { texte: 'Nouveau', couleur: '#294174', couleur_texte_badge: '#ffffff' }, style: {}, avance: {} },
        contenu: [{ cle: 'texte', libelle: 'Texte', type: 'texte' }, { cle: 'couleur', libelle: 'Couleur de fond', type: 'couleur' }, { cle: 'couleur_texte_badge', libelle: 'Couleur du texte', type: 'couleur' }, lienSimple()],
    }),
    // ── Marketplace ──
    def('banniere', {
        nom: 'Bannière', categorie: 'marketplace', icone: 'icon-picture', composant: Banniere, description: 'Visuel avec texte et lien', motsCles: 'banner promo',
        defaut: { contenu: { titre: 'Nouvelle collection', sous_titre: 'Découvrez les créations des boutiques', texte_bouton: 'Voir', lien: '/shop', hauteur: { d: 320, m: 220 }, position_texte: 'gauche' }, style: {}, avance: {} },
        contenu: [
            { cle: 'image', libelle: 'Image', type: 'image' }, { cle: 'image_mobile', libelle: 'Image mobile', type: 'image' },
            { cle: 'surtitre', libelle: 'Surtitre', type: 'texte' }, { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'sous_titre', libelle: 'Sous-titre', type: 'zone' },
            { cle: 'texte_bouton', libelle: 'Texte du bouton', type: 'texte' }, lienSimple(),
            { cle: 'position_texte', libelle: 'Position du texte', type: 'boutons', options: [{ value: 'gauche', label: 'Gauche' }, { value: 'centre', label: 'Centre' }, { value: 'droite', label: 'Droite' }] },
            { cle: 'hauteur', libelle: 'Hauteur (px)', type: 'curseur', min: 120, max: 800, responsive: true },
            { cle: 'voile', libelle: 'Voile sombre', type: 'curseur', min: 0, max: 0.9, pas: 0.05 },
            { cle: 'couleur_texte_banniere', libelle: 'Couleur du texte', type: 'couleur' },
        ],
    }),
    def('slider', {
        nom: 'Slider / Carrousel de bannières', categorie: 'marketplace', icone: 'icon-pictures', composant: SliderBannieres, description: 'Bannières du CMS ou diapositives saisies', motsCles: 'carousel diaporama hero',
        defaut: { contenu: { source: 'cms', emplacement: 'accueil_principal', hauteur: { d: 420, m: 240 }, defilement_auto: true, delai: 5000, fleches: true, points: true }, style: {}, avance: {} },
        contenu: [
            { cle: 'source', libelle: 'Source', type: 'boutons', options: [{ value: 'cms', label: 'Bannières du CMS' }, { value: 'manuel', label: 'Diapositives saisies' }] },
            { cle: 'emplacement', libelle: 'Emplacement (Contenus › Bannières)', type: 'choix', options: EMPLACEMENTS_BANNIERES, si: (c) => c.source === 'cms' },
            {
                cle: 'slides', libelle: 'Diapositives', type: 'liste', si: (c) => c.source !== 'cms', titreElement: (x) => x.titre || 'Diapositive',
                champs: [{ cle: 'image', libelle: 'Image', type: 'image' }, { cle: 'image_mobile', libelle: 'Image mobile', type: 'image' }, { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'sous_titre', libelle: 'Sous-titre', type: 'texte' }, { cle: 'texte_bouton', libelle: 'Bouton', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }],
            },
            { cle: 'hauteur', libelle: 'Hauteur (px)', type: 'curseur', min: 150, max: 900, responsive: true },
            { cle: 'transition', libelle: 'Transition', type: 'boutons', options: [{ value: '', label: 'Glissement' }, { value: 'fondu', label: 'Fondu' }] },
            { cle: 'defilement_auto', libelle: 'Défilement automatique', type: 'interrupteur' },
            { cle: 'delai', libelle: 'Délai (ms)', type: 'curseur', min: 2000, max: 12000, pas: 500, si: (c) => c.defilement_auto !== false },
            { cle: 'fleches', libelle: 'Flèches', type: 'interrupteur' }, { cle: 'points', libelle: 'Points', type: 'interrupteur' },
            { cle: 'position_texte', libelle: 'Position du texte', type: 'boutons', options: [{ value: 'gauche', label: 'Gauche' }, { value: 'centre', label: 'Centre' }, { value: 'droite', label: 'Droite' }] },
            { cle: 'voile', libelle: 'Voile sombre', type: 'curseur', min: 0, max: 0.9, pas: 0.05 },
        ],
    }),
    def('categories', {
        nom: 'Rayons (catégories)', categorie: 'marketplace', icone: 'icon-grid', composant: Categories, description: 'Rayons qui ont des fiches en ligne', motsCles: 'categories rayons',
        defaut: { contenu: { titre: 'Nos rayons', nombre: 12, colonnes: { d: 6, t: 4, m: 2 }, affichage: 'grille', modele: 'initiale' }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'grille', label: 'Grille' }, { value: 'liste', label: 'Liste' }, { value: 'carrousel', label: 'Carrousel' }] },
            { cle: 'modele', libelle: 'Modèle', type: 'boutons', options: [{ value: 'initiale', label: 'Avec initiale' }, { value: 'texte', label: 'Texte seul' }] },
            { cle: 'selection', libelle: 'Rayons choisis (vide = tous)', type: 'rayons' },
            { cle: 'sous_rayons', libelle: 'Inclure les sous-rayons', type: 'interrupteur' },
            { cle: 'afficher_nombre', libelle: 'Afficher le nombre de fiches', type: 'interrupteur' },
            { cle: 'nombre', libelle: 'Nombre de rayons', type: 'curseur', min: 2, max: 24 },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 8, responsive: true },
        ],
    }),
    def('produits', {
        nom: 'Produits', categorie: 'marketplace', icone: 'icon-cart', composant: Produits, description: 'Fiches en ligne : nouveautés, promotions, sélection…', motsCles: 'products grille liste carrousel',
        defaut: { contenu: { titre: 'Nouveautés', source: 'recents', affichage: 'grille', modele: 'standard', nombre: 8, colonnes: COLONNES_DEFAUT, lien_tout: '/shop' }, style: {}, avance: {} },
        contenu: [...controlesListe({ sources: SOURCES_PRODUITS, modeles: { carrousel: true, cartes: CARTES_PRODUIT } }),
            { cle: 'rayon', libelle: 'Rayon', type: 'rayon', si: (c) => c.source === 'rayon' },
            { cle: 'boutique', libelle: 'Boutique', type: 'boutique', si: (c) => c.source === 'boutique' },
            { cle: 'produits', libelle: 'Fiches choisies', type: 'produits', si: (c) => c.source === 'selection' },
            { cle: 'defilement_auto', libelle: 'Défilement automatique', type: 'interrupteur', si: (c) => c.affichage === 'carrousel' }],
        valider: (c) => [...(c.source === 'rayon' && !c.rayon ? ['Choisissez un rayon.'] : []), ...(c.source === 'boutique' && !c.boutique ? ['Choisissez une boutique.'] : []), ...(c.source === 'selection' && !(c.produits || []).length ? ['Choisissez des fiches.'] : [])],
    }),
    def('services', {
        nom: 'Services', categorie: 'marketplace', icone: 'icon-calendar-full', composant: Services, description: 'Prestations réservables des vendeurs', motsCles: 'rendez-vous prestations',
        defaut: { contenu: { titre: 'Services', source: 'recents', affichage: 'grille', modele: 'standard', nombre: 4, colonnes: COLONNES_DEFAUT }, style: {}, avance: {} },
        contenu: [...controlesListe({ sources: SOURCES_SERVICES, modeles: { carrousel: true, cartes: CARTES_PRODUIT } }),
            { cle: 'rayon', libelle: 'Rayon', type: 'rayon', si: (c) => c.source === 'rayon' },
            { cle: 'boutique', libelle: 'Boutique', type: 'boutique', si: (c) => c.source === 'boutique' },
            { cle: 'produits', libelle: 'Services choisis', type: 'produits', si: (c) => c.source === 'selection' }],
    }),
    def('articles', {
        nom: 'Articles du blog', categorie: 'marketplace', icone: 'icon-blog', composant: Articles, description: 'Derniers articles publiés', motsCles: 'blog posts actualites',
        defaut: { contenu: { titre: 'Le blog', affichage: 'grille', modele: 'grille', nombre: 3, colonnes: { d: 3, t: 2, m: 1 }, lien_tout: '/blog' }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' },
            { cle: 'categorie', libelle: 'Catégorie', type: 'categorie-article' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'grille', label: 'Grille' }, { value: 'liste', label: 'Liste' }, { value: 'commutable', label: 'Au choix du visiteur' }, { value: 'carrousel', label: 'Carrousel' }] },
            { cle: 'modele', libelle: 'Modèle (Martfury)', type: 'choix', options: [{ value: 'grille', label: 'Grid' }, { value: 'miniature', label: 'Small Thumb' }] },
            { cle: 'nombre', libelle: 'Nombre d’articles', type: 'curseur', min: 2, max: 12 },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 4, responsive: true },
            { cle: 'chargement', libelle: 'Chargement de la suite', type: 'boutons', options: [{ value: '', label: 'Aucun' }, { value: 'voir-plus', label: '« Voir plus »' }, { value: 'pagination', label: '« Suivant »' }] },
            { cle: 'lien_tout', libelle: 'Lien « Tout voir »', type: 'lien' },
        ],
    }),
    def('boutiques', {
        nom: 'Boutiques', categorie: 'marketplace', icone: 'icon-store', composant: Boutiques, description: 'Boutiques des vendeurs', motsCles: 'vendeurs stores',
        defaut: { contenu: { titre: 'Les boutiques', affichage: 'grille', modele: 'carte', nombre: 6, colonnes: { d: 3, t: 2, m: 1 }, lien_tout: '/stores' }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'grille', label: 'Grille' }, { value: 'liste', label: 'Liste' }, { value: 'commutable', label: 'Au choix du visiteur' }, { value: 'carrousel', label: 'Carrousel' }] },
            { cle: 'modele', libelle: 'Modèle (Martfury Store List)', type: 'choix', options: [{ value: 'carte', label: 'Carte boutique' }, { value: 'compacte', label: 'Compacte' }] },
            { cle: 'recherche', libelle: 'Champ de recherche', type: 'interrupteur' },
            { cle: 'nombre', libelle: 'Nombre de boutiques', type: 'curseur', min: 2, max: 12 },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 6, responsive: true },
            { cle: 'chargement', libelle: 'Chargement de la suite', type: 'boutons', options: [{ value: '', label: 'Aucun' }, { value: 'voir-plus', label: '« Voir plus »' }, { value: 'pagination', label: '« Suivant »' }] },
            { cle: 'lien_tout', libelle: 'Lien « Tout voir »', type: 'lien' },
        ],
    }),
    def('marques', {
        nom: 'Marques', categorie: 'marketplace', icone: 'icon-diamond', composant: Marques, description: 'Logos de marques saisis', motsCles: 'brands logos',
        defaut: { contenu: { titre: 'Nos marques', affichage: 'grille', colonnes: { d: 6, t: 4, m: 3 }, marques: [] }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' },
            { cle: 'marques', libelle: 'Marques', type: 'liste', champs: [{ cle: 'nom', libelle: 'Nom', type: 'texte' }, { cle: 'logo', libelle: 'Logo', type: 'image' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }], titreElement: (x) => x.nom || 'Marque' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'grille', label: 'Grille' }, { value: 'carrousel', label: 'Carrousel' }] },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 2, max: 8, responsive: true },
        ],
    }),
    def('temoignages', {
        nom: 'Avis et témoignages', categorie: 'marketplace', icone: 'icon-bubble-quote', composant: Temoignages, description: 'Témoignages de clients', motsCles: 'avis reviews clients',
        defaut: { contenu: { titre: 'Ils nous font confiance', affichage: 'grille', colonnes: { d: 3, t: 2, m: 1 }, temoignages: [] }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' },
            { cle: 'temoignages', libelle: 'Témoignages', type: 'liste', champs: [{ cle: 'texte', libelle: 'Témoignage', type: 'zone' }, { cle: 'nom', libelle: 'Nom', type: 'texte' }, { cle: 'role', libelle: 'Rôle / ville', type: 'texte' }, { cle: 'avatar', libelle: 'Photo', type: 'image' }, { cle: 'note', libelle: 'Note (1 à 5)', type: 'curseur', min: 1, max: 5 }], titreElement: (x) => x.nom || 'Témoignage' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'grille', label: 'Grille' }, { value: 'carrousel', label: 'Carrousel' }] },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 4, responsive: true },
        ],
    }),
    def('compte-a-rebours', {
        nom: 'Compte à rebours', categorie: 'marketplace', icone: 'icon-hourglass', composant: CompteARebours, description: 'Fin d’une promotion', motsCles: 'countdown timer',
        defaut: { contenu: { titre: 'Fin de l’offre dans', texte_fin: 'Offre terminée' }, style: { alignement: { d: 'center' } }, avance: {} },
        contenu: [{ cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'date_fin', libelle: 'Date de fin', type: 'date' }, { cle: 'texte_fin', libelle: 'Texte une fois terminé', type: 'texte' }, { cle: 'masquer_fini', libelle: 'Masquer une fois terminé', type: 'interrupteur' }],
        valider: (c) => (c.date_fin ? [] : ['Choisissez une date de fin.']),
    }),
    // ── Commerce ──
    def('offre-speciale', {
        nom: 'Offre spéciale / Promotion', categorie: 'commerce', icone: 'icon-gift', composant: OffreSpeciale, description: 'Visuel, compte à rebours et fiches en promotion', motsCles: 'promo deal',
        defaut: { contenu: { titre: 'Offre spéciale', sous_titre: 'Pour une durée limitée', texte_bouton: 'J’en profite', lien: '/shop', source: 'promotions', nombre: 4 }, style: {}, avance: {} },
        contenu: [
            { cle: 'image', libelle: 'Visuel', type: 'image' }, { cle: 'surtitre', libelle: 'Surtitre', type: 'texte' }, { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'sous_titre', libelle: 'Sous-titre', type: 'texte' },
            { cle: 'date_fin', libelle: 'Fin de l’offre', type: 'date' }, { cle: 'texte_bouton', libelle: 'Texte du bouton', type: 'texte' }, lienSimple(),
            { cle: 'afficher_produits', libelle: 'Afficher des fiches', type: 'interrupteur' },
            { cle: 'source', libelle: 'Fiches', type: 'choix', options: SOURCES_PRODUITS, si: (c) => c.afficher_produits !== false },
            { cle: 'rayon', libelle: 'Rayon', type: 'rayon', si: (c) => c.source === 'rayon' },
            { cle: 'produits', libelle: 'Fiches choisies', type: 'produits', si: (c) => c.source === 'selection' },
            { cle: 'nombre', libelle: 'Nombre de fiches', type: 'curseur', min: 2, max: 12, si: (c) => c.afficher_produits !== false },
            { cle: 'modele', libelle: 'Modèle de carte', type: 'choix', options: CARTES_PRODUIT, si: (c) => c.afficher_produits !== false },
        ],
    }),
    def('vente-flash', {
        nom: 'Vente flash', categorie: 'commerce', icone: 'icon-fire', composant: VenteFlash, description: 'Compte à rebours et carrousel de fiches', motsCles: 'flash sale deal of the day',
        defaut: { contenu: { titre: 'Vente flash', source: 'promotions', nombre: 8, affichage: 'carrousel', colonnes: { d: 5, t: 3, m: 2 } }, style: {}, avance: {} },
        contenu: [
            { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'date_fin', libelle: 'Fin de la vente', type: 'date' }, { cle: 'texte_fin', libelle: 'Texte une fois terminée', type: 'texte' },
            { cle: 'source', libelle: 'Fiches', type: 'choix', options: SOURCES_PRODUITS },
            { cle: 'rayon', libelle: 'Rayon', type: 'rayon', si: (c) => c.source === 'rayon' },
            { cle: 'produits', libelle: 'Fiches choisies', type: 'produits', si: (c) => c.source === 'selection' },
            { cle: 'affichage', libelle: 'Affichage', type: 'boutons', options: [{ value: 'carrousel', label: 'Carrousel' }, { value: 'grille', label: 'Grille' }] },
            { cle: 'nombre', libelle: 'Nombre de fiches', type: 'curseur', min: 2, max: 12 },
            { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 6, responsive: true },
            { cle: 'modele', libelle: 'Modèle de carte', type: 'choix', options: CARTES_PRODUIT }, lienSimple('lien_tout', 'Lien « Tout voir »'),
        ],
    }),
    // ── Navigation ──
    def('hero', {
        nom: 'Section Hero', categorie: 'navigation', icone: 'icon-rocket', composant: Hero, description: 'Accroche, recherche et liens', motsCles: 'hero accroche bandeau',
        defaut: { contenu: { surtitre: 'Zayado Marketplace', titre: 'Des produits choisis, vendus par des boutiques indépendantes', texte: 'Parcourez les créations des vendeurs de la communauté Zayado.', recherche: true, liens: [{ texte: 'Voir tous les produits', lien: '/shop' }, { texte: 'Découvrir les boutiques', lien: '/stores' }] }, style: {}, avance: {} },
        contenu: [
            { cle: 'surtitre', libelle: 'Surtitre', type: 'texte' }, { cle: 'titre', libelle: 'Titre', type: 'zone' }, { cle: 'texte', libelle: 'Texte', type: 'zone' },
            { cle: 'recherche', libelle: 'Barre de recherche', type: 'interrupteur' }, { cle: 'placeholder', libelle: 'Texte d’invite', type: 'texte', si: (c) => c.recherche !== false },
            { cle: 'bouton_texte', libelle: 'Bouton', type: 'texte' }, lienSimple('bouton_lien', 'Lien du bouton'),
            { cle: 'liens', libelle: 'Liens', type: 'liste', champs: champsTitreLien, titreElement: (x) => x.texte },
            { cle: 'alignement_hero', libelle: 'Alignement', type: 'boutons', options: [{ value: 'gauche', label: 'Gauche' }, { value: 'centre', label: 'Centre' }] },
        ],
    }),
    def('menu', {
        nom: 'Menu', categorie: 'navigation', icone: 'icon-menu', composant: Menu, description: 'Liens de navigation', motsCles: 'navigation liens',
        defaut: { contenu: { elements: [{ texte: 'Produits', lien: '/shop' }, { texte: 'Boutiques', lien: '/stores' }, { texte: 'Blog', lien: '/blog' }], disposition: 'horizontale' }, style: {}, avance: {} },
        contenu: [
            { cle: 'elements', libelle: 'Liens', type: 'liste', champs: [...champsTitreLien, { cle: 'icone', libelle: 'Icône', type: 'icone' }, { cle: 'nouvel_onglet', libelle: 'Nouvel onglet', type: 'interrupteur' }], titreElement: (x) => x.texte },
            { cle: 'disposition', libelle: 'Disposition', type: 'boutons', options: [{ value: 'horizontale', label: 'Horizontale' }, { value: 'verticale', label: 'Verticale' }] },
            { cle: 'libelle', libelle: 'Nom du menu (accessibilité)', type: 'texte' },
        ],
    }),
    def('recherche', {
        nom: 'Barre de recherche', categorie: 'navigation', icone: 'icon-magnifier', composant: BarreRecherche, description: 'Recherche dans le catalogue', motsCles: 'search',
        defaut: { contenu: { placeholder: 'Que recherchez-vous ?', texte_bouton: 'Rechercher' }, style: {}, avance: {} },
        contenu: [{ cle: 'placeholder', libelle: 'Texte d’invite', type: 'texte' }, { cle: 'texte_bouton', libelle: 'Bouton', type: 'texte' }],
    }),
    def('fil-ariane', {
        nom: 'Fil d’Ariane', categorie: 'navigation', icone: 'icon-chevron-right', composant: FilAriane, description: 'Accueil › Page', motsCles: 'breadcrumb',
        defaut: { contenu: { mode: 'auto' }, style: {}, avance: {} },
        contenu: [
            { cle: 'mode', libelle: 'Contenu', type: 'boutons', options: [{ value: 'auto', label: 'Automatique' }, { value: 'manuel', label: 'Saisi' }] },
            { cle: 'elements', libelle: 'Étapes', type: 'liste', champs: champsTitreLien, si: (c) => c.mode === 'manuel', titreElement: (x) => x.texte },
            { cle: 'pleine_largeur', libelle: 'Pleine largeur', type: 'interrupteur' },
        ],
    }),
    def('newsletter', { nom: 'Inscription aux nouveautés', categorie: 'navigation', icone: 'icon-envelope', composant: Newsletter, description: 'Formulaire e-mail (contacts Zayado)', motsCles: 'newsletter email' }),
    def('atouts', {
        nom: 'Atouts du site', categorie: 'navigation', icone: 'icon-checkmark-circle', composant: Atouts, description: 'Livraison, paiement, retours…', motsCles: 'site features reassurance',
        defaut: { contenu: { atouts: [{ icone: 'icon-rocket', titre: 'Livraison suivie', texte: 'Par chaque boutique' }, { icone: 'icon-credit-card', titre: 'Paiement sécurisé', texte: 'Carte bancaire' }, { icone: 'icon-bubbles', titre: 'Contact direct', texte: 'Avec le vendeur' }] }, style: {}, avance: {} },
        contenu: [{ cle: 'atouts', libelle: 'Atouts', type: 'liste', champs: [{ cle: 'icone', libelle: 'Icône', type: 'icone' }, { cle: 'titre', libelle: 'Titre', type: 'texte' }, { cle: 'texte', libelle: 'Texte', type: 'texte' }], titreElement: (x) => x.titre }],
    }),
    // ── Vitrine Zayado (2026-12-19) : sections éditoriales, textes / images / liens modifiables ──
    ...WIDGETS_ZAYADO,
    // ── Système ──
    def('systeme-module', {
        nom: 'Module métier', categorie: 'systeme', icone: 'icon-lock', composant: ModuleSysteme, systeme: true, description: 'Panier, paiement, liste des produits… (protégé)',
        contenu: (ctx) => OPTIONS_MODULES[ctx?.cle] || [],
    }),
    def('systeme-contenu', {
        nom: 'Contenu de la page (Pages)', categorie: 'systeme', icone: 'icon-file-empty', composant: ContenuPage, systeme: true, description: 'Titre, texte et FAQ gérés dans Pages',
        defaut: { contenu: { afficher_titre: true, afficher_en_bref: true, afficher_faq: true }, style: {}, avance: {} },
        contenu: [{ cle: 'afficher_titre', libelle: 'Afficher le titre', type: 'interrupteur' }, { cle: 'afficher_en_bref', libelle: 'Afficher « En bref »', type: 'interrupteur' }, { cle: 'afficher_faq', libelle: 'Afficher les questions fréquentes', type: 'interrupteur' }],
    }),
];

export const REGISTRE = Object.fromEntries(LISTE.map((d) => [d.type, d]));
export const widgetsDe = (categorie) => LISTE.filter((d) => d.categorie === categorie && d.type !== 'section');
export const definition = (type) => REGISTRE[type];

/** Nouveau nœud d'un type, avec ses réglages par défaut (copie profonde). */
export function nouveauNoeud(type, id) {
    const d = REGISTRE[type];
    const defaut = JSON.parse(JSON.stringify(d?.defaut || { contenu: {}, style: {}, avance: {} }));
    const n = { id, type, settings: defaut };
    if (d?.structure) n.children = [];
    return n;
}

/** Erreurs de validation d'un nœud (affichées dans le panneau ; le backend revalide la structure). */
export function erreursNoeud(n) {
    const d = REGISTRE[n.type];
    return d?.valider ? d.valider(n.settings?.contenu || {}) : [];
}
