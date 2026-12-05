import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { InboxPage } from '@/components/capture/inbox-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('inbox');
  return { title: t('heading') };
}

/** The Inbox: captures waiting to be sorted. */
export default function AppInboxPage() {
  return <InboxPage />;
}
