import React, { useEffect, useMemo } from 'react';
import DefaultMenu from '~/components/elements/menu/DefaultMenu';
import useProducCategory from '~/hooks/useProducCategory';

/** « Rayons » : construit depuis le catalogue réel, pas depuis une liste figée. */
const MenuCategoriesDropdown = () => {
    const { categories, getCategories } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    const source = useMemo(
        () => [
            { text: 'Tous les produits', url: '/shop' },
            ...categories.map((c) => ({ text: c.title, url: `/category/${c.slug}` })),
        ],
        [categories]
    );
    return (
        <div className="menu--product-categories">
            <div className="menu__toggle">
                <i className="icon-menu" />
                <span>Rayons</span>
            </div>
            <div className="menu__content">
                <DefaultMenu source={source} className="menu--dropdown" />
            </div>
        </div>
    );
};

export default MenuCategoriesDropdown;
