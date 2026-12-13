'use client';

import { UserRound } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useSignOut } from '@/components/app/sign-out-context';
import { useCurrentSession } from '@/components/app/use-current-session';
import { Button } from '@/components/ui/button';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';

/**
 * Who is signed in and a way to sign out. Sign-in needs a verified address, so the address shown
 * is always a verified one. Changing the email or password is under Security.
 */
export function SignInCard() {
  const t = useTranslations('settings.signIn');
  const { data: session, isError } = useCurrentSession();
  const { signOut, isSigningOut } = useSignOut();

  return (
    <SectionCard id="sign-in" icon={UserRound} title={t('heading')} className="scroll-mt-6">
      {session ? (
        <p className="text-body break-all">{t('signedInAs', { email: session.user.email })}</p>
      ) : (
        <QueryStatus isError={isError} shape="lines" />
      )}
      <div>
        <Button variant="outline" onClick={signOut} disabled={isSigningOut}>
          {t('signOut')}
        </Button>
      </div>
    </SectionCard>
  );
}
