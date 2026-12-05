import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FirstSessionPage } from '@/components/first-session/first-session-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('firstSession');
  return { title: t('title') };
}

/** A new user's first visit; its content loads in the browser (ADR 0019). */
export default function AppWelcomePage() {
  return <FirstSessionPage />;
}
