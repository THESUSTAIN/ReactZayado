/**
 * Pages et articles du CMS servis à la racine de la vitrine : « /{adresse} », adresse choisie dans /espace-admin.
 * Rendu côté serveur (contenu présent dans le HTML pour les moteurs et les assistants IA), données structurées
 * JSON-LD ; ancienne adresse → redirection permanente ; page système fonctionnelle → sa route de la vitrine.
 * Les routes existantes de la vitrine (/shop, /account…) passent avant cette route ; le backend refuse ces adresses.
 */
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { ROUTES_SYSTEME } from '~/zayado/cms/adresses';
import { donneesStructurees, jsonDansScript, lireAdresse, metadonneesContenu } from '~/zayado/cms/seo';
import VueContenu from '~/zayado/cms/VueContenu';

const chemin = (adresse) => (adresse || []).map((s) => decodeURIComponent(s)).join('/');

export async function generateMetadata({ params }) {
    const { adresse } = await params;
    return metadonneesContenu(await lireAdresse(chemin(adresse)));
}

export default async function ContenuCms({ params }) {
    const { adresse } = await params;
    const c = await lireAdresse(chemin(adresse));
    if (!c) notFound();
    if (c.redirection) permanentRedirect(c.redirection);
    if (c.type === 'page' && c.systeme && ROUTES_SYSTEME[c.slug]) redirect(ROUTES_SYSTEME[c.slug]);
    return (
        <>
            {donneesStructurees(c).map((g, i) => (
                // eslint-disable-next-line react/no-danger
                <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonDansScript(g) }} />
            ))}
            <VueContenu c={c} />
        </>
    );
}
