'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { SecondFactorResetNotice } from '@/components/security/second-factor-reset-notice';
import { DeliveryProblemNotice } from '@/components/settings/delivery-problem-notice';
import { TimeZonePrompt } from '@/components/settings/time-zone-prompt';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { api } from '@/lib/api';
import { APP_HOME_PATH, SIGN_IN_PATH } from '@/lib/routes';
import { AppNav } from './app-nav';
import { OmnivaMark } from '@/components/art/omniva-mark';
import { CURRENT_SESSION_QUERY_KEY, useCurrentSession } from './use-current-session';

/**
 * The frame around every app page. It renders nothing of the app until the API confirms a
 * session, and sends anyone without one to sign in (spec, D3; ADR 0019).
 */
export function AppShell({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('appShell');
  const app = useTranslations('app');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isError, isFetching, refetch } = useCurrentSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  // Only a settled answer counts: a cached "nobody" may be about to be replaced.
  const hasNoSession = session === null && !isFetching;

  useEffect(() => {
    if (hasNoSession) router.replace(SIGN_IN_PATH);
  }, [hasNoSession, router]);

  async function signOut(): Promise<void> {
    setIsSigningOut(true);
    await api.POST('/v1/auth/sign-out');
    queryClient.removeQueries({ queryKey: CURRENT_SESSION_QUERY_KEY });
    router.replace(SIGN_IN_PATH);
  }

  if (isError) {
    return (
      <ShellStatus>
        <ErrorState
          message={t('unavailable')}
          onRetry={() => {
            void refetch();
          }}
        />
      </ShellStatus>
    );
  }
  if (!session) {
    return (
      <ShellStatus>
        <LoadingState label={t('loading')} />
      </ShellStatus>
    );
  }
  return (
    <div className="min-h-screen md:flex">
      <a
        href="#content"
        className="bg-card border-outline sr-only rounded-md border-2 p-2 font-bold focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50"
      >
        {t('skipToContent')}
      </a>
      <aside className="bg-paper-raised border-outline flex items-center gap-3 border-b-2 px-4 py-3 md:sticky md:top-0 md:h-screen md:w-62 md:shrink-0 md:flex-col md:items-stretch md:gap-6 md:overflow-y-auto md:border-e-2 md:border-b-0 md:px-3.5 md:py-6">
        <Link
          href={APP_HOME_PATH}
          className="font-display flex items-center gap-2.5 rounded-md px-2 text-2xl font-extrabold tracking-tight"
        >
          <OmnivaMark />
          {app('name')}
        </Link>
        <AppNav />
        <div className="ms-auto flex min-w-0 items-center gap-2 text-sm md:ms-0 md:flex-col md:items-stretch md:px-2.5">
          <span className="text-muted-foreground min-w-0 truncate">
            {t('signedInAs', { email: session.user.email })}
          </span>
          <Button
            variant="outline"
            onClick={() => void signOut()}
            disabled={isSigningOut}
            className="shrink-0 px-3 py-1.5"
          >
            {t('signOut')}
          </Button>
        </div>
      </aside>
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl min-w-0 flex-1 space-y-6 px-4 pt-8 pb-28 md:px-10 md:pb-16 outline-none"
      >
        <SecondFactorResetNotice session={session} />
        <DeliveryProblemNotice />
        <TimeZonePrompt />
        <div>{children}</div>
      </main>
    </div>
  );
}

/** The shell before a session is known: the logo and one calm state, centred. */
function ShellStatus({ children }: { readonly children: ReactNode }) {
  const app = useTranslations('app');
  return (
    <div className="mx-auto grid min-h-screen w-full max-w-md content-center gap-6 px-4">
      <div className="font-display flex items-center gap-2.5 text-2xl font-extrabold tracking-tight">
        <OmnivaMark />
        {app('name')}
      </div>
      {children}
    </div>
  );
}
