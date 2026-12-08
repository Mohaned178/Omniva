'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { DocumentList } from '@/components/documents/document-list';
import { ButtonLink } from '@/components/ui/button-link';
import { newRecordPath } from '@/lib/routes';
import { QueryStatus } from '@/components/ui/query-status';
import { useModuleRecords, useTypes } from './record-queries';
import { RecordRows } from './record-rows';
import { useTypeWording } from './use-type-wording';

interface ModuleRecordListProps {
  readonly module: LifeModule;
  /** Where the other list lives: the archived records, or those in use. */
  readonly otherListPath: string;
  readonly archived: boolean;
}

/**
 * A module's list: the records whose home it is, in use or archived, with a way to add a
 * record of each of the module's Types.
 */
export function ModuleRecordList({ module, otherListPath, archived }: ModuleRecordListProps) {
  const t = useTranslations('records');
  const moduleName = useTranslations('modules')(module);
  const wording = useTypeWording();
  const records = useModuleRecords(module, archived);
  const types = useTypes();
  // Documents are found by smart views, not by listing a module's records.
  const showsSmartViews = module === 'documents' && !archived;
  // A Type only Omniva makes records of, such as a disposal, is not one the user adds, and its
  // records are reached from the Item they are about, so the list stays the user's own.
  const madeByOmniva = new Set(
    (types.data ?? [])
      .filter(({ isMadeByOmniva }) => isMadeByOmniva === true)
      .map(({ key }) => key),
  );
  const moduleTypes = (types.data ?? []).filter(
    ({ key, homeModule }) => homeModule === module && !madeByOmniva.has(key),
  );

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">
          {archived ? t('list.archivedHeading') : moduleName}
        </h1>
        {archived ? null : (
          <div className="flex flex-wrap gap-2">
            {moduleTypes.map(({ key }) => (
              <ButtonLink key={key} href={newRecordPath(key)}>
                {wording.addType(key)}
              </ButtonLink>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        {showsSmartViews ? (
          <DocumentList />
        ) : records.data === undefined ? (
          <QueryStatus isError={records.isError} />
        ) : (
          <RecordRows records={records.data.filter(({ typeKey }) => !madeByOmniva.has(typeKey))} />
        )}
      </div>

      <p className="mt-6 text-sm">
        <Link href={otherListPath} className="underline">
          {archived ? t('list.showInUse', { module: moduleName }) : t('list.showArchived')}
        </Link>
      </p>
    </section>
  );
}
