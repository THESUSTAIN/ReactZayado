import '~/espace-pro/admin/martfury-admin.scss';
import CadreAdmin from '~/espace-pro/admin/CadreAdmin';

export const metadata = { title: 'Administration | Zayado Marketplace', robots: { index: false, follow: false } };

/**
 * Administration de la Marketplace (/espace-admin/*) : un seul cadre (barre latérale, garde ADMIN Marketplace)
 * partagé par toutes les sous-pages. Chaque API revérifie le rôle côté serveur.
 */
export default function Layout({ children }) {
    return <CadreAdmin>{children}</CadreAdmin>;
}
