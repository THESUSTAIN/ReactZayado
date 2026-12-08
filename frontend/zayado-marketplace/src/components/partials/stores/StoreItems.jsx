'use client';
import React, { useEffect, useMemo } from 'react';
import StoreDefault from '~/components/elements/stores/StoreDefault';
import useStores from '~/hooks/useStores';

// colonnes : réglage du Page Builder (2, 3 ou 4 par ligne) ; 3 par défaut, comme avant.
const CLASSES = {
    2: 'col-xl-6 col-lg-6 col-md-6 col-sm-6 col-12 ',
    3: 'col-xl-4 col-lg-4 col-md-6 col-sm-6 col-12 ',
    4: 'col-xl-3 col-lg-4 col-md-6 col-sm-6 col-12 ',
};

const StoreItems = ({ recherche = '', colonnes = 3 }) => {
    const { loading, stores, getStores } = useStores();
    useEffect(() => {
        getStores(recherche ? { filters: { title: { $contains: recherche } } } : {});
    }, [recherche, getStores]);

    // Views

    const storesContent = useMemo(() => {
        if (loading) return <p>Chargement…</p>;
        else {
            if (stores?.length === 0) {
                return <p>Aucune boutique ne correspond.</p>;
            }
            return stores?.map((item) => (
                <div
                    className={CLASSES[colonnes] || CLASSES[3]}
                    key={item.slug}>
                    <StoreDefault source={item} />
                </div>
            ));
        }
    }, [stores, loading, colonnes]);

    return <div className="ps-stores-items row">{storesContent}</div>;
};

export default StoreItems;
