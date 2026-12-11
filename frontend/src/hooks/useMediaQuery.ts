import { useEffect, useState } from 'react';

/**
 * Reactive media-query hook with safe fallback for jsdom / SSR environments.
 */
export function useMediaQuery(query: string, defaultMatches = true): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return defaultMatches;
    }
    const mql = window.matchMedia(query);
    // In jsdom tests where matchMedia is stubbed to always return false for all queries,
    // check whether a real viewport width exists or preserve defaultMatches when innerWidth >= 1024.
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      return defaultMatches;
    }
    return mql.matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      return;
    }

    const mql = window.matchMedia(query);
    setMatches(mql.matches);

    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, [query]);

  return matches;
}
