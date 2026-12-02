import React from 'react';
import { useSelector } from 'react-redux';
import useEcomerce from '~/hooks/useEcomerce';
import CartProduct from '~/components/elements/products/CartProduct';
import { prix } from '~/zayado/format';

const ModuleEcomerceCartItems = ({ products }) => {
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems);
    const { remplacer } = useEcomerce();

    function changerQuantite(id, delta, max) {
        remplacer(
            cartItems.map((i) => (i.id === id ? { ...i, quantity: Math.max(1, Math.min(max, (i.quantity || 1) + delta)) } : i)),
            'cart'
        );
    }
    function retirer(e, id) {
        e.preventDefault();
        remplacer(cartItems.filter((i) => i.id !== id), 'cart');
    }

    return (
        <table className="table ps-table--shopping-cart ps-table--responsive">
            <thead>
                <tr>
                    <th>Produit</th>
                    <th>Prix</th>
                    <th>Quantité</th>
                    <th>Total</th>
                    <th>
                        <span className="sr-only">Retirer</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {products.map((item) => (
                    <tr key={item.id}>
                        <td>
                            <CartProduct product={item} />
                        </td>
                        <td data-label="Prix" className="price">
                            {prix(item.price)}
                        </td>
                        <td data-label="Quantité">
                            <div className="form-group--number">
                                <button className="up" type="button" aria-label="Augmenter la quantité" disabled={item.quantity >= item.max} onClick={() => changerQuantite(item.id, 1, item.max)}>
                                    +
                                </button>
                                <button className="down" type="button" aria-label="Diminuer la quantité" disabled={item.quantity <= 1} onClick={() => changerQuantite(item.id, -1, item.max)}>
                                    -
                                </button>
                                <input className="form-control" type="text" aria-label="Quantité" value={item.quantity} readOnly />
                            </div>
                        </td>
                        <td data-label="Total">
                            <strong>{prix(item.total)}</strong>
                        </td>
                        <td>
                            <a href="#" aria-label={`Retirer ${item.title} du panier`} onClick={(e) => retirer(e, item.id)}>
                                <i className="icon-cross" />
                            </a>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

export default ModuleEcomerceCartItems;
