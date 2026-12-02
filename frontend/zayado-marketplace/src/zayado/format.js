const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** 24.9 → « 24,90 € ». Chaîne vide si le montant est absent ou illisible. */
export function prix(montant) {
    const n = Number(montant);
    return Number.isFinite(n) ? EUROS.format(n) : '';
}

export function pluriel(n, un, plusieurs) {
    return `${n} ${n > 1 ? plusieurs : un}`;
}
