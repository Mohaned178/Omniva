import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RecurringPage } from '@/components/recurring/recurring-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('recurring');
  return { title: t('title') };
}

/** Everything the user is committed to on a cycle; its content loads in the browser (ADR 0019). */
export default function AppRecurringPage() {
  return <RecurringPage />;
}
