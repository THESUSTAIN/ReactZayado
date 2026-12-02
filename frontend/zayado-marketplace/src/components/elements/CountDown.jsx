import React from 'react';
import useCountdown from '~/hooks/useCountdown';

const CountDown = ({ timeTillDate, timeFormat }) => {
    const { days, hours, minutes, seconds } = useCountdown(timeTillDate, timeFormat);

    return (
        <ul className="ps-countdown">
            <li>
                <span className="days">{days}</span>
                <p>Days</p>
            </li>
            <li>
                <span className="hours">{hours}</span>
                <p>Hours</p>
            </li>
            <li>
                <span className="minutes">{minutes}</span>
                <p>Minutes</p>
            </li>
            <li>
                <span className="seconds">{seconds}</span>
                <p>Seconds</p>
            </li>
        </ul>
    );
};

export default CountDown;
