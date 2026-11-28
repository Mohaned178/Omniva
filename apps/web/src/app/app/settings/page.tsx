import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SettingsPage } from '@/components/settings/settings-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings');
  return { title: t('title') };
}

/** The user's settings; their content loads in the browser (ADR 0019). */
export default function SettingsRoute() {
  return <SettingsPage />;
}
