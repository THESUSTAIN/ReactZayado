import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/vendor/become-a-vendor'));

export default function Layout({ children }) {
    return children;
}
