import { useSyncExternalStore } from 'react';

// From here the zone beside the inputs has room for three parties next to each other.
const WIDE = '(width >= 1280px)';

function subscribe(onChange: () => void) {
  const query = matchMedia(WIDE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => matchMedia(WIDE).matches);
