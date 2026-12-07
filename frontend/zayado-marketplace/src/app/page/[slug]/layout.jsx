import { metadonneesCms } from '~/zayado/cms/seo';

export async function generateMetadata({ params }) {
    const { slug } = await params;
    return metadonneesCms('pages', slug, `/page/${slug}`);
}

export default function Layout({ children }) {
    return children;
}
