import { useEffect, useState } from 'react';
import type { Trip } from '@pathtrip/api-client';
import { homeFeed, koreaDate } from './home-feed';

export function useHomeFeed(trips: Trip[], managing: boolean) {
  const [today, setToday] = useState(() => koreaDate());
  useEffect(() => {
    const midnight = Date.parse(today + 'T00:00:00+09:00') + 86400000;
    const timer = setTimeout(
      () => setToday(koreaDate()),
      Math.max(0, midnight - Date.now()) + 100
    );
    return () => clearTimeout(timer);
  }, [today]);
  return { today, ...homeFeed(trips, today, managing) };
}
