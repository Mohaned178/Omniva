import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewRecord } from '@/components/records/new-record';
import { PART_OF_PARAM, SORTED_CAPTURE_PARAM } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('records.titles');
  return { title: t('newRecord') };
}

/** Creating a record of a Type, or sorting a Capture into one. */
export default async function NewRecordRoute({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly typeKey: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { typeKey } = await params;
  const query = await searchParams;
  const captureId = query[SORTED_CAPTURE_PARAM];
  const partOfId = query[PART_OF_PARAM];
  return (
    <NewRecord
      typeKey={typeKey}
      captureId={typeof captureId === 'string' ? captureId : undefined}
      partOfId={typeof partOfId === 'string' ? partOfId : undefined}
    />
  );
}
