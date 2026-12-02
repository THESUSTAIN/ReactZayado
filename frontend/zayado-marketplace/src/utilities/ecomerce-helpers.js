/*
 * Ecommerce calculation helpers (pure functions, no side effects).
 * Cart CRUD operations are handled by ~/hooks/useEcomerce.js via react-cookie + Redux.
 *
 * Author: Nouthemes
 */

/**
 * Calculate total cart amount from cart items array.
 * @param {Array<{quantity: number, price: number}>} items
 * @returns {string} Total formatted to 2 decimal places
 */
export function calculateAmount(items) {
    return Object.values(items)
        .reduce((acc, { quantity, price }) => acc + quantity * price, 0)
        .toFixed(2);
}

/**
 * Calculate total quantity of items in cart.
 * @param {Array<{quantity: number}>} items
 * @returns {number}
 */
export function calculateCartQuantity(items) {
    return Object.values(items).reduce((acc, { quantity }) => acc + quantity, 0);
}

/**
 * Count number of items in an array/object.
 * @param {Array|Object} obj
 * @returns {number}
 */
export function calculateArrayQuantity(obj) {
    return Object.values(obj).reduce((acc) => acc + 1, 0);
}
