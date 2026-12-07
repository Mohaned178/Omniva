'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/**
 * The signed-in email with "Sign out" under it, in the sidebar's foot and at the end of the phone's
 * More sheet. Sign out is a button (it ends the session) styled as a link, as in Figma.
 */
export function AccountBlock({
  email,
  onSignOut,
  isSigningOut,
  className,
}: {
  readonly email: string;
  readonly onSignOut: () => void;
  readonly isSigningOut: boolean;
  readonly className?: string;
}) {
  const t = useTranslations('appShell');
  return (
    <div className={cn('flex min-w-0 flex-col items-start gap-1', className)}>
      <p title={email} className="text-secondary text-muted-foreground w-full min-w-0 truncate">
        <span className="sr-only">{t('signedInLabel')} </span>
        {email}
      </p>
      <button
        type="button"
        onClick={onSignOut}
        disabled={isSigningOut}
        className="text-label text-primary-text hover:text-primary-deep rounded-sm underline underline-offset-4 disabled:opacity-60"
      >
        {t('signOut')}
      </button>
    </div>
  );
}
