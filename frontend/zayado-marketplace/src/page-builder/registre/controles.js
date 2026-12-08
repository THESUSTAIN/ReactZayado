/**
 * Contrôles des panneaux de réglages (onglets Contenu, Style, Avancé).
 * Un contrôle : { cle, libelle, type, options?, responsive?, min?, max?, pas?, unite?, champs?, si?, aide? }.
 * Types : texte, zone, code, nombre, curseur, choix, boutons, alignement, interrupteur, couleur, image, lien,
 *         date, icone, dimensions, liste (éléments répétables : champs[]), produits (sélection de fiches).
 * Les styles communs ci-dessous s'ajoutent à ceux propres à chaque widget ; le générateur CSS (noyau/css.js) les lit.
 */
export const POLICES = [
    { value: '', label: 'Police du site' },
    { value: 'Work Sans', label: 'Work Sans' },
    { value: 'Arial', label: 'Arial' },
    { value: 'Georgia', label: 'Georgia' },
    { value: 'Verdana', label: 'Verdana' },
    { value: 'Trebuchet MS', label: 'Trebuchet MS' },
    { value: 'Courier New', label: 'Courier New' },
];
export const GRAISSES = ['', '300', '400', '500', '600', '700', '800'].map((v) => ({ value: v, label: v || 'Par défaut' }));
export const ANIMATIONS = [
    { value: '', label: 'Aucune' },
    { value: 'fondu', label: 'Fondu' },
    { value: 'glisser-haut', label: 'Glisser vers le haut' },
    { value: 'glisser-bas', label: 'Glisser vers le bas' },
    { value: 'glisser-gauche', label: 'Glisser depuis la gauche' },
    { value: 'glisser-droite', label: 'Glisser depuis la droite' },
    { value: 'zoom', label: 'Zoom' },
    { value: 'rebond', label: 'Rebond' },
];

export const GROUPES_STYLE = [
    {
        titre: 'Typographie',
        controles: [
            { cle: 'couleur_texte', libelle: 'Couleur du texte', type: 'couleur' },
            { cle: 'police_famille', libelle: 'Police', type: 'choix', options: POLICES },
            { cle: 'police_taille', libelle: 'Taille (px)', type: 'nombre', responsive: true, min: 8, max: 120 },
            { cle: 'police_graisse', libelle: 'Graisse', type: 'choix', options: GRAISSES },
            { cle: 'hauteur_ligne', libelle: 'Hauteur de ligne', type: 'nombre', responsive: true, min: 0.8, max: 3, pas: 0.1 },
            { cle: 'espacement_lettres', libelle: 'Espacement des lettres (px)', type: 'nombre', min: -3, max: 20, pas: 0.5 },
            {
                cle: 'transformation', libelle: 'Casse', type: 'choix',
                options: [{ value: '', label: 'Normale' }, { value: 'uppercase', label: 'MAJUSCULES' }, { value: 'lowercase', label: 'minuscules' }, { value: 'capitalize', label: 'Première Lettre' }],
            },
            { cle: 'alignement', libelle: 'Alignement', type: 'alignement', responsive: true },
        ],
    },
    {
        titre: 'Fond',
        controles: [
            {
                cle: 'fond_type', libelle: 'Type de fond', type: 'boutons',
                options: [{ value: '', label: 'Aucun' }, { value: 'couleur', label: 'Couleur' }, { value: 'degrade', label: 'Dégradé' }, { value: 'image', label: 'Image' }],
            },
            { cle: 'couleur_fond', libelle: 'Couleur de fond', type: 'couleur', si: (s) => s.fond_type === 'couleur' },
            { cle: 'degrade_couleur1', libelle: 'Couleur 1', type: 'couleur', si: (s) => s.fond_type === 'degrade' },
            { cle: 'degrade_couleur2', libelle: 'Couleur 2', type: 'couleur', si: (s) => s.fond_type === 'degrade' },
            { cle: 'degrade_angle', libelle: 'Angle (°)', type: 'curseur', min: 0, max: 360, si: (s) => s.fond_type === 'degrade' },
            { cle: 'image_fond', libelle: 'Image de fond', type: 'image', si: (s) => s.fond_type === 'image' },
            {
                cle: 'fond_taille', libelle: 'Taille de l’image', type: 'choix', si: (s) => s.fond_type === 'image',
                options: [{ value: 'cover', label: 'Couvrir' }, { value: 'contain', label: 'Contenir' }, { value: 'auto', label: 'Taille réelle' }],
            },
            {
                cle: 'fond_position', libelle: 'Position', type: 'choix', si: (s) => s.fond_type === 'image',
                options: ['center', 'top', 'bottom', 'left', 'right'].map((v) => ({ value: v, label: { center: 'Centre', top: 'Haut', bottom: 'Bas', left: 'Gauche', right: 'Droite' }[v] })),
            },
        ],
    },
    {
        titre: 'Bordure et ombre',
        controles: [
            { cle: 'bordure_largeur', libelle: 'Épaisseur de bordure (px)', type: 'nombre', min: 0, max: 30 },
            {
                cle: 'bordure_style', libelle: 'Style de bordure', type: 'choix', si: (s) => Number(s.bordure_largeur) > 0,
                options: [{ value: 'solid', label: 'Pleine' }, { value: 'dashed', label: 'Tirets' }, { value: 'dotted', label: 'Pointillés' }, { value: 'double', label: 'Double' }],
            },
            { cle: 'couleur_bordure', libelle: 'Couleur de bordure', type: 'couleur', si: (s) => Number(s.bordure_largeur) > 0 },
            { cle: 'arrondi', libelle: 'Arrondi (px)', type: 'curseur', min: 0, max: 100 },
            {
                cle: 'ombre', libelle: 'Ombre', type: 'choix',
                options: [{ value: '', label: 'Aucune' }, { value: 'legere', label: 'Légère' }, { value: 'moyenne', label: 'Moyenne' }, { value: 'forte', label: 'Forte' }],
            },
        ],
    },
    {
        titre: 'Dimensions',
        controles: [
            { cle: 'largeur', libelle: 'Largeur (%)', type: 'curseur', responsive: true, min: 5, max: 100 },
            { cle: 'largeur_max', libelle: 'Largeur maximale (px)', type: 'nombre', min: 0, max: 3000 },
            { cle: 'hauteur_min', libelle: 'Hauteur minimale (px)', type: 'nombre', responsive: true, min: 0, max: 2000 },
            { cle: 'opacite', libelle: 'Opacité', type: 'curseur', min: 0, max: 1, pas: 0.05 },
        ],
    },
];

