'use client';

import { createContext, useContext } from 'react';

interface SignOut {
  readonly signOut: () => void;
  readonly isSigningOut: boolean;
}

const SignOutContext = createContext<SignOut | null>(null);

/** Lets a page inside the app frame sign the user out the way the frame does. */
export const SignOutProvider = SignOutContext.Provider;

export function useSignOut(): SignOut {
  const value = useContext(SignOutContext);
  if (value === null) throw new Error('useSignOut is used inside the app frame');
  return value;
}
