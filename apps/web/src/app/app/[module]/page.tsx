import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ModuleRecordList } from '@/components/records/module-record-list';
import { appModuleOf } from '@/lib/modules';
import { archivedPath } from '@/lib/routes';

interface ModulePageProps {
  readonly params: Promise<{ module: string }>;
}

export async function generateMetadata({ params }: ModulePageProps): Promise<Metadata> {
  const lifeModule = appModuleOf((await params).module);
  if (lifeModule === undefined) return {};
  const t = await getTranslations('modules');
  return { title: t(lifeModule) };
}

/** A module's list: the records whose home it is, and those it also shows. */
export default async function ModulePage({ params }: ModulePageProps) {
  const lifeModule = appModuleOf((await params).module);
  if (lifeModule === undefined) notFound();
  return (
    <ModuleRecordList
      module={lifeModule}
      archived={false}
      otherListPath={archivedPath(lifeModule)}
    />
  );
}
