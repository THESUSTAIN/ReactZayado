import getHeadData, {
    generatePageMetadata,
} from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/blog'));

export default function BlogLayout({ children }) {
    return children;
}
