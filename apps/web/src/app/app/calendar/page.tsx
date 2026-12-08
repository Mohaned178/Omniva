import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CalendarPage } from '@/components/overview/calendar-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calendar');
  return { title: t('heading') };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The calendar of the user's Events and Key dates. `?day=2026-12-09`, a link from the
 * Overview's strip, opens it on that day.
 */
export default async function AppCalendarPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly day?: string }>;
}) {
  const { day } = await searchParams;
  const valid = day !== undefined && ISO_DAY.test(day) && !Number.isNaN(Date.parse(day));
  return <CalendarPage initialDay={valid ? day : undefined} />;
}
