import { useCookies } from 'react-cookie';
import { useDispatch } from 'react-redux';
import {
    changeCartItems,
    changeCompareItems,
    changeWishlistItems,
} from '~/redux/features/ecommerceSlide';

export default function useEcomerce() {
    const dispatch = useDispatch();
    const [, setCookie] = useCookies(['cart']);

    function handleGroupActions(items, group) {
        switch (group) {
            case 'cart':
                setCookie('cart', items, { path: '/' });
                dispatch(changeCartItems(items));
                break;
            case 'wishlist':
                setCookie('wishlist', items, { path: '/' });
                dispatch(changeWishlistItems(items));
                break;
            case 'compare':
                setCookie('compare', items, { path: '/' });
                dispatch(changeCompareItems(items));
                break;
            default:
        }
    }

    return {
        /** Remplace toute la liste (panier nettoyé, quantité saisie). */
        remplacer: (items, group) => handleGroupActions(items, group),

        increaseQty: (payload, currentCart) => {
            if (!currentCart) return [];
            const updatedCart = currentCart.map((item) => {
                if (item.id === payload.id) {
                    return { ...item, quantity: item.quantity + 1 };
                }
                return item;
            });
            setCookie('cart', updatedCart, { path: '/' });
            dispatch(changeCartItems(updatedCart));
            return updatedCart;
        },

        decreaseQty: (payload, currentCart) => {
            if (!currentCart) return [];
            const updatedCart = currentCart.map((item) => {
                if (item.id === payload.id) {
                    return { ...item, quantity: item.quantity - 1 };
                }
                return item;
            });
            setCookie('cart', updatedCart, { path: '/' });
            dispatch(changeCartItems(updatedCart));
            return updatedCart;
        },

        addItem: (newItem, items, group) => {
            const itemIndex = items.findIndex((item) => item.id === newItem.id);
            let updatedItems = [...items];
            if (itemIndex >= 0) {
                if (group === 'cart') {
                    updatedItems[itemIndex] = {
                        ...items[itemIndex],
                        quantity: items[itemIndex].quantity + newItem.quantity,
                    };
                }
            } else {
                updatedItems.push(newItem);
            }
            handleGroupActions(updatedItems, group);
            return updatedItems;
        },

        removeItem: (selectedItem, items, group) => {
            const index = items.findIndex(
                (item) => item.id === selectedItem.id
            );
            if (index !== -1) {
                const updatedItems = items.filter(
                    (item) => item.id !== selectedItem.id
                );
                handleGroupActions(updatedItems, group);
            }
        },
    };
}
