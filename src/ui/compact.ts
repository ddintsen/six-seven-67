import { useSyncExternalStore } from 'react';
import type { AdenaState } from '../adena';

// Phones and upright tablets get the app shell; wider screens keep the site.
export const COMPACT = '(max-width: 1023px)';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    changed => {
      const media = window.matchMedia(query);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(query).matches,
    () => false);
}

export const useCompact = () => useMedia(COMPACT);

// Adena is a Chrome extension (adena.app offers nothing else), so a touch
// device without it cannot sign. A browser that does carry it works as usual.
export function useCannotSign(wallet: AdenaState): boolean {
  const touch = useMedia('(pointer: coarse)');
  return touch && wallet.status === 'unavailable';
}
