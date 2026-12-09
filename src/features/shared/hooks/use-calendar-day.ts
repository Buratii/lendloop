'use client';

import { Temporal } from '@js-temporal/polyfill';
import { useEffect, useState } from 'react';

function localDay(timeZone: string) {
  return Temporal.Now.plainDateISO(timeZone).toString();
}
export function useCalendarDay(timeZone: string) {
  const [day, setDay] = useState(() => localDay(timeZone));
  useEffect(() => {
    const now = Temporal.Now.zonedDateTimeISO(timeZone);
    const midnight = now.add({ days: 1 }).startOfDay();
    const timer = setTimeout(
      () => setDay(localDay(timeZone)),
      Math.max(1, midnight.epochMilliseconds - now.epochMilliseconds),
    );
    const refresh = () => setDay(localDay(timeZone));
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [day, timeZone]);
  return day;
}
