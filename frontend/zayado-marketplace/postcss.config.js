/**
 * PostCSS de la vitrine. Tailwind 4 ne sert qu'aux espaces pro (src/espace-pro/espace-pro.css),
 * confinés à .zy-pro par ./postcss/portee-zy-pro.js ; les SCSS Martfury passent sans changement.
 */
module.exports = {
    plugins: {
        '@tailwindcss/postcss': {},
        './postcss/portee-zy-pro.js': {},
    },
};
