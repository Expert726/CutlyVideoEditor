import { useCallback, useEffect, useState } from 'react';
import { isOnline } from './online';

/**
 * Internet status for screens with downloadable content: checked when the screen opens and on
 * retry(). null = still checking (treat as online so nothing flashes "offline" at start).
 */
export function useOnline() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const retry = useCallback(() => {
    setChecking(true);
    isOnline()
      .then(setOnline)
      .finally(() => setChecking(false));
  }, []);
  useEffect(retry, [retry]);
  return { offline: online === false, checking, retry };
}
