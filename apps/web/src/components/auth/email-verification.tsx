'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { api } from '@/lib/api';
import { FIRST_SESSION_PATH, SIGN_IN_PATH } from '@/lib/routes';
import { AuthCard, AuthHeading, AuthShell } from './auth-shell';
import { AUTH_LINK_CLASS_NAME, AUTH_TITLE_CLASS_NAME } from './auth-styles';
import { useEnterApp } from './use-enter-app';

/**
 * Confirms the token from the emailed link with the API, which signs the user in. It is a
 * POST from the page, never the link itself, so mail scanners that follow links change nothing.
 */
export function EmailVerification() {
  const t = useTranslations('auth.verifyEmail');
  const token = useSearchParams().get('token') ?? '';
  // Verifying is how a new user first enters the app, so it opens their first session.
  const enterApp = useEnterApp(FIRST_SESSION_PATH);
  const [hasFailed, setHasFailed] = useState(false);
  const hasStarted = useRef(false);

  useEffect(() => {
    // A token is confirmed once, even when React runs effects twice in development.
    if (hasStarted.current) return;
    hasStarted.current = true;

    void (async () => {
      const { response } = await api.POST('/v1/auth/email-verification', { body: { token } });
      if (!response.ok) {
        setHasFailed(true);
        return;
      }
      enterApp();
    })();
  }, [token, enterApp]);

  if (!hasFailed) {
    return (
      <AuthShell promise="slips">
        <AuthCard>
          <p role="status" className="text-body text-muted-foreground">
            {t('verifying')}
          </p>
        </AuthCard>
      </AuthShell>
    );
  }
  return (
    <AuthShell promise="slips">
      <AuthCard>
        <AuthHeading
          title={
            <FocusedHeading className={AUTH_TITLE_CLASS_NAME}>{t('failedHeading')}</FocusedHeading>
          }
          intro={t('failedBody')}
        />
        <Link href={SIGN_IN_PATH} className={`${AUTH_LINK_CLASS_NAME} w-fit`}>
          {t('signInLink')}
        </Link>
      </AuthCard>
    </AuthShell>
  );
}
