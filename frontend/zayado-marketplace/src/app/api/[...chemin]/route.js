/**
 * Relais /api → backend Zayado (équivalent du relais nginx des autres interfaces).
 * L'adresse du backend est lue À L'EXÉCUTION (BACKEND_URL), pas figée au build :
 * même image en local, en recette et en production.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ENTETES_RETIREES = new Set([
    'host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection',
    'te', 'trailer', 'content-length', 'accept-encoding',
]);

function cible(request, chemin) {
    const base = (process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '');
    const { search } = new URL(request.url);
    return `${base}/api/${chemin.map(encodeURIComponent).join('/')}${search}`;
}

async function relayer(request, { params }) {
    const { chemin = [] } = await params;
    const entetes = new Headers();
    request.headers.forEach((v, k) => {
        if (!ENTETES_RETIREES.has(k.toLowerCase())) entetes.set(k, v);
    });
    const hote = request.headers.get('host');
    if (hote) {
        entetes.set('x-forwarded-host', hote);
        entetes.set('x-forwarded-proto', request.headers.get('x-forwarded-proto') || 'https');
    }
    const avecCorps = !['GET', 'HEAD'].includes(request.method);
    let reponse;
    try {
        reponse = await fetch(cible(request, chemin), {
            method: request.method,
            headers: entetes,
            body: avecCorps ? await request.arrayBuffer() : undefined,
            redirect: 'manual',
            cache: 'no-store',
        });
    } catch {
        return Response.json({ detail: 'Service momentanément indisponible. Réessayez dans un instant.' }, { status: 502 });
    }
    const sortie = new Headers();
    reponse.headers.forEach((v, k) => {
        if (!ENTETES_RETIREES.has(k.toLowerCase()) && k.toLowerCase() !== 'content-encoding') sortie.set(k, v);
    });
    return new Response(reponse.body, { status: reponse.status, headers: sortie });
}

export const GET = relayer;
export const POST = relayer;
export const PUT = relayer;
export const PATCH = relayer;
export const DELETE = relayer;
export const HEAD = relayer;
