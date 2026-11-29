import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CalendarPage } from '@/components/overview/calendar-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calendar');
  return { title: t('heading') };
}

/** The calendar of the user's Events and Key dates. */
export default function AppCalendarPage() {
  return <CalendarPage />;
}
