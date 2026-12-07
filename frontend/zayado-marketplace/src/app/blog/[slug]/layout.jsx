import { metadonneesCms } from '~/zayado/cms/seo';

export async function generateMetadata({ params }) {
    const { slug } = await params;
    return metadonneesCms('articles', slug, `/blog/${slug}`);
}

export default function Layout({ children }) {
    return children;
}
