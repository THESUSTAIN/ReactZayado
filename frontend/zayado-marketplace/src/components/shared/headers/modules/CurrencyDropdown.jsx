import React from 'react';

export default function CurrencyDropdown() {
    const handleChangeCurrency = (e, currency) => {
        e.preventDefault();
        //this.props.dispatch(changeCurrency(currency));
    };
    return (
        <div className="ps-dropdown">
            USD
            <ul className="ps-dropdown-menu">
                <li>
                    <a href="#" onClick={(e) => handleChangeCurrency(e, 'USD')}>
                        USD
                    </a>
                </li>
                <li>
                    <a
                        href="#"
                        onClick={(e) => handleChangeCurrency(e, 'EURO')}>
                        EURO
                    </a>
                </li>
                <li>
                    <a href="#" onClick={(e) => handleChangeCurrency(e, 'GBP')}>
                        GBP
                    </a>
                </li>
            </ul>
        </div>
    );
}
