import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewCustomType } from '@/components/types/new-custom-type';
import { NEW_TYPE_AREA_PARAM } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('customType');
  return { title: t('title') };
}

/** Making a custom type, in the area named by `?area=` when it names one. */
export default async function NewCustomTypeRoute({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const area = (await searchParams)[NEW_TYPE_AREA_PARAM];
  return <NewCustomType area={typeof area === 'string' ? area : undefined} />;
}
