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
import { api } from '@/lib/api';
import { APP_MODULES } from '@/lib/modules';
import {
  ACTIVITY_PATH,
  APP_HOME_PATH,
  CALENDAR_PATH,
  CAPTURE_PATH,
  DIGEST_PATH,
  INBOX_PATH,
  modulePath,
  RECURRING_PATH,
  SEARCH_PATH,
  SETTINGS_PATH,
  SIGN_IN_PATH,
} from '@/lib/routes';
import { CURRENT_SESSION_QUERY_KEY, useCurrentSession } from './use-current-session';

/**
 * The frame around every app page. It renders nothing of the app until the API confirms a
 * session, and sends anyone without one to sign in (spec, D3; ADR 0019).
 */
export function AppShell({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('appShell');
  const app = useTranslations('app');
  const modules = useTranslations('modules');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isError, isFetching } = useCurrentSession();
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
      <p role="alert" className="p-4">
        {t('unavailable')}
      </p>
    );
  }
  if (!session) {
    return (
      <p role="status" className="text-muted-foreground p-4">
        {t('loading')}
      </p>
    );
  }
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="text-lg font-semibold">{app('name')}</span>
          <nav aria-label={t('nav.label')} className="flex-1">
            <ul className="flex flex-wrap gap-4 text-sm">
              <li>
                <Link href={APP_HOME_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.overview')}
                </Link>
              </li>
              <li>
                <Link href={CAPTURE_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.capture')}
                </Link>
              </li>
              <li>
                <Link href={INBOX_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.inbox')}
                </Link>
              </li>
              <li>
                <Link href={DIGEST_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.digest')}
                </Link>
              </li>
              <li>
                <Link href={SEARCH_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.search')}
                </Link>
              </li>
              <li>
                <Link href={CALENDAR_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.calendar')}
                </Link>
              </li>
              {APP_MODULES.map((module) => (
                <li key={module}>
                  <Link href={modulePath(module)} className="underline-offset-4 hover:underline">
                    {modules(module)}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={RECURRING_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.recurring')}
                </Link>
              </li>
              <li>
                <Link href={ACTIVITY_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.activity')}
                </Link>
              </li>
              <li>
                <Link href={SETTINGS_PATH} className="underline-offset-4 hover:underline">
                  {t('nav.settings')}
                </Link>
              </li>
            </ul>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">
              {t('signedInAs', { email: session.user.email })}
            </span>
            <Button
              variant="outline"
              onClick={() => void signOut()}
              disabled={isSigningOut}
              className="py-1.5"
            >
              {t('signOut')}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-10">
        <SecondFactorResetNotice session={session} />
        <DeliveryProblemNotice />
        <TimeZonePrompt />
        <div>{children}</div>
      </main>
    </div>
  );
}
