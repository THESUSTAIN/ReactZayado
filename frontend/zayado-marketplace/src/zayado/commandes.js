/** Commandes de la marketplace : appels à l'API Zayado (marketplace_commandes_ext). */
import http from '~/services/httpService';

export const ETAPES = { attente_paiement: 'En attente de paiement', a_preparer: 'En préparation', expediee: 'Expédiée', livree: 'Livrée', annulee: 'Annulée', remboursee: 'Remboursée' };

export async function configuration() {
    const { data } = await http.get('/catalogue/configuration');
    return data;
}

export async function creerCommande(lignes, adresse) {
    const { data } = await http.post('/marketplace/commandes', {
        lignes: lignes.map((l) => ({ produit_id: l.id, quantite: l.quantity, ...(l.rendez_vous_id ? { rendez_vous_id: l.rendez_vous_id } : {}) })),
        adresse,
        cgv_acceptees: true,
    });
    return data;
}

export async function mesCommandes() {
    const { data } = await http.get('/marketplace/commandes');
    return data.items;
}

export async function maCommande(id, verifier = false) {
    const { data } = verifier
        ? await http.post(`/marketplace/commandes/${encodeURIComponent(id)}/verifier`)
        : await http.get(`/marketplace/commandes/${encodeURIComponent(id)}`);
    return data;
}

/** Frais de port estimés côté vitrine (le serveur recalcule et fait foi). */
export function estimerFrais(lignes, conf) {
    if (!conf) return 0;
    const parBoutique = {};
    lignes.forEach((l) => {
        if (l.zy_type === 'service') return; // pas d'envoi pour un service
        const b = l.product_store?.slug || '?';
        parBoutique[b] = (parBoutique[b] || 0) + l.total;
    });
    return Object.values(parBoutique).reduce(
        (s, st) => s + (conf.franco != null && st >= conf.franco ? 0 : conf.frais_port || 0),
        0
    );
}
