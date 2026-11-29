import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RecordPage } from '@/components/records/record-page';
import { UNMADE_LINKS_PARAM } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('records.titles');
  return { title: t('record') };
}

/** A record's own page; its content loads in the browser (ADR 0019). */
export default async function RecordRoute({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly recordId: string }>;
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}) {
  const { recordId } = await params;
  const hasUnmadeLinks = (await searchParams)[UNMADE_LINKS_PARAM] !== undefined;
  return <RecordPage recordId={recordId} hasUnmadeLinks={hasUnmadeLinks} />;
}
