import { useEffect, useState } from 'react';
import dayjs from '~/utilities/dayjs';

/**
 * Hook for countdown timer logic.
 * @param {string} timeTillDate - Target date string
 * @param {string} timeFormat - dayjs parse format (e.g. 'YYYY-MM-DD')
 * @returns {{ days: number|null, hours: number|null, minutes: number|null, seconds: number|null }}
 */
export default function useCountdown(timeTillDate, timeFormat) {
    const [timeLeft, setTimeLeft] = useState({
        days: null,
        hours: null,
        minutes: null,
        seconds: null,
    });

    useEffect(() => {
        const updateCountdown = () => {
            const then = dayjs(timeTillDate, timeFormat);
            const now = dayjs();
            const diff = then.diff(now);

            if (diff <= 0) {
                setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
                return;
            }

            const countdown = dayjs.duration(diff);
            setTimeLeft({
                days: Math.floor(countdown.asDays()),
                hours: countdown.hours(),
                minutes: countdown.minutes(),
                seconds: countdown.seconds(),
            });
        };

        updateCountdown();
        const interval = setInterval(updateCountdown, 1000);

        return () => clearInterval(interval);
    }, [timeTillDate, timeFormat]);

    return timeLeft;
}