export const GROUPES_AVANCE = [
    {
        titre: 'Marges et espacements',
        controles: [
            { cle: 'marge', libelle: 'Marge extérieure (px)', type: 'dimensions', responsive: true },
            { cle: 'padding', libelle: 'Marge intérieure (padding, px)', type: 'dimensions', responsive: true },
        ],
    },
    {
        titre: 'Position',
        controles: [
            { cle: 'z_index', libelle: 'Z-index', type: 'nombre', min: -10, max: 9999 },
            { cle: 'position', libelle: 'Position', type: 'choix', options: [{ value: '', label: 'Par défaut' }, { value: 'relative', label: 'Relative' }] },
            { cle: 'ordre', libelle: 'Ordre d’affichage', type: 'nombre', responsive: true, min: -20, max: 20, aide: 'Ordre de l’élément parmi ses voisins (utile pour réordonner sur mobile).' },
        ],
    },
    {
        titre: 'Visibilité responsive',
        controles: [
            { cle: 'masquer_d', libelle: 'Masquer sur ordinateur', type: 'interrupteur' },
            { cle: 'masquer_t', libelle: 'Masquer sur tablette', type: 'interrupteur' },
            { cle: 'masquer_m', libelle: 'Masquer sur mobile', type: 'interrupteur' },
        ],
    },
    {
        titre: 'Animation',
        controles: [
            { cle: 'animation', libelle: 'Animation d’entrée', type: 'choix', options: ANIMATIONS },
            { cle: 'animation_delai', libelle: 'Délai (ms)', type: 'nombre', min: 0, max: 5000, pas: 100, si: (a) => !!a.animation },
        ],
    },
    {
        titre: 'Conditions d’affichage',
        controles: [
            {
                cle: 'condition_connexion', libelle: 'Visiteurs', type: 'choix',
                options: [{ value: '', label: 'Tout le monde' }, { value: 'connectes', label: 'Clients connectés seulement' }, { value: 'visiteurs', label: 'Visiteurs non connectés seulement' }],
            },
            { cle: 'condition_debut', libelle: 'Afficher à partir du', type: 'date' },
            { cle: 'condition_fin', libelle: 'Afficher jusqu’au', type: 'date' },
        ],
    },
    {
        titre: 'CSS',
        controles: [
            { cle: 'css_id', libelle: 'Identifiant CSS', type: 'texte', aide: 'Lettres, chiffres, « - » et « _ ».' },
            { cle: 'classes', libelle: 'Classes CSS', type: 'texte', aide: 'Séparées par des espaces.' },
            { cle: 'css', libelle: 'CSS personnalisé', type: 'code', aide: '« selector » désigne cet élément (ex. selector h2 { color: #294174 }). @import, expression() et javascript: sont refusés.' },
        ],
    },
];

/** Options communes des widgets de liste (produits, articles, boutiques, services). */
export const controlesListe = ({ sources, modeles, pagination = true, defautNombre = 8 }) => [
    { cle: 'titre', libelle: 'Titre de la section', type: 'texte' },
    { cle: 'source', libelle: 'Source', type: 'choix', options: sources },
    {
        cle: 'affichage', libelle: 'Affichage', type: 'boutons',
        options: [{ value: 'grille', label: 'Grille' }, { value: 'liste', label: 'Liste' }, { value: 'commutable', label: 'Au choix du visiteur' }, ...(modeles?.carrousel ? [{ value: 'carrousel', label: 'Carrousel' }] : [])],
    },
    ...(modeles?.cartes ? [{ cle: 'modele', libelle: 'Modèle de carte (Martfury)', type: 'choix', options: modeles.cartes }] : []),
    { cle: 'nombre', libelle: 'Nombre d’éléments', type: 'curseur', min: 2, max: 12, defaut: defautNombre },
    { cle: 'colonnes', libelle: 'Colonnes', type: 'curseur', min: 1, max: 6, responsive: true, si: (c) => c.affichage !== 'liste' },
    ...(pagination
        ? [{
            cle: 'chargement', libelle: 'Chargement de la suite', type: 'boutons',
            options: [{ value: '', label: 'Aucun' }, { value: 'voir-plus', label: '« Voir plus »' }, { value: 'pagination', label: 'Pagination « Suivant »' }],
        }]
        : []),
    { cle: 'lien_tout', libelle: 'Lien « Tout voir »', type: 'lien' },
];
