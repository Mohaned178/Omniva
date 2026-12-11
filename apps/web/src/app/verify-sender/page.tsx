import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SenderVerification } from '@/components/settings/sender-verification';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.verifySender');
  return { title: t('title') };
}

/** Opened from the verification email; the token is read in the browser (ADR 0019). */
export default function VerifySenderPage() {
  return (
    <Suspense>
      <SenderVerification />
    </Suspense>
  );
}
