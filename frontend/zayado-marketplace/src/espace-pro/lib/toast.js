'use client';
/** Notifications des espaces pro : même interface que « sonner » (Zayado App), rendue par les messages antd de la vitrine. */
import { message } from 'antd';

const texte = (m, o) => (o && o.description ? `${m} — ${o.description}` : m);

export const toast = {
    success: (m, o) => message.success(texte(m, o)),
    error: (m, o) => message.error(texte(m, o), 6),
    info: (m, o) => message.info(texte(m, o)),
    warning: (m, o) => message.warning(texte(m, o)),
};
