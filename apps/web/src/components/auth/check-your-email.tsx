'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Mail } from '@/components/icons';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { SpamFolderNote } from '@/components/ui/spam-folder-note';
import { api } from '@/lib/api';
import { SIGN_IN_PATH } from '@/lib/routes';
import { AuthCard, AuthHeading, AuthShell } from './auth-shell';
import { AUTH_LINK_CLASS_NAME, AUTH_TITLE_CLASS_NAME } from './auth-styles';
import { useAuthErrorMessage } from './use-auth-error-message';

/**
 * Where someone waits after signing up: the link is in their inbox, and "Send it again" asks
 * for another. The address is held in the page's state, not put in a URL, so it reaches no
 * server log or browser history.
 */
export function CheckYourEmail({ email }: { readonly email: string }) {
  const t = useTranslations('auth.signUp.checkEmail');
  const errorMessage = useAuthErrorMessage();
  const [isSending, setIsSending] = useState(false);
  const [hasResent, setHasResent] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function resend(): Promise<void> {
    setFailure(undefined);
    setHasResent(false);
    setIsSending(true);
    const { error, response } = await api.POST('/v1/auth/email-verification/resend', {
      body: { email },
    });
    setIsSending(false);
    if (response.ok) setHasResent(true);
    else setFailure(errorMessage(error?.code));
  }

  return (
    <AuthShell promise="slips">
      <AuthCard>
        <span
          aria-hidden="true"
          className="bg-primary-tint border-outline text-primary-deep shadow-row flex size-16 items-center justify-center rounded-2xl border-2"
        >
          <Mail size={30} strokeWidth={2.5} />
        </span>
        <AuthHeading
          eyebrow={t('eyebrow')}
          title={<FocusedHeading className={AUTH_TITLE_CLASS_NAME}>{t('heading')}</FocusedHeading>}
          intro={t('body', { email })}
        />
        <SpamFolderNote />
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        {hasResent ? (
          <p role="status" className="text-secondary text-success font-bold">
            {t('resent')}
          </p>
        ) : null}
        <Button
          variant="outline"
          className="w-full"
          disabled={isSending}
          onClick={() => void resend()}
        >
          {isSending ? t('resending') : t('resend')}
        </Button>
        <Link href={SIGN_IN_PATH} className={`${AUTH_LINK_CLASS_NAME} w-fit`}>
          {t('backToSignIn')}
        </Link>
      </AuthCard>
    </AuthShell>
  );
}
