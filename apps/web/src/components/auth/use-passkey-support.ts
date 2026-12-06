import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { useSyncExternalStore } from 'react';

function neverChanges(): () => void {
  return () => undefined;
}

/** Whether this browser can use Passkeys; never on the server, which has no browser. */
export function usePasskeySupport(): boolean {
  return useSyncExternalStore(neverChanges, browserSupportsWebAuthn, () => false);
}
