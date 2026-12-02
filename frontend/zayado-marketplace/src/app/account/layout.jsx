import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/account'));

export default function Layout({ children }) {
    return children;
}
