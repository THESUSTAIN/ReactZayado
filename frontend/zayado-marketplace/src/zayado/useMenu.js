'use client';
import { useSite } from '~/page-builder/rendu/Site';
import { MENU_PRINCIPAL, menuDepuisReglages } from '~/zayado/navigation';

/** Menu principal : celui des Paramètres du site (Page Builder) s'il est publié, sinon celui du code. */
export default function useMenu() {
    const menu = menuDepuisReglages(useSite().entete?.menu);
    return menu.length ? menu : MENU_PRINCIPAL;
}
