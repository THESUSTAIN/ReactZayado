import getHeadData, {
    generatePageMetadata,
} from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/shop'));

export default function ShopLayout({ children }) {
    return children;
}
