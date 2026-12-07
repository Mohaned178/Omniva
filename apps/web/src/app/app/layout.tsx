import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/app-shell';

/**
 * The app draws to the screen's edges, so the phone's bottom bar can respect the safe area
 * (`env(safe-area-inset-bottom)`) instead of sitting under the home indicator.
 */
export const viewport: Viewport = { viewportFit: 'cover' };

/** Every page under /app requires a session; the shell checks it in the browser. */
export default function AppLayout({ children }: { readonly children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
