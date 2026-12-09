import { useSyncExternalStore } from 'react';

const KEY = 'omniva.signInRequired';

/**
 * Remembers, for this browser tab, that the app sent someone to sign in because they opened a
 * page that needs it (spec story A4). The sign-in card then says "Sign in to continue".
 */
export function rememberSignInRequired(): void {
  sessionStorage.setItem(KEY, '1');
}

/** Forgets it: they have signed in. */
export function forgetSignInRequired(): void {
  sessionStorage.removeItem(KEY);
}

function neverChanges(): () => void {
  return () => undefined;
}

/** Whether the app sent this tab to sign in; never on the server, which has no tab. */
export function useSignInRequired(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => sessionStorage.getItem(KEY) !== null,
    () => false,
  );
}
