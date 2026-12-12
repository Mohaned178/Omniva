import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/app-shell';

export const viewport: Viewport = { viewportFit: 'cover' };

/**
 * The link in a verification email opens here, outside /app, so it is short. The page needs a
 * session like every page of the app, so it sits in the same frame. Without one it sends the user to sign in and back here, token intact.
 */
export default function VerifySenderLayout({ children }: { readonly children: ReactNode }) {
  return <AppShell isReturningAfterSignIn>{children}</AppShell>;
}
