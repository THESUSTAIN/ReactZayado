'use client';
/**
 * Menu latéral des espaces pro (vendeur, admin) — repris de Zayado App (modèle « Cours ») :
 * barre flottante navy, onglet actif doré, carte utilisateur, tiroir mobile.
 * Pied de menu : bascule de profil (tableaux de bord activés par le serveur), profil, retour vitrine, thème, déconnexion.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, LayoutDashboard, LogOut, Menu, Moon, ShieldCheck, ShoppingBag, Store, Sun, UserRound, X } from 'lucide-react';
import { useThemePro } from '~/espace-pro/lib/themePro';
import { deconnexion } from '~/zayado/compte';
import { reset } from '~/redux/features/userSlide';

const LIBELLE_PROFIL = { admin: 'Administrateur', vendeur: 'Vendeur', client: 'Client' };
const ICONE_PROFIL = { client: ShoppingBag, vendeur: Store, admin: ShieldCheck };

export function SideMenuPro({ titre, sousTitre, items, actif, onChange, iconesGroupes, profil }) {
    const router = useRouter();
    const dispatch = useDispatch();
    const { email, tableauxDeBord = [] } = useSelector(({ user }) => user);
    const [theme, basculerTheme] = useThemePro();
    const [ouvert, setOuvert] = useState(false);
    const [groupesReplies, setGroupesReplies] = useState([]);
    const basculerGroupe = (gr) => setGroupesReplies((l) => (l.includes(gr) ? l.filter((x) => x !== gr) : [...l, gr]));

    const nomAffiche = email ? email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';
    const initiales = nomAffiche.split(' ').map((p) => p[0]).slice(0, 2).join('') || 'Z';
    const autres = tableauxDeBord.filter((t) => t.profil !== profil && t.espace === 'marketplace');

    const choisir = (key) => {
        onChange(key);
        setOuvert(false);
    };
    const quitter = () => {
        deconnexion();
        dispatch(reset());
        router.push('/');
    };

    const contenu = (
        <>
            <div className="flex items-center gap-3 px-3 pb-6">
                <img src="/static/img/logo-app.png" alt="Zayado" className="h-10 w-10 object-contain" />
                <div className="min-w-0">
                    <p className="truncate font-display text-[15px] font-bold text-white">{titre}</p>
                    <p className="truncate text-[10px] leading-tight text-white/45">{sousTitre}</p>
                </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-2" aria-label={titre}>
                {items.map((it, i) => {
                    const isActive = actif === it.key;
                    const nouveauGroupe = it.groupe && it.groupe !== items[i - 1]?.groupe;
                    const replie = it.groupe && groupesReplies.includes(it.groupe) && !isActive;
                    return (
                        <React.Fragment key={it.key}>
                            {nouveauGroupe && (
                                <button
                                    type="button"
                                    onClick={() => basculerGroupe(it.groupe)}
                                    className="flex w-full items-center justify-between px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40 hover:text-white/70"
                                    data-testid={`pro-groupe-${it.groupe}`}>
                                    <span className="flex items-center gap-2">
                                        {iconesGroupes?.[it.groupe] ? (
                                            <span className="flex h-4 w-4 items-center justify-center text-[#DEC2A3]">{iconesGroupes[it.groupe]}</span>
                                        ) : null}
                                        {it.groupe}
                                    </span>
                                    <span>{groupesReplies.includes(it.groupe) ? '+' : '−'}</span>
                                </button>
                            )}
                            {!replie && (
                                <button
                                    type="button"
                                    onClick={() => choisir(it.key)}
                                    data-testid={`pro-menu-${it.key}`}
                                    className="pro-nav-item"
                                    aria-current={isActive ? 'page' : undefined}
                                    data-active={isActive ? 'true' : 'false'}>
                                    <span className="flex h-5 w-5 items-center justify-center">{it.icon}</span>
                                    <span className="flex-1 text-left text-sm">{it.label}</span>
                                    {it.badge != null && it.badge > 0 && (
                                        <span className="rounded-full bg-[#C1272D] px-2 py-0.5 text-[10px] font-bold text-white">{it.badge}</span>
                                    )}
                                </button>
                            )}
                        </React.Fragment>
                    );
                })}
            </nav>

            <div className="mt-2 space-y-1 px-2 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                {email && (
                    <div className="flex items-center gap-3 px-2 py-2" data-testid="pro-menu-user">
                        <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold"
                            style={{ background: 'linear-gradient(135deg,#C9A96A,#DEC2A3)', color: '#1F2A44' }}>
                            {initiales}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold" style={{ color: '#EDF2FF' }}>{nomAffiche}</div>
                            <div className="text-xs" style={{ color: '#DEC2A3' }}>{LIBELLE_PROFIL[profil] || ''}</div>
                        </div>
                    </div>
                )}
                {autres.map((t) => {
                    const Icone = ICONE_PROFIL[t.profil] || LayoutDashboard;
                    return (
                        <Link key={t.profil} href={t.chemin} className="pro-nav-item w-full" data-testid={`pro-profil-${t.profil}`}>
                            <Icone size={18} />
                            <span className="text-sm">Espace {t.libelle.toLowerCase()}</span>
                        </Link>
                    );
                })}
                <Link href="/account/user-information" className="pro-nav-item w-full" data-testid="pro-menu-profil">
                    <UserRound size={18} />
                    <span className="text-sm">Mon profil</span>
                </Link>
                <Link href="/" className="pro-nav-item w-full" data-testid="pro-menu-retour">
                    <ArrowLeft size={18} />
                    <span className="text-sm">Retour à la Marketplace</span>
                </Link>
                <button type="button" onClick={basculerTheme} data-testid="pro-theme" className="pro-nav-item w-full">
                    {theme === 'clair' ? <Moon size={18} /> : <Sun size={18} />}
                    <span className="text-sm">{theme === 'clair' ? 'Mode sombre' : 'Mode clair'}</span>
                </button>
                <button type="button" onClick={quitter} data-testid="pro-menu-logout" className="pro-nav-item w-full">
                    <LogOut size={18} />
                    <span className="text-sm">Déconnexion</span>
                </button>
            </div>
        </>
    );

    return (
        <>
            <div
                className="pro-entete-mobile sticky top-0 z-30 flex items-center gap-2.5 border-b border-white/10 px-4 py-3 lg:hidden"
                style={{ background: 'linear-gradient(180deg,#294174,#12224a)' }}
                data-testid="side-menu-pro-mobile">
                <button
                    type="button"
                    onClick={() => setOuvert(true)}
                    aria-label="Ouvrir le menu"
                    data-testid="pro-menu-burger"
                    className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/10">
                    <Menu size={20} />
                </button>
                <img src="/static/img/logo-app.png" alt="Zayado" className="h-8 w-8 object-contain" />
                <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[14px] font-bold text-white">{titre}</p>
                    <p className="truncate text-[10px] leading-tight text-white/45">{sousTitre}</p>
                </div>
            </div>

            {ouvert && (
                <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOuvert(false)} style={{ background: 'rgba(0,0,0,0.5)' }} data-testid="pro-menu-overlay">
                    <aside className="pro-sidebar relative flex h-full w-[264px] flex-col py-6" onClick={(e) => e.stopPropagation()} data-testid="pro-menu-drawer">
                        <button
                            type="button"
                            onClick={() => setOuvert(false)}
                            aria-label="Fermer le menu"
                            data-testid="pro-menu-close"
                            className="absolute right-3 top-3 rounded-lg p-1.5 text-white/70 transition hover:bg-white/10">
                            <X size={18} />
                        </button>
                        {contenu}
                    </aside>
                </div>
            )}

            <aside
                className="pro-sidebar fixed left-3 top-3 z-30 hidden h-[calc(100vh-24px)] w-[264px] flex-col py-6 lg:flex"
                style={{ borderRadius: 24 }}
                data-testid="side-menu-pro">
                {contenu}
            </aside>
        </>
    );
}
