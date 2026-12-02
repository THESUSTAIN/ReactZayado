import React from 'react';
import useCountdown from '~/hooks/useCountdown';

const CountDownSimple = ({ timeTillDate, timeFormat }) => {
    const { days, hours, minutes, seconds } = useCountdown(timeTillDate, timeFormat);

    return (
        <ul className="ps-countdown">
            <li>
                <span className="days mr-1">{days}</span>
            </li>
            <li>
                <span className="hours ml-1 mr-1">{hours}</span>
            </li>
            <li>
                <span className="minutes ml-1 mr-1">{minutes}</span>
            </li>
            <li>
                <span className="seconds ml-1">{seconds}</span>
            </li>
        </ul>
    );
};

export default CountDownSimple;
