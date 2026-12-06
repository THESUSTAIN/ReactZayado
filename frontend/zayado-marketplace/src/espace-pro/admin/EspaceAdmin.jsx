'use client';
/**
 * Espace administrateur de la Marketplace (/espace-admin) — module indépendant de la vitrine.
 * Étape 1 (unification des routes) : cadre, garde et tableau de bord chiffré (GET /api/admin/marketplace/synthese).
 * Les modules Entités, CMS et Page Builder s'ajoutent ici aux étapes suivantes ; en attendant, les écrans
 * d'administration existants restent dans Zayado Admin (bouton « Administration actuelle »).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, ExternalLink, LayoutDashboard, Loader2, Package, RefreshCw, ShieldCheck, ShoppingBag, Store, Users } from 'lucide-react';
import { CadrePro } from '~/espace-pro/composants/CadrePro';
import { GlassCard } from '~/espace-pro/composants/GlassCard';
import { SideMenuPro } from '~/espace-pro/composants/SideMenuPro';
import { call } from '~/espace-pro/lib/api';
import { toast } from '~/espace-pro/lib/toast';
import { BoutonEspace } from '~/zayado/acces';

const euros = (n) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const somme = (o) => Object.values(o || {}).reduce((s, n) => s + (Number(n) || 0), 0);

function Kpi({ icone, label, valeur, sous, testid }) {
    return (
        <GlassCard className="space-y-1" data-testid={testid}>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-offwhite/60">
                {icone}
                {label}
            </div>
            <p className="font-display text-2xl font-bold text-offwhite">{valeur}</p>
            {sous ? <p className="text-xs text-offwhite/55">{sous}</p> : null}
        </GlassCard>
    );
}

function TableauDeBord() {
    const [s, setS] = useState(null);
    const charger = useCallback(() => {
        setS(null);
        call('/admin/marketplace/synthese')
            .then(setS)
            .catch((e) => {
                toast.error(e.message);
                setS(false);
            });
    }, []);
    useEffect(() => {
        charger();
    }, [charger]);

    if (s === null) return <Loader2 className="animate-spin text-gold" />;
    if (s === false) return <p className="text-sm text-offwhite/70">Les chiffres ne sont pas disponibles pour le moment.</p>;
    const produits = s.offre.produit || {};
    const services = s.offre.service || {};
    return (
        <div className="space-y-4" data-testid="admin-synthese">
            <div className="flex items-center justify-between">
                <h2 className="m-0 font-display text-base font-semibold text-offwhite">Vue d'ensemble</h2>
                <button type="button" onClick={charger} className="inline-flex items-center gap-1 text-xs text-offwhite/70 hover:text-offwhite" data-testid="admin-synthese-rafraichir">
                    <RefreshCw size={12} /> Actualiser
                </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Kpi testid="admin-kpi-comptes" icone={<Users size={14} />} label="Comptes Marketplace" valeur={s.comptes.total}
                    sous={`${s.comptes.clients} client(s) actif(s) · ${s.comptes.admins} admin(s)`} />
                <Kpi testid="admin-kpi-vendeurs" icone={<Store size={14} />} label="Vendeurs actifs" valeur={s.vendeurs.actif}
                    sous={`${s.vendeurs.demande} demande(s) à traiter · ${s.vendeurs.suspendu + s.vendeurs.revoque} suspendu(s) ou retiré(s)`} />
                <Kpi testid="admin-kpi-boutiques" icone={<Store size={14} />} label="Boutiques" valeur={somme(s.boutiques)}
                    sous={`${s.boutiques.active || 0} active(s) · ${s.boutiques.suspendue || 0} suspendue(s)`} />
                <Kpi testid="admin-kpi-offre" icone={<Package size={14} />} label="Produits et services en ligne"
                    valeur={(produits.publie || 0) + (services.publie || 0)}
                    sous={`${(produits.en_attente || 0) + (services.en_attente || 0)} fiche(s) en vérification`} />
                <Kpi testid="admin-kpi-commandes" icone={<ShoppingBag size={14} />} label="Commandes payées" valeur={s.commandes.payees}
                    sous={`${euros(s.commandes.chiffre_affaires)} encaissés · ${s.commandes.a_preparer} à préparer`} />
                <Kpi testid="admin-kpi-rdv" icone={<CalendarClock size={14} />} label="Rendez-vous à venir (30 j)" valeur={s.rendez_vous.a_venir_30j} />
            </div>
            <GlassCard className="space-y-2">
                <p className="m-0 text-sm text-offwhite/80">
                    La gestion détaillée (utilisateurs, boutiques, commandes, portefeuilles, rendez-vous), le CMS et le constructeur
                    de pages arrivent dans cet espace étape par étape. D'ici là, les écrans d'administration Marketplace existants
                    restent disponibles dans Zayado Admin.
                </p>
                <BoutonEspace espace="admin" chemin="/?onglet=marketplace" className="inline-flex items-center gap-1 rounded-xl bg-gold px-3 py-2 text-xs font-semibold text-navy-900" testid="admin-ouvrir-zayado-admin">
                    <ExternalLink size={12} /> Administration actuelle (Zayado Admin)
                </BoutonEspace>
            </GlassCard>
        </div>
    );
}

export default function EspaceAdmin() {
    const items = [{ key: 'tableau', label: 'Tableau de bord', icon: <LayoutDashboard size={16} /> }];
    return (
        <CadrePro
            titre="Administration Marketplace"
            icone={<ShieldCheck size={18} className="text-gold" />}
            testid="admin-root"
            largeur="max-w-6xl"
            menu={<SideMenuPro titre="Administration" sousTitre="Marketplace Zayado" items={items} actif="tableau" onChange={() => {}} profil="admin" />}>
            <TableauDeBord />
        </CadrePro>
    );
}
