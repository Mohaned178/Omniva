'use client';

import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSignOut } from '@/components/app/sign-out-context';
import { useCurrentSession } from '@/components/app/use-current-session';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';

/**
 * Who is signed in and a way to sign out. Sign-in needs a verified address, so the address shown
 * is always a verified one. Changing the email or password is under Security.
 */
export function AccountCard() {
  const t = useTranslations('settings.account');
  const { data: session } = useCurrentSession();
  const { signOut, isSigningOut } = useSignOut();

  return (
    <SectionCard id="account" icon={UserRound} title={t('heading')} className="scroll-mt-6">
      {session ? (
        <p className="text-body break-all">{t('signedInAs', { email: session.user.email })}</p>
      ) : null}
      <div>
        <Button variant="outline" onClick={signOut} disabled={isSigningOut}>
          {t('signOut')}
        </Button>
      </div>
    </SectionCard>
  );
}
