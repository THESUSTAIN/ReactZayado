'use client';
import React from 'react';

// Carte verre dépoli léger (reprise de Zayado App). `gold` ajoute une bordure or subtile.
export function GlassCard({ className = '', gold = false, children, ...props }) {
    return (
        <div
            className={[
                'glass relative min-w-0 overflow-hidden rounded-[18px] p-5 shadow-[0_16px_36px_-24px_rgba(3,10,24,0.95)] transition-colors duration-300 sm:p-6',
                gold ? 'glass-gold' : '',
                className,
            ].filter(Boolean).join(' ')}
            {...props}>
            {children}
        </div>
    );
}
