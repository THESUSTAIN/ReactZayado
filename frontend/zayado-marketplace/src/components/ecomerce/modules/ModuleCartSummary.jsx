import React from 'react';
import Link from 'next/link';
import { prix } from '~/zayado/format';

const ModuleCartSummary = ({ source = [], sousTotal = 0 }) => (
    <div className="ps-block--shopping-total">
        <div className="ps-block__header">
            <p>
                Sous-total <span>{prix(sousTotal)}</span>
            </p>
        </div>
        <div className="ps-block__content">
            <ul className="ps-block__product">
                {source.map((item) => (
                    <li key={item.id}>
                        <span className="ps-block__estimate">
                            <Link href={`/product/${item.id}`} className="ps-product__title">
                                {item.title}
                                <br />× {item.quantity}
                            </Link>
                            {item.zy_service?.rdv && (
                                <small className="d-block">
                                    {item.creneau ? `Rendez-vous le ${item.creneau}` : <Link href={`/product/${item.id}#creneaux`}>Choisir un créneau</Link>}
                                </small>
                            )}
                        </span>
                    </li>
                ))}
            </ul>
            <p className="zy-note">Frais de livraison calculés à l'étape suivante.</p>
            <h3>
                Total des articles <span>{prix(sousTotal)}</span>
            </h3>
        </div>
    </div>
);

export default ModuleCartSummary;
