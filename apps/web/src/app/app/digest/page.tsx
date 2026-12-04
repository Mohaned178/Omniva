import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DigestPage } from '@/components/digest/digest-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('digest');
  return { title: t('heading') };
}

/** The latest digest; its content loads in the browser (ADR 0019). */
export default function AppDigestPage() {
  return <DigestPage />;
}
