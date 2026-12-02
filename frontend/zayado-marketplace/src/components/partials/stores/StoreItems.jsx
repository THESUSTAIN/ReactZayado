'use client';
import React, { useEffect, useMemo } from 'react';
import StoreDefault from '~/components/elements/stores/StoreDefault';
import useStores from '~/hooks/useStores';

const StoreItems = ({ recherche = '' }) => {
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
                    className="col-xl-4 col-lg-4 col-md-6 col-sm-6 col-12 "
                    key={item.slug}>
                    <StoreDefault source={item} />
                </div>
            ));
        }
    }, [stores, loading]);

    return <div className="ps-stores-items row">{storesContent}</div>;
};

export default StoreItems;
