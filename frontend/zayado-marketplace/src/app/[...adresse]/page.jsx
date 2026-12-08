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
import { FournisseurMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import { lireMiseEnPage } from '~/page-builder/serveur';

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
    // Mise en page visuelle PUBLIÉE (Page Builder) : celle de la page (même identifiant que dans Pages), ou le
    // gabarit commun des articles. Titre, adresse, contenu, SEO et GEO restent ceux de la rubrique Pages / Blog.
    const cle = c.type === 'page' ? `page:${c.id}` : 'vitrine:article';
    const doc = await lireMiseEnPage(c.type === 'page' ? { slug: c.slug } : { cle });
    return (
        <FournisseurMiseEnPage cle={cle} doc={doc} nomPage={c.titre}>
            {donneesStructurees(c).map((g, i) => (
                // eslint-disable-next-line react/no-danger
                <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonDansScript(g) }} />
            ))}
            <VueContenu c={c} />
        </FournisseurMiseEnPage>
    );
}
