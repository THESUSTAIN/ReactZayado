'use client';
import React, { useEffect, useState } from 'react';

/** Partage de la page courante (liens officiels de partage, aucune donnée envoyée sans clic). */
const ModuleProductDetailSharing = () => {
    const [url, setUrl] = useState('');
    useEffect(() => setUrl(window.location.href), []);
    if (!url) return null;
    const u = encodeURIComponent(url);
    return (
        <div className="ps-product__sharing" aria-label="Partager ce produit">
            <a className="facebook" href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer" aria-label="Partager sur Facebook">
                <i className="fa fa-facebook" />
            </a>
            <a className="linkedin" href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener noreferrer" aria-label="Partager sur LinkedIn">
                <i className="fa fa-linkedin" />
            </a>
            <a className="google" href={`mailto:?body=${u}`} aria-label="Partager par e-mail">
                <i className="fa fa-envelope" />
            </a>
        </div>
    );
};

export default ModuleProductDetailSharing;
