import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SecondFactorResetLink } from '@/components/auth/second-factor-reset-link';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.secondFactorReset.cancel');
  return { title: t('title') };
}

/** Opened from the email that announces a Second-factor reset (ADR 0019). */
export default function CancelSecondFactorResetPage() {
  return (
    <Suspense>
      <SecondFactorResetLink action="cancel" />
    </Suspense>
  );
}
