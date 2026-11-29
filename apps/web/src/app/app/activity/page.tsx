import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ActivityPage } from '@/components/activity/activity-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('activity');
  return { title: t('heading') };
}

/** The Activity Timeline of changes in the user's workspace. */
export default function AppActivityPage() {
  return <ActivityPage />;
}
