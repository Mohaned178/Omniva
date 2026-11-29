import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ModuleRecordList } from '@/components/records/module-record-list';
import { appModuleOf } from '@/lib/modules';
import { modulePath } from '@/lib/routes';

interface ArchivedModulePageProps {
  readonly params: Promise<{ module: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('records.titles');
  return { title: t('archived') };
}

/** The records put away from a module. */
export default async function ArchivedModulePage({ params }: ArchivedModulePageProps) {
  const lifeModule = appModuleOf((await params).module);
  if (lifeModule === undefined) notFound();
  return <ModuleRecordList module={lifeModule} archived otherListPath={modulePath(lifeModule)} />;
}
