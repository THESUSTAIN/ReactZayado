/**
 * Invalidation du cache des mises en page publiées (étiquette « page-builder ») juste après une publication.
 * Réservé aux administrateurs de la Marketplace : le jeton reçu est revérifié par le backend
 * (GET /api/admin/marketplace/builder/pages répond 200 aux seuls ADMIN Marketplace).
 */
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { ETIQUETTE } from '~/page-builder/serveur';

const API = `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`;

export async function POST(request) {
    const auth = request.headers.get('authorization') || '';
    if (!/^Bearer [\w.-]+$/.test(auth)) return NextResponse.json({ detail: 'Connexion requise.' }, { status: 401 });
    try {
        const r = await fetch(`${API}/admin/marketplace/builder/pages`, { headers: { Authorization: auth }, cache: 'no-store' });
        if (!r.ok) return NextResponse.json({ detail: 'Réservé aux administrateurs de la Marketplace.' }, { status: r.status === 401 ? 401 : 403 });
    } catch {
        return NextResponse.json({ detail: 'API indisponible.' }, { status: 502 });
    }
    revalidateTag(ETIQUETTE);
    return NextResponse.json({ ok: true });
}
