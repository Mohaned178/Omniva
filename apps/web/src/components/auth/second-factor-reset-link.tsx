'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { deviceTimeZone } from '@/components/settings/time-zones';
import { FormAlert } from '@/components/ui/form-alert';
import { useDayWording } from '@/components/ui/use-day-wording';
import { api } from '@/lib/api';
import { SIGN_IN_PATH } from '@/lib/routes';
import { AuthCard, AuthHeading, AuthShell } from './auth-shell';
import { AUTH_LINK_CLASS_NAME, AUTH_TITLE_CLASS_NAME } from './auth-styles';
import { useAuthErrorMessage } from './use-auth-error-message';

/**
 * Opened from an email about a Second-factor reset: confirms it, or cancels it. Either takes
 * a press of a button, so a mail scanner that follows the link changes nothing.
 */
export function SecondFactorResetLink({ action }: { readonly action: 'confirm' | 'cancel' }) {
  const t = useTranslations(`auth.secondFactorReset.${action}`);
  const dates = useDayWording();
  const errorMessage = useAuthErrorMessage();
  const token = useSearchParams().get('token') ?? '';
  const [failure, setFailure] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);
  const [outcome, setOutcome] = useState<string>();

  async function act(): Promise<void> {
    setFailure(undefined);
    setIsWorking(true);
    if (action === 'confirm') {
      const { data, error } = await api.POST('/v1/auth/second-factor-reset/confirmation', {
        body: { token },
      });
      if (data) {
        // Nobody is signed in, so there is no workspace: the device's zone is used, and named.
        const zone = deviceTimeZone();
        const completesAt = dates.instantInZone(data.completesAt, zone);
        setOutcome(t('done', { completesAt }));
      } else setFailure(errorMessage(error.code));
    } else {
      const { error, response } = await api.POST('/v1/auth/second-factor-reset/cancellation', {
        body: { token },
      });
      if (response.ok) setOutcome(t('done'));
      else setFailure(errorMessage(error?.code));
    }
    setIsWorking(false);
  }

  return (
    <AuthShell>
      <AuthCard>
        <AuthHeading
          title={<FocusedHeading className={AUTH_TITLE_CLASS_NAME}>{t('heading')}</FocusedHeading>}
          intro={outcome === undefined ? t('body') : undefined}
        />
        {outcome === undefined ? (
          <>
            {failure ? <FormAlert>{failure}</FormAlert> : null}
            <Button className="w-full" disabled={isWorking} onClick={() => void act()}>
              {t('submit')}
            </Button>
          </>
        ) : (
          <p role="status" className="text-body text-muted-foreground">
            {outcome}
          </p>
        )}
        <Link href={SIGN_IN_PATH} className={`${AUTH_LINK_CLASS_NAME} w-fit`}>
          {t('signInLink')}
        </Link>
      </AuthCard>
    </AuthShell>
  );
}
