import { useSyncExternalStore } from 'react';

export const useMediaQuery = (q: string) => useSyncExternalStore((cb) => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }, () => matchMedia(q).matches);
