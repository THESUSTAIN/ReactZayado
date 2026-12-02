import React from 'react';

const ModuleProductDetailDescription = ({ product }) =>
    product.summary ? (
        <div className="ps-product__desc">
            <p>{product.summary}</p>
        </div>
    ) : null;

export default ModuleProductDetailDescription;
