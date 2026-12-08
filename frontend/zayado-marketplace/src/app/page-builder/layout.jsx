import '~/espace-pro/admin/martfury-admin.scss';
import '~/page-builder/editeur/editeur.scss';
import GardeEspace from '~/zayado/GardeEspace';

export const metadata = { title: 'Page Builder | Zayado Marketplace', robots: { index: false, follow: false } };

/**
 * Espace de travail du Page Builder : plein écran, hors du cadre de /espace-admin (son propre espace), réservé aux
 * administrateurs de la Marketplace (garde d'affichage ; chaque appel d'API est revérifié par le serveur).
 */
export default function Layout({ children }) {
    return <GardeEspace espace="admin">{children}</GardeEspace>;
}
