import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, or `undefined` on the server and until the browser has
 * answered. For pages whose phone and desktop layouts are different arrangements of the same
 * content, so that only one of them is in the page (never both, hidden by CSS).
 */
export function useMediaQuery(query: string): boolean | undefined {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => {
        list.removeEventListener('change', onChange);
      };
    },
    () => window.matchMedia(query).matches,
    () => undefined,
  );
}
